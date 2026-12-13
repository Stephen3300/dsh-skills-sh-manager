import { createHash } from 'node:crypto'
import { SkillManagerError } from './errors.ts'
import { extractDescriptionFromFiles } from './frontmatter.ts'
import { SKILLS_SH_ORIGIN, type RemoteSkillListing, type SkillSnapshot, type SnapshotFile } from './protocol.ts'

const GITHUB_SEGMENT_RE = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,99})$/
const SKILL_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/
const DEFAULT_TIMEOUT_MS = 12_000
const DEFAULT_CACHE_TTL_MS = 10 * 60 * 1000
const DEFAULT_ENRICH_CONCURRENCY = 5

export interface SkillsShRawSearchItem {
  readonly id?: string
  readonly source?: string
  readonly skillId?: string
  readonly name?: string
  readonly installs?: number
  readonly description?: string
}

export interface SkillsShSearchResult {
  readonly query: string
  readonly skills: readonly RemoteSkillListing[]
  readonly totalCount: number
}

export interface SkillsShClientOptions {
  readonly fetchImpl?: typeof fetch
  readonly baseUrl?: string
  readonly timeoutMs?: number
  readonly cacheTtlMs?: number
  readonly enrichConcurrency?: number
}

interface CacheEntry<T> {
  readonly value: T
  readonly expiresAt: number
}

/**
 * Validate and split a `source` string of the form `<owner>/<repo>`.
 */
export function parseSkillSource(source: string): { readonly owner: string; readonly repo: string; readonly normalized: string } {
  const trimmed = source.trim()
  const parts = trimmed.split('/')
  if (parts.length !== 2) {
    throw new SkillManagerError('INVALID_INPUT', `Invalid Skills.sh source "${source}" (expected owner/repo)`, 400)
  }
  const [owner, repo] = parts as [string, string]
  if (
    !GITHUB_SEGMENT_RE.test(owner)
    || !GITHUB_SEGMENT_RE.test(repo)
    || owner.includes('..')
    || repo.includes('..')
  ) {
    throw new SkillManagerError('INVALID_INPUT', `Invalid Skills.sh source "${source}"`, 400)
  }
  return { owner, repo, normalized: `${owner}/${repo}` }
}

/**
 * Validate a Skills.sh skillId segment.
 */
export function assertValidSkillId(skillId: string): string {
  const trimmed = skillId.trim()
  if (!SKILL_ID_RE.test(trimmed) || trimmed.includes('..')) {
    throw new SkillManagerError('INVALID_INPUT', `Invalid Skills.sh skillId "${skillId}"`, 400)
  }
  return trimmed
}

/**
 * Build the canonical `https://www.skills.sh/<owner>/<repo>/<skillId>` page URL.
 */
export function buildSkillsShPageUrl(source: string, skillId: string, baseUrl = SKILLS_SH_ORIGIN): string {
  const { owner, repo } = parseSkillSource(source)
  const validSkillId = assertValidSkillId(skillId)
  const cleanBase = baseUrl.replace(/\/+$/, '')
  return `${cleanBase}/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(validSkillId)}`
}

/**
 * Enforce ADR-0001: all outgoing online requests must stay on https://www.skills.sh (or https://skills.sh).
 */
export function assertAllowedSkillsShBaseUrl(baseUrl: string): string {
  let parsed: URL
  try {
    parsed = new URL(baseUrl)
  } catch {
    throw new SkillManagerError('INVALID_INPUT', `Invalid baseUrl "${baseUrl}"`, 400)
  }
  if (parsed.protocol !== 'https:' || (parsed.hostname !== 'www.skills.sh' && parsed.hostname !== 'skills.sh')) {
    throw new SkillManagerError(
      'INVALID_INPUT',
      `Online data source must be https://www.skills.sh/ (got "${parsed.origin}")`,
      400,
    )
  }
  return parsed.origin
}

/**
 * Compute deterministic skills-sh-tree-v2 SHA-256 hash when upstream omits hash.
 */
