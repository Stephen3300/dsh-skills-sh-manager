# Issue #3: Implement Skills.sh search, description enrichment, and snapshot client

**Parent:** Spec: DSH Skills.sh Skill Management Plugin (`docs/issues/00-spec.md`)
**Labels:** `ready-for-agent`
**Blocked by:** Issue #1

## What to build

Implement the online client communicating exclusively with `https://www.skills.sh/`: keyword search (`/api/search`), description enrichment from `SKILL.md` frontmatter via `/api/download/<owner>/<repo>/<skillId>` (with `<meta name="description">` fallback on the Skills.sh skill page), Skills.sh page URL generation (`https://www.skills.sh/<id>`), snapshot download with content hash, and typed error classification (empty results, network/timeout failure, HTTP 404/410 source unavailable).

## Acceptance criteria

- [ ] Every outgoing request targets `https://www.skills.sh/` only (enforced by URL guard).
- [ ] Search returns `name`, `description`, `source`, `installs`, `skillId`, `id`, and `pageUrl` for each item.
- [ ] Empty queries and zero-hit searches return clean empty results without crashing.
- [ ] Network failures, timeouts, 5xx errors, and 404/410 source-unavailable responses produce structured errors.
- [ ] Automated unit tests cover search, frontmatter/HTML description extraction, caching, empty results, timeouts, network failures, and 404 source unavailability.
