import { randomUUID } from 'node:crypto'
import { access, lstat, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { SkillManagerError, isSkillManagerError } from './errors.ts'
import {
  ensureDshDiscoverableSkillMd,
  extractDescriptionFromFiles,
  isDshDiscoverableSkillMd,
} from './frontmatter.ts'
import type { ManagedManifestStore } from './managed-store.ts'
import {
  assertInsideRoot,
  assertValidSkillDirName,
  ensureDshSkillRoot,
  normalizeSkillDirName,
  resolveSafeSkillDir,
  resolveSafeSnapshotFilePath,
  resolveStagingPath,
} from './path-guard.ts'
import type {
  BatchUpdateSummary,
  DshDiscoveryState,
  ManagedSkillRecord,
  ManagedSkillView,
  ManagerStatus,
  RemoteSkillListing,
  SkillSnapshot,
  SnapshotFile,
  SourceStatus,
  UpdateCheckEntry,
  UpdateCheckSummary,
} from './protocol.ts'
import {
  assertValidSkillId,
  buildSkillsShPageUrl,
  parseSkillSource,
  type SkillsShClient,
  type SkillsShSearchResult,
} from './skills-sh.ts'

export interface InstallSkillInput {
  readonly source: string
  readonly skillId: string
  readonly name?: string
  readonly description?: string
  readonly installs?: number
  readonly overwrite?: boolean
}

export interface DshDiscoveryProbeResult {
  readonly checked: boolean
  readonly names: ReadonlySet<string>
}

export interface SkillManagerServiceOptions {
  readonly skillsRoot: string
  readonly store: ManagedManifestStore
  readonly client: SkillsShClient
  readonly probeDshDiscovery?: () => Promise<DshDiscoveryProbeResult>
  readonly now?: () => number
  /** Internal test seam to simulate a failure during atomic swap so rollback can be verified. */
  readonly onBeforeSwap?: (context: { operation: 'install' | 'update'; localName: string; stagedDir: string }) => Promise<void>
}

async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await access(targetPath)
    return true
  } catch {
    return false
  }
}

async function countFilesRecursive(dir: string): Promise<number> {
  let count = 0
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return 0
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      count += await countFilesRecursive(join(dir, entry.name))
    } else if (entry.isFile()) {
      count += 1
    }
  }
  return count
}

function normalizeSnapshotFiles(
  files: readonly SnapshotFile[],
  localName: string,
  fallbackDescription: string,
): SnapshotFile[] {
  const skillMdIndex = files.findIndex((file) => file.path.toLowerCase() === 'skill.md')
  if (skillMdIndex === -1) {
    throw new SkillManagerError(
      'INVALID_SNAPSHOT',
      `Snapshot for "${localName}" does not contain a top-level SKILL.md`,
      422,
      { localName },
    )
  }

  const seen = new Set<string>()
  const normalized: SnapshotFile[] = []

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i]!
    const targetPath = i === skillMdIndex ? 'SKILL.md' : file.path
    const dedupeKey = targetPath.toLowerCase()
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)

    const contents = i === skillMdIndex
      ? ensureDshDiscoverableSkillMd(file.contents, localName, fallbackDescription)
      : file.contents

    normalized.push({ path: targetPath, contents })
  }

  return normalized
}

export class SkillManagerService {
  private readonly skillsRoot: string
  private readonly store: ManagedManifestStore
  private readonly client: SkillsShClient
  private readonly probeDshDiscovery?: () => Promise<DshDiscoveryProbeResult>
  private readonly now: () => number
  private readonly onBeforeSwap?: SkillManagerServiceOptions['onBeforeSwap']

  constructor(options: SkillManagerServiceOptions) {
    this.skillsRoot = options.skillsRoot
    this.store = options.store
    this.client = options.client
    this.probeDshDiscovery = options.probeDshDiscovery
    this.now = options.now ?? (() => Date.now())
    this.onBeforeSwap = options.onBeforeSwap
  }

  async getStatus(): Promise<ManagerStatus> {
    const canonicalRoot = await ensureDshSkillRoot(this.skillsRoot)
    const state = await this.store.readState()
    const records = Object.values(state.skills)
    return {
      skillsRoot: canonicalRoot,
      managedCount: records.length,
      updatesAvailableCount: records.filter((r) => r.sourceStatus === 'update_available').length,
      unavailableCount: records.filter((r) => r.sourceStatus === 'source_unavailable').length,
      lastCheckedAt: state.lastCheckedAt,
    }
  }

