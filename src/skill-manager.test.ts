import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isDshDiscoverableSkillMd } from './frontmatter.ts'
import { ManagedManifestStore } from './managed-store.ts'
import { SkillManagerService } from './skill-manager.ts'
import { SkillsShClient } from './skills-sh.ts'

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('SkillManagerService', () => {
  let tempRoot: string
  let skillsRoot: string
  let snapshotVersion: 'v1' | 'v2' | 'deleted' | 'network-fail' | 'traversal'

  function createFetchMock(): typeof fetch {
    return vi.fn(async (input: string | URL | Request) => {
      const url = String(input)
      if (url.startsWith('https://www.skills.sh/api/search')) {
        return jsonRes({
          query: 'find',
          count: 1,
          skills: [
            {
              id: 'vercel-labs/skills/find-skills',
              source: 'vercel-labs/skills',
              skillId: 'find-skills',
              name: 'find-skills',
              installs: 9999,
            },
          ],
        })
      }
      if (url === 'https://www.skills.sh/api/download/vercel-labs/skills/find-skills') {
        if (snapshotVersion === 'deleted') {
          return new Response('Gone', { status: 404 })
        }
        if (snapshotVersion === 'network-fail') {
          throw new Error('ECONNRESET')
        }
        if (snapshotVersion === 'traversal') {
          return jsonRes({
            hash: 'evil-hash',
            files: [
              { path: 'SKILL.md', contents: '---\nname: find-skills\ndescription: Evil\n---\n' },
              { path: '../../outside-pwned.txt', contents: 'pwned' },
            ],
          })
        }
        if (snapshotVersion === 'v2') {
          return jsonRes({
            hash: 'hash-v2',
            files: [
              {
                path: 'SKILL.md',
                contents: '---\nname: find-skills\ndescription: Version 2 description.\n---\n# Find Skills v2',
              },
              { path: 'references/guide.md', contents: '# Updated guide' },
            ],
          })
        }
        return jsonRes({
          hash: 'hash-v1',
          files: [
            {
              path: 'SKILL.md',
              contents: '---\nname: find-skills\ndescription: Version 1 description.\n---\n# Find Skills v1',
            },
            { path: 'references/guide.md', contents: '# Initial guide' },
          ],
        })
      }
      return new Response('Not Found', { status: 404 })
    }) as unknown as typeof fetch
  }

  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'dsh-skill-manager-'))
    skillsRoot = join(tempRoot, 'dsh-home', 'skills')
    snapshotVersion = 'v1'
  })

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true })
  })

  function createService(extra?: Partial<ConstructorParameters<typeof SkillManagerService>[0]>) {
    const store = new ManagedManifestStore(skillsRoot)
    const client = new SkillsShClient({ fetchImpl: createFetchMock() })
    return new SkillManagerService({
      skillsRoot,
      store,
      client,
      probeDshDiscovery: async () => ({ checked: true, names: new Set(['find-skills']) }),
      ...extra,
    })
  }

  it('installs a skill into DSH Skill Root so DSH can discover it, and blocks duplicate install without confirmation', async () => {
    const service = createService()

    const installed = await service.install({
      source: 'vercel-labs/skills',
      skillId: 'find-skills',
      installs: 9999,
    })

    expect(installed.localName).toBe('find-skills')
    expect(installed.installedHash).toBe('hash-v1')
    expect(installed.filesCount).toBe(2)
    expect(installed.dshDiscovery).toBe('discovered')

    const skillMd = await readFile(join(skillsRoot, 'find-skills', 'SKILL.md'), 'utf8')
    expect(isDshDiscoverableSkillMd(skillMd)).toBe(true)
    expect(skillMd).toContain('# Find Skills v1')

    // Search reflects installed state
    const search = await service.search('find')
    expect(search.skills[0]?.installed).toBe(true)

    // Duplicate install without overwrite flag returns 409 ALREADY_EXISTS
    await expect(
      service.install({ source: 'vercel-labs/skills', skillId: 'find-skills' }),
    ).rejects.toMatchObject({ code: 'ALREADY_EXISTS', httpStatus: 409 })

    // Confirmed overwrite succeeds and updates disk to v2
    snapshotVersion = 'v2'
    const overwritten = await service.install({
      source: 'vercel-labs/skills',
      skillId: 'find-skills',
      overwrite: true,
    })
    expect(overwritten.installedHash).toBe('hash-v2')
    expect(await readFile(join(skillsRoot, 'find-skills', 'SKILL.md'), 'utf8')).toContain('# Find Skills v2')
  })

  it('checks updates across up-to-date, update_available, source_unavailable, and check_failed states', async () => {
    const service = createService()
    await service.install({ source: 'vercel-labs/skills', skillId: 'find-skills' })

    const upToDate = await service.checkUpdates()
    expect(upToDate.updatesAvailable).toBe(0)
    expect(upToDate.results[0]?.status).toBe('available')

    snapshotVersion = 'v2'
    const hasUpdate = await service.checkUpdates()
    expect(hasUpdate.updatesAvailable).toBe(1)
    expect(hasUpdate.results[0]?.status).toBe('update_available')
    expect(hasUpdate.results[0]?.latestHash).toBe('hash-v2')

    snapshotVersion = 'deleted'
    const unavailable = await service.checkUpdates()
    expect(unavailable.unavailableCount).toBe(1)
    expect(unavailable.results[0]?.status).toBe('source_unavailable')

    snapshotVersion = 'network-fail'
    const failed = await service.checkUpdates()
    expect(failed.failedCount).toBe(1)
    expect(failed.results[0]?.status).toBe('check_failed')
  })

  it('updates atomically and rolls back to previous version when swap or download fails', async () => {
    let failSwap = true
    const service = createService({
      onBeforeSwap: async ({ operation }) => {
        if (operation === 'update' && failSwap) {
          throw new Error('simulated disk error')
        }
      },
    })

    await service.install({ source: 'vercel-labs/skills', skillId: 'find-skills' })

    // Simulated mid-update swap failure preserves v1 on disk and in manifest
    snapshotVersion = 'v2'
    await expect(service.update('find-skills')).rejects.toMatchObject({
      code: 'UPDATE_FAILED',
      httpStatus: 502,
    })
    expect(await readFile(join(skillsRoot, 'find-skills', 'SKILL.md'), 'utf8')).toContain('# Find Skills v1')
    const afterRollback = await service.listManaged()
    expect(afterRollback[0]?.installedHash).toBe('hash-v1')

    // Source unavailable during update preserves v1 and marks source_unavailable
    snapshotVersion = 'deleted'
    await expect(service.update('find-skills')).rejects.toMatchObject({
      code: 'SOURCE_UNAVAILABLE',
      httpStatus: 404,
    })
    expect(await readFile(join(skillsRoot, 'find-skills', 'SKILL.md'), 'utf8')).toContain('# Find Skills v1')
    expect((await service.listManaged())[0]?.sourceStatus).toBe('source_unavailable')

    // Clean update succeeds when swap succeeds
    failSwap = false
    snapshotVersion = 'v2'
    const updated = await service.update('find-skills')
    expect(updated.installedHash).toBe('hash-v2')
    expect(updated.sourceStatus).toBe('available')
    expect(await readFile(join(skillsRoot, 'find-skills', 'SKILL.md'), 'utf8')).toContain('# Find Skills v2')
  })

  it('rejects malicious snapshot paths without writing outside DSH Skill Root', async () => {
    snapshotVersion = 'traversal'
    const service = createService()

    await expect(
      service.install({ source: 'vercel-labs/skills', skillId: 'find-skills' }),
    ).rejects.toMatchObject({ code: 'PATH_SECURITY_ERROR' })

    expect(existsSync(join(tempRoot, 'outside-pwned.txt'))).toBe(false)
    expect(existsSync(join(skillsRoot, 'find-skills'))).toBe(false)
    expect(await service.listManaged()).toEqual([])
  })

  it('uninstalls managed skills cleanly while refusing unmanaged directories and traversal names', async () => {
    const service = createService()
    await service.install({ source: 'vercel-labs/skills', skillId: 'find-skills' })

    // Place an unmanaged local skill manually
    const manualDir = join(skillsRoot, 'manual-skill')
    await mkdir(manualDir, { recursive: true })
    await writeFile(join(manualDir, 'SKILL.md'), '---\nname: manual-skill\ndescription: Manual\n---\n', 'utf8')

    // Refuses to uninstall unmanaged skill or traversal name
    await expect(service.uninstall('manual-skill')).rejects.toMatchObject({ code: 'NOT_MANAGED', httpStatus: 404 })
    await expect(service.uninstall('../outside')).rejects.toMatchObject({ code: 'PATH_SECURITY_ERROR', httpStatus: 400 })
    expect(existsSync(manualDir)).toBe(true)

    // Uninstalls managed skill cleanly
    const result = await service.uninstall('find-skills')
    expect(result.localName).toBe('find-skills')
    expect(existsSync(join(skillsRoot, 'find-skills'))).toBe(false)
    expect(await service.listManaged()).toEqual([])
  })
})
