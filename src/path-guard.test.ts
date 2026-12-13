import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SkillManagerError } from './errors.ts'
import {
  MANIFEST_FILE_NAME,
  STAGING_DIR_NAME,
  assertInsideRoot,
  assertNoSymlinkEscape,
  assertValidSkillDirName,
  normalizeSkillDirName,
  resolveDshSkillRoot,
  resolveSafeSkillDir,
  resolveSafeSnapshotFilePath,
} from './path-guard.ts'

describe('PathGuard security boundary', () => {
  let tempRoot: string
  let skillsRoot: string
  let outsideDir: string

  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'dsh-path-guard-'))
    skillsRoot = join(tempRoot, 'dsh-home', 'skills')
    outsideDir = join(tempRoot, 'outside-secret')
    await mkdir(skillsRoot, { recursive: true })
    await mkdir(outsideDir, { recursive: true })
    await writeFile(join(outsideDir, 'secret.txt'), 'do-not-touch', 'utf8')
  })

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true })
  })

  it('resolves DSH Skill Root from DSH_HOME env or defaults to ~/.dsh/skills', () => {
    const custom = resolveDshSkillRoot({ env: { DSH_HOME: join(tempRoot, 'custom-dsh') } })
    expect(custom).toBe(resolve(tempRoot, 'custom-dsh', 'skills'))

    const fallback = resolveDshSkillRoot({ env: {}, homeDir: join(tempRoot, 'fake-home') })
    expect(fallback).toBe(resolve(tempRoot, 'fake-home', '.dsh', 'skills'))
  })

  it('normalizes arbitrary skill names into safe kebab-case slugs', () => {
    expect(normalizeSkillDirName('Find Skills!')).toBe('find-skills')
    expect(normalizeSkillDirName('vercel/react_best_practices')).toBe('vercel-react-best-practices')
    expect(() => normalizeSkillDirName('...')).toThrow(SkillManagerError)
    expect(() => normalizeSkillDirName('CON')).toThrow(SkillManagerError)
  })

  it('rejects malicious skill directory names including traversal, hidden files, and Windows devices', () => {
    const badNames = [
      '',
      '.',
      '..',
      '../escape',
      '..\\escape',
      'a/b',
      'a\\b',
      'foo\0bar',
      '.system',
      '.disabled',
      MANIFEST_FILE_NAME,
      STAGING_DIR_NAME,
      'C:evil',
      'CON',
      'nul.txt',
      ' leading-space',
      'trailing-dot.',
    ]

    for (const bad of badNames) {
      expect(() => assertValidSkillDirName(bad), `expected "${bad}" to be rejected`).toThrow(SkillManagerError)
    }

    expect(assertValidSkillDirName('find-skills')).toBe('find-skills')
    expect(assertValidSkillDirName('my_skill-2')).toBe('my_skill-2')
  })

  it('rejects paths escaping DSH Skill Root including sibling prefix tricks', () => {
    const siblingPrefix = `${skillsRoot}-evil`
    expect(() => assertInsideRoot(skillsRoot, siblingPrefix)).toThrow(SkillManagerError)
    expect(() => assertInsideRoot(skillsRoot, outsideDir)).toThrow(SkillManagerError)
    expect(() => assertInsideRoot(skillsRoot, skillsRoot)).toThrow(SkillManagerError)

    const inside = join(skillsRoot, 'find-skills', 'SKILL.md')
    expect(assertInsideRoot(skillsRoot, inside)).toBe(resolve(inside))
  })

  it('rejects unsafe snapshot relative paths (zip-slip, backslashes, drive letters, .git)', async () => {
    const skillDir = await resolveSafeSkillDir(skillsRoot, 'find-skills')
    const valid = await resolveSafeSnapshotFilePath(skillsRoot, skillDir, 'references/guide.md')
    expect(valid.normalizedRelativePath).toBe('references/guide.md')
    expect(valid.absolutePath.endsWith(join('find-skills', 'references', 'guide.md'))).toBe(true)

    const maliciousPaths = [
      '',
      '../outside.txt',
      'a/../../outside.txt',
      '/etc/passwd',
      'C:/Windows/System32/cmd.exe',
      'sub\\..\\..\\evil.txt',
      'references/file\0.md',
      '.git/config',
      'references/./SKILL.md',
      'sub/aux.md',
    ]

    for (const badPath of maliciousPaths) {
      await expect(
        resolveSafeSnapshotFilePath(skillsRoot, skillDir, badPath),
        `expected snapshot path "${badPath}" to be rejected`,
      ).rejects.toThrow(SkillManagerError)
    }
  })

  it('blocks symlink escapes pointing outside DSH Skill Root', async () => {
    const linkPath = join(skillsRoot, 'linked-skill')
    let created = false
    try {
      await symlink(outsideDir, linkPath, process.platform === 'win32' ? 'junction' : 'dir')
      created = true
    } catch {
      // Skip only if OS forbids symlinks and junctions
    }
    if (!created) return

    await expect(assertNoSymlinkEscape(skillsRoot, join(linkPath, 'SKILL.md'))).rejects.toThrow(
      SkillManagerError,
    )
    await expect(resolveSafeSkillDir(skillsRoot, 'linked-skill')).rejects.toThrow(SkillManagerError)
  })
})