  async search(query: string, limit = 20): Promise<SkillsShSearchResult> {
    const [searchResult, managedRecords] = await Promise.all([
      this.client.search(query, { limit, enrichDescriptions: true }),
      this.store.list(),
    ])

    const managedById = new Map<string, ManagedSkillRecord>()
    const managedByLocalName = new Map<string, ManagedSkillRecord>()
    for (const rec of managedRecords) {
      managedById.set(rec.id, rec)
      managedByLocalName.set(rec.localName, rec)
    }

    const enriched: RemoteSkillListing[] = searchResult.skills.map((item) => {
      const candidateLocalName = normalizeSkillDirName(item.skillId)
      const record = managedById.get(item.id) ?? managedByLocalName.get(candidateLocalName)
      if (!record) return item
      return {
        ...item,
        installed: true,
        localName: record.localName,
        updateAvailable: record.sourceStatus === 'update_available',
        sourceStatus: record.sourceStatus,
      }
    })

    return {
      query: searchResult.query,
      skills: enriched,
      totalCount: searchResult.totalCount,
    }
  }

  async listManaged(): Promise<ManagedSkillView[]> {
    const canonicalRoot = await ensureDshSkillRoot(this.skillsRoot)
    const records = await this.store.list()
    const probe = this.probeDshDiscovery
      ? await this.probeDshDiscovery().catch(() => ({ checked: false, names: new Set<string>() }))
      : { checked: false, names: new Set<string>() }

    return Promise.all(records.map((record) => this.buildManagedView(canonicalRoot, record, probe)))
  }

  async install(input: InstallSkillInput): Promise<ManagedSkillView> {
    const { normalized: normalizedSource } = parseSkillSource(input.source)
    const validSkillId = assertValidSkillId(input.skillId)
    const localName = normalizeSkillDirName(validSkillId)
    const canonicalRoot = await ensureDshSkillRoot(this.skillsRoot)
    const targetDir = await resolveSafeSkillDir(canonicalRoot, localName)

    const existingRecord = await this.store.get(localName)
    const diskExists = await pathExists(targetDir)
    if ((existingRecord || diskExists) && !input.overwrite) {
      throw new SkillManagerError(
        'ALREADY_EXISTS',
        existingRecord
          ? `Skill "${localName}" is already installed (${existingRecord.source}). Confirm overwrite to reinstall.`
          : `Directory "${localName}" already exists in DSH Skill Root. Confirm overwrite to replace it.`,
        409,
        {
          localName,
          managed: Boolean(existingRecord),
          existingId: existingRecord?.id,
          existingSource: existingRecord?.source,
        },
      )
    }

    const snapshot = await this.client.fetchSnapshot(normalizedSource, validSkillId)
    const fallbackDesc = input.description?.trim() || extractDescriptionFromFiles(snapshot.files)
    const normalizedFiles = normalizeSnapshotFiles(snapshot.files, localName, fallbackDesc)

    await this.writeSnapshotAtomically('install', canonicalRoot, localName, targetDir, normalizedFiles)

    const timestamp = this.now()
    const record: ManagedSkillRecord = {
      localName,
      id: `${normalizedSource}/${validSkillId}`,
      source: normalizedSource,
      skillId: validSkillId,
      name: input.name?.trim() || validSkillId,
      description: extractDescriptionFromFiles(normalizedFiles) || fallbackDesc,
      installs: typeof input.installs === 'number' && Number.isFinite(input.installs) ? input.installs : 0,
      pageUrl: buildSkillsShPageUrl(normalizedSource, validSkillId),
      installedHash: snapshot.hash,
      latestHash: snapshot.hash,
      installedAt: existingRecord?.installedAt ?? timestamp,
      updatedAt: timestamp,
      lastCheckedAt: timestamp,
      sourceStatus: 'available',
    }

    await this.store.upsert(record)
    const probe = this.probeDshDiscovery
      ? await this.probeDshDiscovery().catch(() => ({ checked: false, names: new Set<string>() }))
      : { checked: false, names: new Set<string>() }
    return this.buildManagedView(canonicalRoot, record, probe)
  }

