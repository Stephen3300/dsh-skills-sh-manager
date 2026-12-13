import { existsSync } from 'node:fs'
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ManagedManifestStore } from './managed-store.ts'
import { MANIFEST_FILE_NAME } from './path-guard.ts'
import type { ManagedSkillRecord } from './protocol.ts'

function sampleRecord(overrides: Partial<ManagedSkillRecord> = {}): ManagedSkillRecord {
  return {
    localName: 'find-skills',
    id: 'vercel-labs/skills/find-skills',
    source: 'vercel-labs/skills',
    skillId: 'find-skills',
    name: 'find-skills',
    description: 'Helps users discover skills.',
    installs: 4200,
    pageUrl: 'https://www.skills.sh/vercel-labs/skills/find-skills',
    installedHash: 'abc123',
    latestHash: 'abc123',
    installedAt: 1700000000000,
    updatedAt: 1700000000000,
    sourceStatus: 'available',
    ...overrides,
  }
}

describe('ManagedManifestStore', () => {
  let tempRoot: string
  let skillsRoot: string

  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'dsh-managed-store-'))
    skillsRoot = join(tempRoot, 'skills')
  })

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true })
  })

  it('persists, reads, updates, and removes records strictly inside DSH Skill Root', async () => {
    const store = new ManagedManifestStore(skillsRoot)
    expect(await store.list()).toEqual([])

    const rec = sampleRecord()
    await store.upsert(rec)

    expect(existsSync(join(skillsRoot, MANIFEST_FILE_NAME))).toBe(true)
    expect(await store.get('find-skills')).toEqual(rec)
    expect(await store.findById('vercel-labs/skills/find-skills')).toEqual(rec)

    const rootEntries = await readdir(tempRoot)
    expect(rootEntries).toEqual(['skills'])

    const removed = await store.remove('find-skills')
    expect(removed).toBe(true)
    expect(await store.list()).toEqual([])
  })

  it('serializes concurrent writes without losing updates', async () => {
    const store = new ManagedManifestStore(skillsRoot)
    await Promise.all([
      store.upsert(sampleRecord({ localName: 'alpha', id: 'a/b/alpha', skillId: 'alpha', name: 'alpha' })),
      store.upsert(sampleRecord({ localName: 'beta', id: 'a/b/beta', skillId: 'beta', name: 'beta' })),
      store.upsert(sampleRecord({ localName: 'gamma', id: 'a/b/gamma', skillId: 'gamma', name: 'gamma' })),
    ])
    const all = await store.list()
    expect(all.map((item) => item.localName)).toEqual(['alpha', 'beta', 'gamma'])
  })

  it('surfaces a clear error when manifest JSON is corrupted', async () => {
    const store = new ManagedManifestStore(skillsRoot)
    await store.upsert(sampleRecord())
    await writeFile(join(skillsRoot, MANIFEST_FILE_NAME), '{not-json', 'utf8')
    await expect(store.readState()).rejects.toThrow(/corrupted/i)
  })
})
