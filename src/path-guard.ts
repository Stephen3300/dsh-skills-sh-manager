import { lstat, mkdir, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, posix, relative, resolve, sep } from 'node:path'
import { SkillManagerError } from './errors.ts'

export const MANIFEST_FILE_NAME = '.skills-sh-manager.json'
export const STAGING_DIR_NAME = '.skills-sh-staging'

const RESERVED_TOP_LEVEL_NAMES = new Set([
  MANIFEST_FILE_NAME,
  STAGING_DIR_NAME,
  '.system',
  '.disabled',
  '.git',
  '.',
  '..',
])

const SAFE_SKILL_DIR_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/
const SAFE_OP_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/
const WINDOWS_DRIVE_RE = /^[a-zA-Z]:/
const WINDOWS_DEVICE_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i
const MAX_SNAPSHOT_DEPTH = 12

export interface ResolveDshSkillRootOptions {
  readonly dshHome?: string
  readonly env?: NodeJS.ProcessEnv
  readonly homeDir?: string
}

/**
 * Resolve the canonical DSH Skill Root (`<DSH_HOME>/skills`, defaulting to `~/.dsh/skills`).
 */
export function resolveDshSkillRoot(options: ResolveDshSkillRootOptions = {}): string {
  const env = options.env ?? process.env
  const home = options.homeDir ?? homedir()
  const rawDshHome = options.dshHome?.trim() || env.DSH_HOME?.trim()
  const dshHome = rawDshHome ? resolve(rawDshHome) : resolve(home, '.dsh')
  return resolve(dshHome, 'skills')
}

/**
 * Normalize an arbitrary skill identifier into a safe kebab-case DSH directory name.
 */
export function normalizeSkillDirName(rawName: string): string {
  const normalized = rawName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)

  if (!normalized || RESERVED_TOP_LEVEL_NAMES.has(normalized) || WINDOWS_DEVICE_RE.test(normalized)) {
    throw new SkillManagerError(
      'PATH_SECURITY_ERROR',
      `Invalid skill directory name derived from "${rawName}"`,
      400,
      { rawName },
    )
  }
  return normalized
}

/**
 * Validate a single top-level skill directory name inside the DSH Skill Root.
 */
export function assertValidSkillDirName(skillDirName: string): string {
  if (typeof skillDirName !== 'string' || skillDirName.length === 0) {
    throw new SkillManagerError('PATH_SECURITY_ERROR', 'Skill directory name must be non-empty', 400)
  }
  if (
    skillDirName.includes('\0')
    || skillDirName.includes('/')
    || skillDirName.includes('\\')
    || skillDirName.includes('..')
    || skillDirName.includes(':')
    || skillDirName.startsWith('.')
    || skillDirName.endsWith('.')
    || skillDirName !== skillDirName.trim()
    || RESERVED_TOP_LEVEL_NAMES.has(skillDirName)
    || WINDOWS_DEVICE_RE.test(skillDirName)
    || !SAFE_SKILL_DIR_RE.test(skillDirName)
  ) {
    throw new SkillManagerError(
      'PATH_SECURITY_ERROR',
      `Unsafe skill directory name "${skillDirName}" rejected by Path Guard`,
      400,
      { skillDirName },
    )
  }
  return skillDirName
}

/**
 * Check whether `candidatePath` lies strictly inside `rootDir` (or equals it when `allowEqual` is true).
 */
export function assertInsideRoot(
  rootDir: string,
  candidatePath: string,
  options: { allowEqual?: boolean } = {},
): string {
  if (candidatePath.includes('\0') || rootDir.includes('\0')) {
    throw new SkillManagerError('PATH_SECURITY_ERROR', 'Null byte in path rejected by Path Guard', 400)
  }
  const resolvedRoot = resolve(rootDir)
  const resolvedCandidate = resolve(candidatePath)
  const rel = relative(resolvedRoot, resolvedCandidate)

  if (rel === '') {
    if (options.allowEqual) return resolvedCandidate
    throw new SkillManagerError(
      'PATH_SECURITY_ERROR',
      `Target path "${resolvedCandidate}" must be strictly inside DSH Skill Root`,
      400,
      { rootDir: resolvedRoot, candidatePath: resolvedCandidate },
    )
  }

  if (rel === '..' || rel.startsWith(`..${sep}`) || rel.startsWith('../') || isAbsolute(rel)) {
    throw new SkillManagerError(
      'PATH_SECURITY_ERROR',
      `Path "${candidatePath}" escapes DSH Skill Root "${resolvedRoot}"`,
      400,
      { rootDir: resolvedRoot, candidatePath: resolvedCandidate },
    )
  }

  return resolvedCandidate
}

async function resolveCanonicalRoot(rootDir: string): Promise<string> {
  const resolvedRoot = resolve(rootDir)
  try {
    return await realpath(resolvedRoot)
  } catch {
    return resolvedRoot
  }
}

/**
 * Ensure `rootDir` exists and is not a symlink pointing to an unexpected location, returning its canonical path.
 */
export async function ensureDshSkillRoot(rootDir: string): Promise<string> {
  const resolvedRoot = resolve(rootDir)
  await mkdir(resolvedRoot, { recursive: true })
  return realpath(resolvedRoot)
}

/**
 * Verify no existing segment along `targetPath` under `rootDir` is a symlink or escapes the canonical root.
 */