  async checkUpdates(localName?: string): Promise<UpdateCheckSummary> {
    const records = localName !== undefined
      ? [await this.requireManagedRecord(localName)]
      : await this.store.list()

    const checkedAt = this.now()
    const results: UpdateCheckEntry[] = []

    for (const record of records) {
      const entry = await this.checkSingleRecord(record, checkedAt)
      results.push(entry)
    }

    await this.store.updateLastCheckedAt(checkedAt)

    return {
      checkedAt,
      checkedCount: results.length,
      updatesAvailable: results.filter((r) => r.status === 'update_available').length,
      unavailableCount: results.filter((r) => r.status === 'source_unavailable').length,
      failedCount: results.filter((r) => r.status === 'check_failed').length,
      results,
    }
  }

  async update(localName: string): Promise<ManagedSkillView> {
    const validName = assertValidSkillDirName(localName)
    const record = await this.requireManagedRecord(validName)
    const canonicalRoot = await ensureDshSkillRoot(this.skillsRoot)
    const targetDir = await resolveSafeSkillDir(canonicalRoot, validName)
    const timestamp = this.now()

    let snapshot: SkillSnapshot
    try {
      snapshot = await this.client.fetchSnapshot(record.source, record.skillId)
    } catch (error) {
      if (isSkillManagerError(error) && error.code === 'SOURCE_UNAVAILABLE') {
        await this.store.upsert({
          ...record,
          lastCheckedAt: timestamp,
          sourceStatus: 'source_unavailable',
          lastError: error.message,
        })
        throw error
      }
      const message = error instanceof Error ? error.message : String(error)
      await this.store.upsert({
        ...record,
        lastCheckedAt: timestamp,
        sourceStatus: 'check_failed',
        lastError: message,
      })
      throw new SkillManagerError(
        'UPDATE_FAILED',
        `Failed to update "${validName}": ${message}`,
        502,
        { localName: validName },
        error,
      )
    }

    const fallbackDesc = extractDescriptionFromFiles(snapshot.files) || record.description
    const normalizedFiles = normalizeSnapshotFiles(snapshot.files, validName, fallbackDesc)

    try {
      await this.writeSnapshotAtomically('update', canonicalRoot, validName, targetDir, normalizedFiles)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      await this.store.upsert({
        ...record,
        lastCheckedAt: timestamp,
        lastError: message,
      })
      if (isSkillManagerError(error) && error.code === 'PATH_SECURITY_ERROR') {
        throw error
      }
      throw new SkillManagerError(
        'UPDATE_FAILED',
        `Update failed for "${validName}" and previous version was preserved: ${message}`,
        502,
        { localName: validName, rolledBack: true },
        error,
      )
    }

    const updatedRecord: ManagedSkillRecord = {
      ...record,
      description: extractDescriptionFromFiles(normalizedFiles) || record.description,
      installedHash: snapshot.hash,
      latestHash: snapshot.hash,
      updatedAt: timestamp,
      lastCheckedAt: timestamp,
      sourceStatus: 'available',
      lastError: undefined,
    }

    await this.store.upsert(updatedRecord)
    const probe = this.probeDshDiscovery
      ? await this.probeDshDiscovery().catch(() => ({ checked: false, names: new Set<string>() }))
      : { checked: false, names: new Set<string>() }
    return this.buildManagedView(canonicalRoot, updatedRecord, probe)
  }

  async updateAll(): Promise<BatchUpdateSummary> {
    const records = await this.store.list()
    const targets = records.filter((r) => r.sourceStatus === 'update_available')
    const updated: ManagedSkillView[] = []
    const failed: Array<{ localName: string; code: string; message: string }> = []

    for (const record of targets) {
      try {
        const view = await this.update(record.localName)
        updated.push(view)
      } catch (error) {
        failed.push({
          localName: record.localName,
          code: isSkillManagerError(error) ? error.code : 'UPDATE_FAILED',
          message: error instanceof Error ? error.message : String(error),
        })
      }
    }

    return { updated, failed }
  }

  async uninstall(localName: string): Promise<{ readonly localName: string; readonly removedPath: string }> {
    const validName = assertValidSkillDirName(localName)
    await this.requireManagedRecord(validName)
    const canonicalRoot = await ensureDshSkillRoot(this.skillsRoot)
    const targetDir = await resolveSafeSkillDir(canonicalRoot, validName)
    assertInsideRoot(canonicalRoot, targetDir, { allowEqual: false })

    // Verify target is not a symlink before recursive delete.
    try {
      const stats = await lstat(targetDir)
      if (stats.isSymbolicLink()) {
        throw new SkillManagerError(
          'PATH_SECURITY_ERROR',
          `Refusing to delete symlink "${validName}"`,
          400,
          { localName: validName },
        )
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error
      }
    }

    await rm(targetDir, { recursive: true, force: true })
    await this.store.remove(validName)
    return { localName: validName, removedPath: targetDir }
  }

