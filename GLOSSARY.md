# Domain Glossary

Canonical domain vocabulary for `dsh-skills-sh-manager`.

## Core Terms

- **DSH Skill Root**: The single directory on the local host where DeepSeek Harness discovers user-level skills: `<DSH_HOME>/skills` (resolving `$DSH_HOME` when set, otherwise `~/.dsh/skills`). All plugin filesystem mutations are strictly confined to this root.
- **Skills.sh Listing**: A remote skill record returned from `https://www.skills.sh/api/search`, enriched with its description from `https://www.skills.sh/`, carrying `id` (`<owner>/<repo>/<skillId>`), `name`, `description`, `source` (`<owner>/<repo>`), `skillId`, `installs`, and `pageUrl` (`https://www.skills.sh/<id>`).
- **Skill Snapshot**: The immutable file bundle and content hash (`{ files: Array<{ path, contents }>, hash: string }`) returned by `https://www.skills.sh/api/download/<owner>/<repo>/<skillId>`.
- **Managed Skill**: A local skill installed into `<DSH Skill Root>/<localName>/` and tracked in the **Managed Manifest** (`.skills-sh-manager.json` inside DSH Skill Root). Unmanaged skills placed manually by the user are not deleted or modified without conflict detection.
- **Managed Manifest**: The JSON ledger stored at `<DSH Skill Root>/.skills-sh-manager.json` recording every Managed Skill's `localName`, `id`, `source`, `skillId`, `name`, `description`, `installs`, `pageUrl`, `installedHash`, `latestHash`, `installedAt`, `updatedAt`, `lastCheckedAt`, and `sourceStatus`. Ignored by DSH's `dsh-skill-filesystem` scanner because it is not a `.md` file or directory with `SKILL.md`.
- **Path Guard**: The security boundary module (`src/path-guard.ts`) that validates skill identifiers, relative snapshot file paths, symlink targets, and resolved absolute paths to guarantee every read/write/rename/delete stays strictly inside the canonical DSH Skill Root.
- **Source Status**: The availability state of a Managed Skill's upstream Skills.sh Snapshot:
  - `available`: Remote snapshot reachable and hash matches installed version.
  - `update_available`: Remote snapshot reachable and `latestHash !== installedHash`.
  - `source_unavailable`: Remote snapshot returned HTTP 404/410 (delisted or removed from Skills.sh).
  - `check_failed`: Transient network, timeout, or 5xx error while checking updates.
- **Confirmation Gate**: An explicit user confirmation step required before destructive or overwriting mutations: overwrite install (duplicate/existing skill), update, and uninstall.
- **DSH Discovery State**: Whether DSH's live skill registry (`ctx.skills` / preset scopes) or filesystem layout recognizes the installed `<localName>/SKILL.md` with valid frontmatter (`name` + `description`).