export async function assertNoSymlinkEscape(rootDir: string, targetPath: string): Promise<string> {
  const resolvedTarget = assertInsideRoot(rootDir, targetPath, { allowEqual: false })
  const canonicalRoot = await resolveCanonicalRoot(rootDir)
  const resolvedRoot = resolve(rootDir)
  const rel = relative(resolvedRoot, resolvedTarget)
  const segments = rel.split(sep).filter(Boolean)

  let current = canonicalRoot
  for (const segment of segments) {
    current = join(current, segment)
    let stats
    try {
      stats = await lstat(current)
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code === 'ENOENT') {
        // Non-existent suffix is safe once lexical containment has already been verified.
        break
      }
      throw error
    }

    if (stats.isSymbolicLink()) {
      throw new SkillManagerError(
        'PATH_SECURITY_ERROR',
        `Symlink segment "${segment}" is forbidden inside DSH Skill Root`,
        400,
        { path: current },
      )
    }

    const realCurrent = await realpath(current)
    assertInsideRoot(canonicalRoot, realCurrent, { allowEqual: false })
  }

  return join(canonicalRoot, rel)
}

/**
 * Resolve a safe top-level skill directory path strictly inside DSH Skill Root.
 */
export async function resolveSafeSkillDir(rootDir: string, skillDirName: string): Promise<string> {
  const validName = assertValidSkillDirName(skillDirName)
  const canonicalRoot = await ensureDshSkillRoot(rootDir)
  const candidate = resolve(canonicalRoot, validName)
  return assertNoSymlinkEscape(canonicalRoot, candidate)
}

/**
 * Validate and resolve a relative POSIX file path from a Skills.sh snapshot into `skillDir`.
 */
export async function resolveSafeSnapshotFilePath(
  rootDir: string,
  skillDir: string,
  relativeFilePath: string,
): Promise<{ readonly normalizedRelativePath: string; readonly absolutePath: string }> {
  if (typeof relativeFilePath !== 'string' || relativeFilePath.trim().length === 0) {
    throw new SkillManagerError('PATH_SECURITY_ERROR', 'Snapshot file path must be non-empty', 400)
  }
  if (
    relativeFilePath.includes('\0')
    || relativeFilePath.includes('\\')
    || relativeFilePath.startsWith('/')
    || relativeFilePath.startsWith('~')
    || WINDOWS_DRIVE_RE.test(relativeFilePath)
  ) {
    throw new SkillManagerError(
      'PATH_SECURITY_ERROR',
      `Unsafe snapshot file path "${relativeFilePath}" rejected by Path Guard`,
      400,
      { relativeFilePath },
    )
  }

  const rawSegments = relativeFilePath.split('/')
  if (rawSegments.length > MAX_SNAPSHOT_DEPTH) {
    throw new SkillManagerError(
      'PATH_SECURITY_ERROR',
      `Snapshot file path "${relativeFilePath}" exceeds max depth (${MAX_SNAPSHOT_DEPTH})`,
      400,
      { relativeFilePath },
    )
  }

  for (const segment of rawSegments) {
    if (
      segment.length === 0
      || segment === '.'
      || segment === '..'
      || segment === '.git'
      || segment.includes(':')
      || WINDOWS_DEVICE_RE.test(segment)
    ) {
      throw new SkillManagerError(
        'PATH_SECURITY_ERROR',
        `Unsafe path segment "${segment}" in snapshot path "${relativeFilePath}"`,
        400,
        { relativeFilePath, segment },
      )
    }
  }

  const normalizedRelativePath = posix.normalize(relativeFilePath)
  if (
    normalizedRelativePath === '.'
    || normalizedRelativePath === '..'
    || normalizedRelativePath.startsWith('../')
    || normalizedRelativePath.startsWith('/')
  ) {
    throw new SkillManagerError(
      'PATH_SECURITY_ERROR',
      `Normalized snapshot path "${normalizedRelativePath}" escapes skill directory`,
      400,
      { relativeFilePath },
    )
  }

  const canonicalRoot = await ensureDshSkillRoot(rootDir)
  const safeSkillDir = await assertNoSymlinkEscape(canonicalRoot, skillDir)
  const candidate = resolve(safeSkillDir, ...rawSegments)
  assertInsideRoot(safeSkillDir, candidate, { allowEqual: false })
  const absolutePath = await assertNoSymlinkEscape(canonicalRoot, candidate)
  return { normalizedRelativePath, absolutePath }
}

/**
 * Resolve the Managed Manifest path strictly inside DSH Skill Root.
 */
export async function resolveManifestPath(rootDir: string): Promise<string> {
  const canonicalRoot = await ensureDshSkillRoot(rootDir)
  return assertNoSymlinkEscape(canonicalRoot, resolve(canonicalRoot, MANIFEST_FILE_NAME))
}

/**
 * Resolve a staging path strictly inside `<DSH Skill Root>/.skills-sh-staging/<operationId>`.
 */
export async function resolveStagingPath(rootDir: string, operationId: string): Promise<string> {
  if (!SAFE_OP_ID_RE.test(operationId)) {
    throw new SkillManagerError('PATH_SECURITY_ERROR', `Invalid staging operation id "${operationId}"`, 400)
  }
  const canonicalRoot = await ensureDshSkillRoot(rootDir)
  const stagingRoot = await assertNoSymlinkEscape(canonicalRoot, resolve(canonicalRoot, STAGING_DIR_NAME))
  await mkdir(stagingRoot, { recursive: true })
  return assertNoSymlinkEscape(canonicalRoot, resolve(stagingRoot, operationId))
}