  private async requireManagedRecord(localName: string): Promise<ManagedSkillRecord> {
    const validName = assertValidSkillDirName(localName)
    const record = await this.store.get(validName)
    if (!record) {
      throw new SkillManagerError(
        'NOT_MANAGED',
        `Skill "${validName}" is not managed by dsh-skills-sh-manager`,
        404,
        { localName: validName },
      )
    }
    return record
  }

  private async checkSingleRecord(record: ManagedSkillRecord, checkedAt: number): Promise<UpdateCheckEntry> {
    try {
      const snapshot = await this.client.fetchSnapshot(record.source, record.skillId)
      const status: SourceStatus = snapshot.hash !== record.installedHash ? 'update_available' : 'available'
      await this.store.upsert({
        ...record,
        latestHash: snapshot.hash,
        lastCheckedAt: checkedAt,
        sourceStatus: status,
        lastError: undefined,
      })
      return {
        localName: record.localName,
        id: record.id,
        status,
        installedHash: record.installedHash,
        latestHash: snapshot.hash,
      }
    } catch (error) {
      const status: SourceStatus = isSkillManagerError(error) && error.code === 'SOURCE_UNAVAILABLE'
        ? 'source_unavailable'
        : 'check_failed'
      const message = error instanceof Error ? error.message : String(error)
      await this.store.upsert({
        ...record,
        lastCheckedAt: checkedAt,
        sourceStatus: status,
        lastError: message,
      })
      return {
        localName: record.localName,
        id: record.id,
        status,
        installedHash: record.installedHash,
        error: message,
      }
    }
  }

  private async writeSnapshotAtomically(
    operation: 'install' | 'update',
    canonicalRoot: string,
    localName: string,
    targetDir: string,
    files: readonly SnapshotFile[],
  ): Promise<void> {
    const opId = `${operation}-${randomUUID()}`
    const stagedDir = await resolveStagingPath(canonicalRoot, opId)
    const backupDir = await resolveStagingPath(canonicalRoot, `backup-${randomUUID()}`)
    let movedOriginalToBackup = false

    try {
      await mkdir(stagedDir, { recursive: true })

      // Validate and stage EVERY snapshot file inside <DSH Skill Root>/.skills-sh-staging/<opId>
      for (const file of files) {
        const { absolutePath } = await resolveSafeSnapshotFilePath(canonicalRoot, stagedDir, file.path)
        await mkdir(dirname(absolutePath), { recursive: true })
        await writeFile(absolutePath, file.contents, 'utf8')
      }

      if (this.onBeforeSwap) {
        await this.onBeforeSwap({ operation, localName, stagedDir })
      }

      if (await pathExists(targetDir)) {
        await rename(targetDir, backupDir)
        movedOriginalToBackup = true
      }

      await rename(stagedDir, targetDir)

      if (movedOriginalToBackup) {
        await rm(backupDir, { recursive: true, force: true }).catch(() => {})
      }
    } catch (error) {
      // Roll back previous installation if it was moved to backup before the error occurred.
      if (movedOriginalToBackup) {
        await rm(targetDir, { recursive: true, force: true }).catch(() => {})
        await rename(backupDir, targetDir).catch(() => {})
      }
      await rm(stagedDir, { recursive: true, force: true }).catch(() => {})
      throw error
    }
  }

  private async buildManagedView(
    canonicalRoot: string,
    record: ManagedSkillRecord,
    probe: DshDiscoveryProbeResult,
  ): Promise<ManagedSkillView> {
    const installedPath = join(canonicalRoot, record.localName)
    const skillMdPath = join(installedPath, 'SKILL.md')
    let dshDiscovery: DshDiscoveryState = 'missing'

    try {
      const content = await readFile(skillMdPath, 'utf8')
      if (!isDshDiscoverableSkillMd(content)) {
        dshDiscovery = 'invalid'
      } else if (probe.checked && probe.names.has(record.localName)) {
        dshDiscovery = 'discovered'
      } else {
        dshDiscovery = 'disk_only'
      }
    } catch {
      dshDiscovery = 'missing'
    }

    const filesCount = await countFilesRecursive(installedPath)

    return {
      ...record,
      filesCount,
      dshDiscovery,
      updateAvailable: record.sourceStatus === 'update_available',
      installedPath,
    }
  }
}
