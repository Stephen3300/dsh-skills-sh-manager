# Issue #4: Implement install, duplicate conflict confirmation, update check, atomic update with rollback, and uninstall

**Parent:** Spec: DSH Skills.sh Skill Management Plugin (`docs/issues/00-spec.md`)
**Labels:** `ready-for-agent`
**Blocked by:** Issue #2, Issue #3

## What to build

Build the core SkillManager service orchestrating installation from Skills.sh snapshots into `<DSH Skill Root>/<localName>/`, DSH `SKILL.md` frontmatter validation and discovery status probing, duplicate install conflict detection (requiring explicit `overwrite: true`), listing Managed Skills, checking single/all skills for updates (distinguishing `available`, `update_available`, `source_unavailable`, and `check_failed`), atomic update with automatic rollback to the previous version on write/download failure, and uninstalling Managed Skills cleanly.

## Acceptance criteria

- [ ] Installing a valid skill writes `SKILL.md` and companion files into `<DSH Skill Root>/<localName>/` and records it in the Managed Manifest.
- [ ] Installing over an already-installed or colliding directory returns a conflict error (`ALREADY_EXISTS`) unless `overwrite: true` is passed.
- [ ] Checking updates detects hash changes (`update_available`), unchanged hashes (`available`), deleted upstream skills (`source_unavailable`), and network errors (`check_failed`).
- [ ] Updating replaces files atomically inside `<DSH Skill Root>` and rolls back cleanly if download or staging fails, preserving the prior working version.
- [ ] Uninstalling removes only Managed Skills from `<DSH Skill Root>` and the Managed Manifest, rejecting unmanaged or escaped targets.
- [ ] Automated tests cover install, duplicate/overwrite, list, update check, update success, update failure rollback, source unavailable, and uninstall.
