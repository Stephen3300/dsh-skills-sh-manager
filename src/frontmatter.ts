import { normalizeSkillDirName } from './path-guard.ts'
import type { SnapshotFile } from './protocol.ts'

export interface ParsedFrontmatter {
  readonly hasFrontmatter: boolean
  readonly fields: Record<string, string>
  readonly body: string
}

const KEBAB_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function unquoteYamlScalar(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed
      .slice(1, -1)
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '\r')
      .replace(/\\t/g, '\t')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\')
  }
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/g, "'")
  }
  return trimmed
}

/**
 * Parse YAML frontmatter fields from a SKILL.md document, supporting single-line scalars
 * as well as `|` / `>` block scalars and indented continuations.
 */
export function parseSkillFrontmatter(markdown: string): ParsedFrontmatter {
  const normalized = markdown.replace(/\r\n/g, '\n')
  const match = /^---\n([\s\S]*?)\n---(?:\n|$)([\s\S]*)$/.exec(normalized)
  if (!match) {
    return { hasFrontmatter: false, fields: {}, body: normalized }
  }

  const yamlBlock = match[1] ?? ''
  const body = match[2] ?? ''
  const lines = yamlBlock.split('\n')
  const fields: Record<string, string> = {}

  let i = 0
  while (i < lines.length) {
    const line = lines[i] ?? ''
    const keyMatch = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line)
    if (!keyMatch) {
      i += 1
      continue
    }

    const key = keyMatch[1]!
    const rest = (keyMatch[2] ?? '').trim()

    if (rest === '|' || rest === '|-' || rest === '|+' || rest === '>' || rest === '>-' || rest === '>+') {
      const folded = rest.startsWith('>')
      const blockLines: string[] = []
      i += 1
      while (i < lines.length) {
        const nextLine = lines[i] ?? ''
        if (nextLine.trim() === '') {
          blockLines.push('')
          i += 1
          continue
        }
        if (/^[ \t]+/.test(nextLine)) {
          blockLines.push(nextLine.replace(/^[ \t]+/, ''))
          i += 1
          continue
        }
        break
      }
      const value = folded
        ? blockLines.join(' ').replace(/\s+/g, ' ').trim()
        : blockLines.join('\n').trim()
      fields[key] = value
      continue
    }

    if (rest.length > 0) {
      const parts = [unquoteYamlScalar(rest)]
      i += 1
      while (i < lines.length && /^[ \t]+\S/.test(lines[i] ?? '')) {
        parts.push((lines[i] ?? '').trim())
        i += 1
      }
      fields[key] = parts.join(' ').trim()
      continue
    }

    i += 1
  }

  return { hasFrontmatter: true, fields, body }
}

/**
 * Extract a concise human-readable description from a skill snapshot's SKILL.md.
 */
export function extractDescriptionFromFiles(files: readonly SnapshotFile[]): string {
  const skillMd = files.find((file) => file.path.toLowerCase() === 'skill.md')
  if (!skillMd) return ''
  return extractDescriptionFromMarkdown(skillMd.contents)
}

export function extractDescriptionFromMarkdown(markdown: string): string {
  const parsed = parseSkillFrontmatter(markdown)
  const fmDesc = parsed.fields.description?.trim()
  if (fmDesc) return fmDesc

  const lines = parsed.body
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#') && !line.startsWith('```'))
  return (lines[0] ?? '').slice(0, 280)
}

/**
 * Validate whether a SKILL.md satisfies DeepSeek Harness `@deepseek-ai/dsh-skill-filesystem` rules:
 * YAML frontmatter with kebab-case `name` and non-empty `description`.
 */
export function isDshDiscoverableSkillMd(markdown: string): boolean {
  const parsed = parseSkillFrontmatter(markdown)
  if (!parsed.hasFrontmatter) return false
  const name = parsed.fields.name?.trim() ?? ''
  const description = parsed.fields.description?.trim() ?? ''
  return KEBAB_NAME_RE.test(name) && description.length > 0
}

function yamlQuote(value: string): string {
  const singleLine = value.replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim()
  return JSON.stringify(singleLine)
}

/**
 * Guarantee the installed SKILL.md has valid DSH frontmatter (`name` in kebab-case + `description`).
 * Preserves already-valid SKILL.md verbatim so upstream formatting is untouched whenever possible.
 */
export function ensureDshDiscoverableSkillMd(
  markdown: string,
  fallbackLocalName: string,
  fallbackDescription: string,
): string {
  if (isDshDiscoverableSkillMd(markdown)) {
    return markdown
  }

  const parsed = parseSkillFrontmatter(markdown)
  const safeName = normalizeSkillDirName(parsed.fields.name || fallbackLocalName)
  const rawDescription = parsed.fields.description?.trim()
    || extractDescriptionFromMarkdown(markdown)
    || fallbackDescription.trim()
    || `Installed skill ${safeName} from skills.sh`

  const extraLines: string[] = []
  for (const [key, value] of Object.entries(parsed.fields)) {
    if (key === 'name' || key === 'description') continue
    extraLines.push(`${key}: ${yamlQuote(value)}`)
  }

  const header = [
    '---',
    `name: ${safeName}`,
    `description: ${yamlQuote(rawDescription)}`,
    ...extraLines,
    '---',
  ].join('\n')

  const body = parsed.body.replace(/^\n+/, '')
  return body ? `${header}\n\n${body}` : `${header}\n`
}
