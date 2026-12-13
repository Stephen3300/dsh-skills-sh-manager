# Spec: DSH Skills.sh Skill Management Plugin (`dsh-skills-sh-manager`)

Labels: `ready-for-agent`

## Problem Statement

DeepSeek Harness (DSH) users can load local skills from `<DSH_HOME>/skills`, but DSH WebUI has no built-in way to browse <https://www.skills.sh/>, inspect skill metadata, install skills safely into the DSH Skill Root, check for upstream updates, or uninstall plugin-managed skills with confirmation. Users currently have to leave DSH, manually locate skill files, copy them into `~/.dsh/skills`, and track versions by hand.

## Solution

Deliver an installable DSH plugin (`dsh-skills-sh-manager`) that registers an independent **Skills.sh 技能管理** section in DSH WebUI Settings without modifying DSH source code. Through authenticated Host routes backed exclusively by `https://www.skills.sh/`, users can search Skills.sh listings (viewing name, description, source, install count, and Skills.sh page URL), install skills so DSH automatically discovers them, list all Managed Skills, check for updates (including detecting removed/delisted sources), apply updates safely with rollback on failure, and uninstall Managed Skills — with explicit Confirmation Gates before overwrite install, update, or uninstall, and strict Path Guard confinement to the DSH Skill Root.

## User Stories

1. As a DSH user, I want to install the plugin via `dsh plugin --profile web add github:Splash-savage/dsh-skills-sh-manager`, so that I can enable it without modifying DSH source code.
2. As a DSH user, I want an independent entry in DSH WebUI Settings, so that I can open Skills.sh management alongside built-in Settings tabs.
3. As a DSH user, I want to search skills from `https://www.skills.sh/` by keyword, so that I can discover relevant skills inside DSH.
4. As a DSH user, I want each search result to display skill name, description, source (`owner/repo`), install count, and a clickable link to its Skills.sh page, so that I can evaluate a skill before installing.
5. As a DSH user, I want clear feedback during loading, empty search results, and network/timeout failures (with retry), so that I know what happened and how to recover.
6. As a DSH user, I want to install a selected skill from Skills.sh into my DSH Skill Root so that DSH discovers it automatically without restart.
7. As a DSH user, I want duplicate/existing skill detection and an explicit Confirmation Gate before overwriting an installed skill, so that I never clobber an existing skill accidentally.
8. As a DSH user, I want to view a list of all Managed Skills installed by this plugin (with name, description, source, version hash, DSH discovery status, update status, and Skills.sh link), so that I can audit what is installed.
9. As a DSH user, I want to check updates for one or all Managed Skills against Skills.sh, so that I know which skills have newer snapshots and which upstream sources have become unavailable (HTTP 404/410).
10. As a DSH user, I want a Confirmation Gate before applying an update, and automatic rollback to the previous local copy if an update download or write fails, so that my working skill is never corrupted.
11. As a DSH user, I want a Confirmation Gate before uninstalling a Managed Skill, removing its directory from the DSH Skill Root and its entry from the Managed Manifest, so that DSH no longer loads it.
12. As a security-conscious DSH user, I want all writes, staging, updates, metadata persistence, and deletes strictly confined to the DSH Skill Root via a Path Guard that rejects traversal and symlink escape, so that untrusted snapshot payloads cannot touch files outside `~/.dsh/skills`.

## Implementation Decisions

- **Sole online source (ADR-0001)**: Exclusively query `https://www.skills.sh/api/search`, `https://www.skills.sh/api/download/<owner>/<repo>/<skillId>`, and (fallback for description only) `https://www.skills.sh/<owner>/<repo>/<skillId>`.
- **DSH Skill Root confinement (ADR-0002)**: All file writes, atomic staging (`.skills-sh-staging/`), Managed Manifest (`.skills-sh-manager.json`), updates, rollbacks, and deletes occur strictly inside `<DSH_HOME>/skills` (default `~/.dsh/skills`) and pass through Path Guard.
- **DSH Plugin & Transport (ADR-0003)**: Host registers exact routes under `/api/skills-sh-manager/*` via `ctx.connection.fetch.register()`; Browser half registers `settings.section` and `settings.section.icon` as a DSH `window.__ModuleLoader__.load` lazy-CJS bundle (`lib/client.js`).
- **DSH Discovery Compatibility**: Installed `SKILL.md` frontmatter is validated (kebab-case `name` + non-empty `description`); if an upstream `SKILL.md` omits or mismatches `name`, normalize safely or reject invalid snapshots; report live DSH discovery state via optional `ctx.skills` / `ctx.agentPresets` probing when available.
- **Confirmation Gates**: UI displays an in-panel Confirmation Modal before overwrite install, single/batch update, and uninstall. Host install endpoint returns `409 Conflict` (`code: "ALREADY_EXISTS"`) unless `overwrite: true` is explicitly passed after user confirmation.

## Testing Decisions

- Test external behavior at module and HTTP route seams (not private internals), using real temporary directories as isolated DSH Skill Roots and injected mock `fetch` transports (zero real network dependency in CI, zero writes to real `~/.dsh/skills`).
- Automated Vitest suites cover:
  - Path Guard: traversal (`..`, Windows backslash, drive/UNC, null byte, dotfile target, symlink escape) for skill names, snapshot file paths, and delete targets.
  - Skills.sh Client: search parsing, description enrichment, empty results, network errors, timeouts, HTTP 404/410 source-unavailable detection.
  - Skill Manager Service: install (happy path + DSH `SKILL.md` discovery compatibility), duplicate install conflict (`ALREADY_EXISTS`) & confirmed overwrite, managed list, check updates (up-to-date, update available, source unavailable, check failed), update with atomic swap & rollback on failure, uninstall (managed only + clean removal).
  - Host Routes: full `/api/skills-sh-manager/*` HTTP contract, status codes (`200`, `400`, `404`, `405`, `409`, `502`), and error payloads.

## Out of Scope

- Managing or deleting unmanaged user/workspace/built-in skills (conflict detection warns before overwriting them, but uninstall only operates on Managed Skills).
- Installing from arbitrary third-party registries or raw Git URLs outside `https://www.skills.sh/`.
- Editing `SKILL.md` contents inline inside the plugin.
