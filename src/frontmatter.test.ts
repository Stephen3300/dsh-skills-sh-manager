import { describe, expect, it } from 'vitest'
import {
  ensureDshDiscoverableSkillMd,
  extractDescriptionFromMarkdown,
  isDshDiscoverableSkillMd,
  parseSkillFrontmatter,
} from './frontmatter.ts'

describe('frontmatter parser and DSH discoverability', () => {
  it('parses quoted, plain, and multiline block scalar YAML frontmatter', () => {
    const md = [
      '---',
      'name: find-skills',
      'description: >',
      '  Helps users discover',
      '  and install agent skills.',
      '---',
      '',
      '# Find Skills',
    ].join('\n')

    const parsed = parseSkillFrontmatter(md)
    expect(parsed.hasFrontmatter).toBe(true)
    expect(parsed.fields.name).toBe('find-skills')
    expect(parsed.fields.description).toBe('Helps users discover and install agent skills.')
    expect(isDshDiscoverableSkillMd(md)).toBe(true)
  })

  it('preserves valid DSH SKILL.md verbatim and repairs missing or non-kebab frontmatter', () => {
    const valid = '---\nname: react-tips\ndescription: Best practices for React.\n---\n\n# Body\n'
    expect(ensureDshDiscoverableSkillMd(valid, 'react-tips', 'fallback')).toBe(valid)

    const missingFm = '# Plain Skill\n\nUseful automation instructions for DSH.\n'
    const repaired = ensureDshDiscoverableSkillMd(missingFm, 'plain-skill', 'Fallback desc')
    expect(isDshDiscoverableSkillMd(repaired)).toBe(true)
    expect(extractDescriptionFromMarkdown(repaired)).toBe('Useful automation instructions for DSH.')

    const badName = '---\nname: My Cool Skill\ndescription: Does cool things\n---\n\nBody'
    const normalized = ensureDshDiscoverableSkillMd(badName, 'my-cool-skill', 'Fallback')
    expect(isDshDiscoverableSkillMd(normalized)).toBe(true)
    expect(parseSkillFrontmatter(normalized).fields.name).toBe('my-cool-skill')
  })
})
