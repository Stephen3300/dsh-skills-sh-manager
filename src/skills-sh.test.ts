import { describe, expect, it, vi } from 'vitest'
import { SkillManagerError } from './errors.ts'
import {
  SkillsShClient,
  assertAllowedSkillsShBaseUrl,
  buildSkillsShPageUrl,
  extractMetaDescriptionFromHtml,
} from './skills-sh.ts'

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('SkillsShClient', () => {
  it('enforces https://www.skills.sh as the sole allowed online data source', () => {
    expect(assertAllowedSkillsShBaseUrl('https://www.skills.sh')).toBe('https://www.skills.sh')
    expect(assertAllowedSkillsShBaseUrl('https://skills.sh')).toBe('https://skills.sh')
    expect(() => assertAllowedSkillsShBaseUrl('https://api.github.com')).toThrow(SkillManagerError)
    expect(() => assertAllowedSkillsShBaseUrl('http://www.skills.sh')).toThrow(SkillManagerError)
  })

  it('searches skills.sh, enriches descriptions from SKILL.md, and builds page URLs', async () => {
    const mockFetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input)
      if (url.startsWith('https://www.skills.sh/api/search')) {
        return jsonRes({
          query: 'find',
          count: 2,
          skills: [
            {
              id: 'vercel-labs/skills/find-skills',
              source: 'vercel-labs/skills',
              skillId: 'find-skills',
              name: 'find-skills',
              installs: 4784234,
            },
            {
              id: 'acme/tools/html-only',
              source: 'acme/tools',
              skillId: 'html-only',
              name: 'html-only',
              installs: 120,
            },
          ],
        })
      }
      if (url === 'https://www.skills.sh/api/download/vercel-labs/skills/find-skills') {
        return jsonRes({
          hash: 'hash-1',
          files: [
            {
              path: 'SKILL.md',
              contents: '---\nname: find-skills\ndescription: Discover and install skills.\n---\n# Body',
            },
          ],
        })
      }
      if (url === 'https://www.skills.sh/api/download/acme/tools/html-only') {
        return new Response('not found', { status: 404 })
      }
      if (url === 'https://www.skills.sh/acme/tools/html-only') {
        return new Response(
          '<html><head><meta name="description" content="Fallback &quot;HTML&quot; description"/></head></html>',
          { status: 200, headers: { 'content-type': 'text/html' } },
        )
      }
      throw new Error(`Unexpected URL: ${url}`)
    }) as unknown as typeof fetch

    const client = new SkillsShClient({ fetchImpl: mockFetch })
    const result = await client.search('find')

    expect(result.query).toBe('find')
    expect(result.skills).toHaveLength(2)
    expect(result.skills[0]).toMatchObject({
      name: 'find-skills',
      source: 'vercel-labs/skills',
      installs: 4784234,
      description: 'Discover and install skills.',
      pageUrl: 'https://www.skills.sh/vercel-labs/skills/find-skills',
    })
    expect(result.skills[1]?.description).toBe('Fallback "HTML" description')
    expect(buildSkillsShPageUrl('vercel-labs/skills', 'find-skills')).toBe(
      'https://www.skills.sh/vercel-labs/skills/find-skills',
    )
  })

  it('handles empty query and zero search results gracefully', async () => {
    const mockFetch = vi.fn(async () => jsonRes({ query: 'nope', count: 0, skills: [] })) as unknown as typeof fetch
    const client = new SkillsShClient({ fetchImpl: mockFetch })

    expect((await client.search('   ')).skills).toEqual([])
    expect(mockFetch).not.toHaveBeenCalled()

    const empty = await client.search('zzzz-not-found')
    expect(empty.skills).toEqual([])
    expect(empty.totalCount).toBe(0)
  })

  it('classifies HTTP 404/410 as SOURCE_UNAVAILABLE, network errors as NETWORK_ERROR, and aborts as TIMEOUT_ERROR', async () => {
    const notFoundClient = new SkillsShClient({
      fetchImpl: vi.fn(async () => new Response('missing', { status: 404 })) as unknown as typeof fetch,
    })
    await expect(notFoundClient.fetchSnapshot('vercel-labs/skills', 'deleted-skill')).rejects.toMatchObject({
      code: 'SOURCE_UNAVAILABLE',
      httpStatus: 404,
    })

    const networkClient = new SkillsShClient({
      fetchImpl: vi.fn(async () => {
        throw new TypeError('fetch failed')
      }) as unknown as typeof fetch,
    })
    await expect(networkClient.search('react')).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      httpStatus: 502,
    })

    const timeoutClient = new SkillsShClient({
      timeoutMs: 25,
      fetchImpl: vi.fn((_url, init?: RequestInit) => new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('The operation was aborted')
          err.name = 'AbortError'
          reject(err)
        })
      })) as unknown as typeof fetch,
    })
    await expect(timeoutClient.search('slow')).rejects.toMatchObject({
      code: 'TIMEOUT_ERROR',
      httpStatus: 504,
    })
  })

  it('extracts meta description cleanly from HTML variants', () => {
    expect(
      extractMetaDescriptionFromHtml('<meta content="Hello &amp; world" name="description"/>'),
    ).toBe('Hello & world')
  })
})
