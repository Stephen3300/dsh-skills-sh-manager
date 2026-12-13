import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apply, type HostContextLike } from './index.ts'
import { API_ROOT } from './protocol.ts'
import type { ConnectionFetchRoute } from './routes.ts'

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('Host plugin entrypoint and /api/skills-sh-manager/* routes', () => {
  let tempRoot: string
  let dshHome: string
  let routes: Map<string, ConnectionFetchRoute>
  let disposedCount: number
  let cleanupHost: (() => void) | undefined
  let remoteMode: 'v1' | 'v2' | 'deleted' | 'network-fail'

  function dispatch(method: string, pathAndQuery: string, body?: unknown): Promise<Response> {
    const url = new URL(pathAndQuery, 'http://localhost')
    const route = routes.get(url.pathname)
    if (!route) {
      throw new Error(`No registered route for ${url.pathname}`)
    }
    const init: RequestInit = { method }
    if (body !== undefined) {
      init.body = JSON.stringify(body)
      init.headers = { 'content-type': 'application/json' }
    }
    return route.fetch(new Request(url.href, init))
  }

  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'dsh-routes-'))
    dshHome = join(tempRoot, '.dsh')
    routes = new Map()
    disposedCount = 0
    remoteMode = 'v1'

    const mockFetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input)
      if (url.startsWith('https://www.skills.sh/api/search')) {
        if (remoteMode === 'network-fail') throw new Error('network unreachable')
        return jsonRes({
          query: 'find',
          count: 1,
          skills: [
            {
              id: 'vercel-labs/skills/find-skills',
              source: 'vercel-labs/skills',
              skillId: 'find-skills',
              name: 'find-skills',
              installs: 12345,
            },
          ],
        })
      }
      if (url === 'https://www.skills.sh/api/download/vercel-labs/skills/find-skills') {
        if (remoteMode === 'deleted') return new Response('missing', { status: 404 })
        if (remoteMode === 'network-fail') throw new Error('socket hang up')
        const hash = remoteMode === 'v2' ? 'hash-v2' : 'hash-v1'
        return jsonRes({
          hash,
          files: [
            {
              path: 'SKILL.md',
              contents: `---\nname: find-skills\ndescription: Skill ${hash}\n---\n# ${hash}`,
            },
          ],
        })
      }
      return new Response('not found', { status: 404 })
    }) as unknown as typeof fetch

    const fakeCtx: HostContextLike = {
      get: (serviceName) => {
        if (serviceName === 'skills') {
          return {
            snapshot: async () => ({
              skills: [{ name: 'find-skills', source: 'user-dsh' }],
            }),
          }
        }
        if (serviceName === 'agentPresets') {
          return {
            list: async () => [{ id: 'standard' }],
            acquireScope: async () => ({
              key: 'scope-standard',
              [Symbol.asyncDispose]: async () => {},
            }),
          }
        }
        return undefined
      },
      inject: (_deps, callback) => {
        const res = callback({
          ...fakeCtx,
          connection: {
            fetch: {
              register: (route) => {
                routes.set(route.path, route)
                return () => {
                  disposedCount += 1
                  routes.delete(route.path)
                }
              },
            },
          },
        })
        if (typeof res === 'function') cleanupHost = res
      },
    }

    apply(fakeCtx, { dshHome, fetchImpl: mockFetch })
  })

  afterEach(async () => {
    cleanupHost?.()
    await rm(tempRoot, { recursive: true, force: true })
  })

  it('registers all 7 routes and supports full search -> install -> conflict -> check -> update -> uninstall flow', async () => {
    expect(routes.size).toBe(7)

    // 1. Search
    const searchRes = await dispatch('GET', `${API_ROOT}/search?q=find&limit=10`)
    expect(searchRes.status).toBe(200)
    const searchData = (await searchRes.json()) as { skills: Array<{ name: string; description: string }> }
    expect(searchData.skills[0]).toMatchObject({ name: 'find-skills', description: 'Skill hash-v1' })

    // 2. Install
    const installRes = await dispatch('POST', `${API_ROOT}/install`, {
      source: 'vercel-labs/skills',
      skillId: 'find-skills',
      installs: 12345,
    })
    expect(installRes.status).toBe(200)
    const installed = (await installRes.json()) as { ok: boolean; skill: { dshDiscovery: string } }
    expect(installed.ok).toBe(true)
    expect(installed.skill.dshDiscovery).toBe('discovered')

    // 3. Duplicate install without overwrite returns 409 ALREADY_EXISTS
    const dupRes = await dispatch('POST', `${API_ROOT}/install`, {
      source: 'vercel-labs/skills',
      skillId: 'find-skills',
    })
    expect(dupRes.status).toBe(409)
    const dupData = (await dupRes.json()) as { code: string }
    expect(dupData.code).toBe('ALREADY_EXISTS')

    // 4. Check updates detects v2
    remoteMode = 'v2'
    const checkRes = await dispatch('POST', `${API_ROOT}/check-updates`, {})
    expect(checkRes.status).toBe(200)
    const checkData = (await checkRes.json()) as { updatesAvailable: number }
    expect(checkData.updatesAvailable).toBe(1)

    // 5. Update applies v2
    const updateRes = await dispatch('POST', `${API_ROOT}/update`, { localName: 'find-skills' })
    expect(updateRes.status).toBe(200)
    const updateData = (await updateRes.json()) as { skill: { installedHash: string } }
    expect(updateData.skill.installedHash).toBe('hash-v2')

    // 6. Managed list reflects updated skill
    const managedRes = await dispatch('GET', `${API_ROOT}/managed`)
    expect(managedRes.status).toBe(200)
    const managedData = (await managedRes.json()) as { skills: Array<{ localName: string }> }
    expect(managedData.skills).toHaveLength(1)

    // 7. Uninstall removes skill
    const uninstallRes = await dispatch('POST', `${API_ROOT}/uninstall`, { localName: 'find-skills' })
    expect(uninstallRes.status).toBe(200)

    const statusRes = await dispatch('GET', `${API_ROOT}/status`)
    const statusData = (await statusRes.json()) as { managedCount: number }
    expect(statusData.managedCount).toBe(0)
  })

  it('returns proper error status codes for bad methods, missing fields, path traversal, and network failure', async () => {
    expect((await dispatch('POST', `${API_ROOT}/status`)).status).toBe(405)
    expect((await dispatch('POST', `${API_ROOT}/install`, { source: 'only-source' })).status).toBe(400)
    expect((await dispatch('POST', `${API_ROOT}/uninstall`, { localName: '../evil' })).status).toBe(400)

    remoteMode = 'network-fail'
    const failedSearch = await dispatch('GET', `${API_ROOT}/search?q=find`)
    expect(failedSearch.status).toBe(502)
    expect(((await failedSearch.json()) as { code: string }).code).toBe('NETWORK_ERROR')
  })

  it('disposes every registered route cleanly when plugin unloads', () => {
    cleanupHost?.()
    cleanupHost = undefined
    expect(disposedCount).toBe(7)
    expect(routes.size).toBe(0)
  })
})
