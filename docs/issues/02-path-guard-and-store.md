# Issue #2: Implement Path Guard and Managed Manifest store inside DSH Skill Root

**Parent:** Spec: DSH Skills.sh Skill Management Plugin (`docs/issues/00-spec.md`)
**Labels:** `ready-for-agent`
**Blocked by:** Issue #1

## What to build

Build the Path Guard security boundary and Managed Manifest persistence layer strictly confined to `<DSH_HOME>/skills` (default `~/.dsh/skills`). Guarantee that every skill directory name, snapshot relative file path, staging directory, manifest file, and deletion target stays inside the canonical DSH Skill Root and rejects traversal, reserved paths, and symlink escapes.

## Acceptance criteria

- [ ] `resolveDshSkillRoot()` respects `DSH_HOME` env override and defaults to `~/.dsh/skills`.
- [ ] Path Guard rejects `..`, absolute paths, Windows backslashes/drive letters, null bytes, hidden/reserved names (`.skills-sh-manager.json`, `.skills-sh-staging`, `.system`), and symlinked directories escaping the root.
- [ ] Managed Manifest reads/writes atomically to `<DSH Skill Root>/.skills-sh-manager.json` via temp file inside `<DSH Skill Root>`.
- [ ] Automated tests prove path traversal and symlink escape attempts are blocked with typed errors.
