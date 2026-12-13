import { describe, expect, it } from 'vitest'
import { API_ROOT, ENTRY_ID, PACKAGE_NAME, SKILLS_SH_ORIGIN } from './protocol.ts'

describe('plugin manifest constants', () => {
  it('exposes consistent plugin identifiers and sole online origin', () => {
    expect(PACKAGE_NAME).toBe('dsh-skills-sh-manager')
    expect(ENTRY_ID).toBe('skills-sh-manager')
    expect(API_ROOT).toBe('/api/skills-sh-manager')
    expect(SKILLS_SH_ORIGIN).toBe('https://www.skills.sh')
  })
})