export function computeSnapshotHash(files: readonly SnapshotFile[]): string {
  const sorted = [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  const hash = createHash('sha256').update(`skills-sh-tree-v2\n${sorted.length}\n`)
  for (const file of sorted) {
    const pathBytes = Buffer.from(file.path, 'utf8')
    const contentBytes = Buffer.from(file.contents, 'utf8')
    hash.update(`${pathBytes.length}\n`).update(pathBytes)
    hash.update(`${contentBytes.length}\n`).update(contentBytes)
  }
  return hash.digest('hex')
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

export function extractMetaDescriptionFromHtml(html: string): string {
  const patterns = [
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["'][^>]*>/i,
    /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
  ]
  for (const re of patterns) {
    const match = re.exec(html)
    if (match?.[1]) {
      return decodeHtmlEntities(match[1])
    }
  }
  return ''
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let nextIndex = 0

  async function runWorker(): Promise<void> {
    while (nextIndex < items.length) {
      const current = nextIndex
      nextIndex += 1
      results[current] = await worker(items[current]!, current)
    }
  }

  const poolSize = Math.min(Math.max(1, concurrency), items.length)
  await Promise.all(Array.from({ length: poolSize }, () => runWorker()))
  return results
}

export class SkillsShClient {
  private readonly fetchImpl: typeof fetch
  private readonly baseUrl: string
  private readonly timeoutMs: number
  private readonly cacheTtlMs: number
  private readonly enrichConcurrency: number
  private readonly descriptionCache = new Map<string, CacheEntry<string>>()

  constructor(options: SkillsShClientOptions = {}) {
    this.fetchImpl = options.fetchImpl ?? fetch
    this.baseUrl = assertAllowedSkillsShBaseUrl(options.baseUrl ?? SKILLS_SH_ORIGIN)
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
    this.cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS
    this.enrichConcurrency = options.enrichConcurrency ?? DEFAULT_ENRICH_CONCURRENCY
  }

  private async fetchWithTimeout(url: string, headers: Record<string, string>): Promise<Response> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), this.timeoutMs)
    try {
      return await this.fetchImpl(url, {
        signal: controller.signal,
        headers: {
          'user-agent': 'dsh-skills-sh-manager/0.1.0',
          ...headers,
        },
      })
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new SkillManagerError(
          'TIMEOUT_ERROR',
          `Request to skills.sh timed out after ${this.timeoutMs}ms`,
          504,
          { url },
          error,
        )
      }
      const message = error instanceof Error ? error.message : String(error)
      throw new SkillManagerError(
        'NETWORK_ERROR',
        `Failed to reach skills.sh: ${message}`,
        502,
        { url },
        error,
      )
    } finally {
      clearTimeout(timer)
    }
  }

  /**
   * Search Skills.sh by keyword and enrich each result with its description from skills.sh.
   */
  async search(
    query: string,
    options: { readonly limit?: number; readonly enrichDescriptions?: boolean } = {},
  ): Promise<SkillsShSearchResult> {
    const normalizedQuery = query.trim()
    if (!normalizedQuery) {
      return { query: '', skills: [], totalCount: 0 }
    }

    const limit = Math.min(Math.max(Math.trunc(options.limit ?? 20), 1), 50)
    const params = new URLSearchParams({ q: normalizedQuery, limit: String(limit) })
    const url = `${this.baseUrl}/api/search?${params.toString()}`
    const response = await this.fetchWithTimeout(url, { accept: 'application/json' })

    if (!response.ok) {
      throw new SkillManagerError(
        'NETWORK_ERROR',
        `skills.sh search returned HTTP ${response.status}`,
        502,
        { status: response.status, url },
      )
    }

    let data: { skills?: unknown; count?: unknown }
    try {
      data = (await response.json()) as { skills?: unknown; count?: unknown }
    } catch (error) {
      throw new SkillManagerError(
        'NETWORK_ERROR',
        'skills.sh search returned invalid JSON',
        502,
        { url },
        error,
      )
    }

    const rawItems = Array.isArray(data.skills) ? (data.skills as SkillsShRawSearchItem[]) : []
    const validItems: Array<{
      id: string
      source: string
      skillId: string
      name: string
      installs: number
      pageUrl: string
      inlineDescription: string
    }> = []

    for (const raw of rawItems) {
      if (!raw || typeof raw.source !== 'string' || typeof raw.skillId !== 'string') continue
      try {
        const { normalized } = parseSkillSource(raw.source)
        const skillId = assertValidSkillId(raw.skillId)
        const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `${normalized}/${skillId}`
        validItems.push({
          id,
          source: normalized,
          skillId,
          name: (typeof raw.name === 'string' && raw.name.trim()) ? raw.name.trim() : skillId,
          installs: typeof raw.installs === 'number' && Number.isFinite(raw.installs) ? raw.installs : 0,
          pageUrl: buildSkillsShPageUrl(normalized, skillId, this.baseUrl),
          inlineDescription: typeof raw.description === 'string' ? raw.description.trim() : '',
        })
      } catch {
        // Drop malformed entries from upstream rather than aborting valid results.
      }
    }

    const enrich = options.enrichDescriptions !== false
    const skills = await mapWithConcurrency(
      validItems,
      this.enrichConcurrency,
      async (item): Promise<RemoteSkillListing> => {
        const description = item.inlineDescription
          || (enrich ? await this.resolveDescription(item.source, item.skillId, item.pageUrl) : '')
        return {
          id: item.id,
          source: item.source,
          skillId: item.skillId,
          name: item.name,
          description,
          installs: item.installs,
          pageUrl: item.pageUrl,
          installed: false,
        }
      },
    )

    return {
      query: normalizedQuery,
      skills,
      totalCount: typeof data.count === 'number' ? data.count : skills.length,
    }
  }

  /**
   * Fetch the full Skill Snapshot (files + hash) from `https://www.skills.sh/api/download/<owner>/<repo>/<skillId>`.
   */
  async fetchSnapshot(source: string, skillId: string): Promise<SkillSnapshot> {
    const { owner, repo } = parseSkillSource(source)
    const validSkillId = assertValidSkillId(skillId)
    const url = `${this.baseUrl}/api/download/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(validSkillId)}`
    const response = await this.fetchWithTimeout(url, { accept: 'application/json' })

    if (response.status === 404 || response.status === 410) {
      throw new SkillManagerError(
        'SOURCE_UNAVAILABLE',
        `Skill "${owner}/${repo}/${validSkillId}" is no longer available on skills.sh (HTTP ${response.status})`,
        404,
        { source: `${owner}/${repo}`, skillId: validSkillId, status: response.status },
      )
    }

    if (!response.ok) {
      throw new SkillManagerError(
        'NETWORK_ERROR',
        `skills.sh download returned HTTP ${response.status}`,
        502,
        { source: `${owner}/${repo}`, skillId: validSkillId, status: response.status },
      )
    }

    let payload: { files?: unknown; hash?: unknown }
    try {
      payload = (await response.json()) as { files?: unknown; hash?: unknown }
    } catch (error) {
      throw new SkillManagerError(
        'INVALID_SNAPSHOT',
        `skills.sh returned malformed snapshot JSON for "${owner}/${repo}/${validSkillId}"`,
        422,
        { source: `${owner}/${repo}`, skillId: validSkillId },
        error,
      )
    }

    if (!Array.isArray(payload.files) || payload.files.length === 0) {
      throw new SkillManagerError(
        'INVALID_SNAPSHOT',
        `skills.sh snapshot for "${owner}/${repo}/${validSkillId}" contains no files`,
        422,
        { source: `${owner}/${repo}`, skillId: validSkillId },
      )
    }

    const files: SnapshotFile[] = []
    for (const entry of payload.files) {
      if (
        !entry
        || typeof entry !== 'object'
        || typeof (entry as { path?: unknown }).path !== 'string'
        || typeof (entry as { contents?: unknown }).contents !== 'string'
      ) {
        throw new SkillManagerError(
          'INVALID_SNAPSHOT',
          `skills.sh snapshot for "${owner}/${repo}/${validSkillId}" contains an invalid file entry`,
          422,
        )
      }
      files.push({
        path: (entry as { path: string }).path,
        contents: (entry as { contents: string }).contents,
      })
    }

    const hash = typeof payload.hash === 'string' && payload.hash.trim().length > 0
      ? payload.hash.trim()
      : computeSnapshotHash(files)

    // Populate description cache opportunistically when snapshot is downloaded.
    const cacheKey = `${owner}/${repo}/${validSkillId}`
    const description = extractDescriptionFromFiles(files)
    if (description) {
      this.setCachedDescription(cacheKey, description)
    }

    return { files, hash }
  }

  private getCachedDescription(key: string): string | undefined {
    const entry = this.descriptionCache.get(key)
    if (!entry) return undefined
    if (Date.now() > entry.expiresAt) {
      this.descriptionCache.delete(key)
      return undefined
    }
    return entry.value
  }

  private setCachedDescription(key: string, value: string): void {
    this.descriptionCache.set(key, {
      value,
      expiresAt: Date.now() + this.cacheTtlMs,
    })
  }

  private async resolveDescription(source: string, skillId: string, pageUrl: string): Promise<string> {
    const cacheKey = `${source}/${skillId}`
    const cached = this.getCachedDescription(cacheKey)
    if (cached !== undefined) return cached

    try {
      const snapshot = await this.fetchSnapshot(source, skillId)
      const desc = extractDescriptionFromFiles(snapshot.files)
      if (desc) {
        this.setCachedDescription(cacheKey, desc)
        return desc
      }
    } catch {
      // Fall back to Skills.sh HTML page <meta name="description"> below.
    }

    try {
      const htmlRes = await this.fetchWithTimeout(pageUrl, { accept: 'text/html' })
      if (htmlRes.ok) {
        const html = await htmlRes.text()
        const metaDesc = extractMetaDescriptionFromHtml(html)
        if (metaDesc) {
          this.setCachedDescription(cacheKey, metaDesc)
          return metaDesc
        }
      }
    } catch {
      // Non-fatal: search still returns name, source, installs, and pageUrl.
    }

    this.setCachedDescription(cacheKey, '')
    return ''
  }
}
