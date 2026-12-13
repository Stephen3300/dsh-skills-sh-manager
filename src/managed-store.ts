import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { SkillManagerError } from './errors.ts'
import { resolveManifestPath, resolveStagingPath } from './path-guard.ts'
import type { ManagedSkillRecord } from './protocol.ts'

export interface ManagedManifestState {
  readonly version: 1
  readonly lastCheckedAt?: number
  readonly skills: Record<string, ManagedSkillRecord>
}

const EMPTY_MANIFEST: ManagedManifestState = {
  version: 1,
  skills: {},
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseManifest(raw: string): ManagedManifestState {
  const trimmed = raw.trim()
  if (!trimmed) return { ...EMPTY_MANIFEST, skills: {} }

  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch (error) {
    throw new SkillManagerError(
      'INVALID_INPUT',
      'Managed manifest JSON is corrupted and cannot be parsed',
      500,
      undefined,
      error,
    )
  }

  if (!isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.skills)) {
    throw new SkillManagerError('INVALID_INPUT', 'Managed manifest has unsupported schema', 500)
  }

  const skills: Record<string, ManagedSkillRecord> = {}
  for (const [key, entry] of Object.entries(parsed.skills)) {
    if (isRecord(entry) && typeof entry.localName === 'string' && typeof entry.id === 'string') {
      skills[key] = entry as unknown as ManagedSkillRecord
    }
  }

  return {
    version: 1,
    lastCheckedAt: typeof parsed.lastCheckedAt === 'number' ? parsed.lastCheckedAt : undefined,
    skills,
  }
}

export class ManagedManifestStore {
  private readonly skillsRoot: string
  private writeChain: Promise<void> = Promise.resolve()

  constructor(skillsRoot: string) {
    this.skillsRoot = skillsRoot
  }

  getSkillsRoot(): string {
    return this.skillsRoot
  }

  async readState(): Promise<ManagedManifestState> {
    const manifestPath = await resolveManifestPath(this.skillsRoot)
    try {
      const content = await readFile(manifestPath, 'utf8')
      return parseManifest(content)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return { version: 1, skills: {} }
      }
      throw error
    }
  }

  async list(): Promise<ManagedSkillRecord[]> {
    const state = await this.readState()
    return Object.values(state.skills).sort((a, b) => a.localName.localeCompare(b.localName))
  }

  async get(localName: string): Promise<ManagedSkillRecord | undefined> {
    const state = await this.readState()
    return state.skills[localName]
  }

  async findById(id: string): Promise<ManagedSkillRecord | undefined> {
    const state = await this.readState()
    return Object.values(state.skills).find((record) => record.id === id)
  }

  async upsert(record: ManagedSkillRecord): Promise<ManagedSkillRecord> {
    await this.mutate((state) => ({
      ...state,
      skills: {
        ...state.skills,
        [record.localName]: record,
      },
    }))
    return record
  }

  async remove(localName: string): Promise<boolean> {
    let removed = false
    await this.mutate((state) => {
      if (!(localName in state.skills)) return state
      removed = true
      const nextSkills = { ...state.skills }
      delete nextSkills[localName]
      return {
        ...state,
        skills: nextSkills,
      }
    })
    return removed
  }

  async updateLastCheckedAt(timestamp: number): Promise<void> {
    await this.mutate((state) => ({
      ...state,
      lastCheckedAt: timestamp,
    }))
  }

  async mutate(
    updater: (state: ManagedManifestState) => ManagedManifestState | Promise<ManagedManifestState>,
  ): Promise<ManagedManifestState> {
    let result!: ManagedManifestState
    const run = async () => {
      const current = await this.readState()
      const next = await updater(current)
      await this.writeAtomically(next)
      result = next
    }
    const nextChain = this.writeChain.then(run, run)
    this.writeChain = nextChain.catch(() => {})
    await nextChain
    return result
  }

  private async writeAtomically(state: ManagedManifestState): Promise<void> {
    const manifestPath = await resolveManifestPath(this.skillsRoot)
    const tempPath = await resolveStagingPath(this.skillsRoot, `manifest-${randomUUID()}`)
    const payload = `${JSON.stringify(state, null, 2)}\n`
    try {
      await writeFile(tempPath, payload, 'utf8')
      await rename(tempPath, manifestPath)
    } catch (error) {
      await rm(tempPath, { force: true }).catch(() => {})
      throw error
    }
  }
}
