import type { SnapshotFile } from './protocol.ts';
export interface ParsedFrontmatter {
    readonly hasFrontmatter: boolean;
    readonly fields: Record<string, string>;
    readonly body: string;
}
/**
 * Parse YAML frontmatter fields from a SKILL.md document, supporting single-line scalars
 * as well as `|` / `>` block scalars and indented continuations.
 */
export declare function parseSkillFrontmatter(markdown: string): ParsedFrontmatter;
/**
 * Extract a concise human-readable description from a skill snapshot's SKILL.md.
 */
export declare function extractDescriptionFromFiles(files: readonly SnapshotFile[]): string;
export declare function extractDescriptionFromMarkdown(markdown: string): string;
/**
 * Validate whether a SKILL.md satisfies DeepSeek Harness `@deepseek-ai/dsh-skill-filesystem` rules:
 * YAML frontmatter with kebab-case `name` and non-empty `description`.
 */
export declare function isDshDiscoverableSkillMd(markdown: string): boolean;
/**
 * Guarantee the installed SKILL.md has valid DSH frontmatter (`name` in kebab-case + `description`).
 * Preserves already-valid SKILL.md verbatim so upstream formatting is untouched whenever possible.
 */
export declare function ensureDshDiscoverableSkillMd(markdown: string, fallbackLocalName: string, fallbackDescription: string): string;
//# sourceMappingURL=frontmatter.d.ts.map