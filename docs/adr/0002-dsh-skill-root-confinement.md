# ADR-0002: Confine All Filesystem Mutations Strictly Inside DSH Skill Root

- **Status**: Accepted
- **Date**: 2026-12-13

## Context

The specification requires: *"写入、更新和删除操作只能发生在 DSH 技能目录内"*. Writing staging files to `/tmp` or storing plugin state in `~/.dsh/plugin-state.json` would write outside `<DSH_HOME>/skills`.

## Decision

1. Resolve the canonical **DSH Skill Root** (`$DSH_HOME/skills` or `~/.dsh/skills`) and create it if missing.
2. Store the **Managed Manifest** at `<DSH Skill Root>/.skills-sh-manager.json` (written via temp file inside `<DSH Skill Root>` + atomic rename). DSH's `@deepseek-ai/dsh-skill-filesystem` only scans `<dir>/SKILL.md` and top-level `*.md`, so `.skills-sh-manager.json` is cleanly ignored.
3. Stage installs and updates inside `<DSH Skill Root>/.skills-sh-staging/<op-id>/` (which has no top-level `SKILL.md`, so DSH ignores it), and perform safe backup + swap + rollback on update failure inside `<DSH Skill Root>/.skills-sh-staging/`.
4. Enforce `PathGuard` before every filesystem operation:
   - Skill directory name must be a single safe kebab/slug segment (reject `/`, `\`, `..`, leading `.`, null bytes, Windows reserved characters).
   - Snapshot file paths must be relative POSIX paths with no `..`, no drive letters, no backslashes, no null bytes.
   - Resolved paths and `realpath` ancestors MUST share the canonical DSH Skill Root prefix; symlinks escaping the root are rejected.

## Consequences

- Zero writes outside `<DSH_HOME>/skills`.
- Failed updates roll back cleanly to the previous version on disk without corrupting the installed skill.
- Strong defense against malicious or tampered snapshot file paths (zip-slip / path-traversal style payloads).
