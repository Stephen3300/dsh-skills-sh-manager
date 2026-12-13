# ADR-0001: Use `https://www.skills.sh/` as the Sole Online Data Source

- **Status**: Accepted
- **Date**: 2026-12-13

## Context

The exam specification mandates: *"在线数据源：仅使用 https://www.skills.sh/"*. Community plugins often shell out to `git clone` or call `api.github.com` / `raw.githubusercontent.com`, which violates the sole-source constraint and hits anonymous GitHub API rate limits (60 req/hr).

## Decision

All remote network traffic goes exclusively to `https://www.skills.sh/`:

1. **Search**: `GET https://www.skills.sh/api/search?q=<query>&limit=<limit>` returns `id`, `source`, `skillId`, `name`, `installs`.
2. **Download & Version Hash**: `GET https://www.skills.sh/api/download/<owner>/<repo>/<skillId>` returns `{ files: [{ path, contents }], hash }` (the `skills-sh-tree-v2` SHA-256 content hash).
3. **Description Enrichment**: Search results do not include `description`. We enrich descriptions with bounded concurrency and an in-memory TTL cache from `https://www.skills.sh/api/download/<owner>/<repo>/<skillId>` (`SKILL.md` YAML frontmatter `description`), falling back to `<meta name="description">` from `https://www.skills.sh/<owner>/<repo>/<skillId>` when needed.
4. **Update & Source Validity Check**: Fetching `/api/download/<owner>/<repo>/<skillId>` compares `latestHash` against `installedHash`; HTTP 404/410 explicitly classifies the skill as `source_unavailable` (来源失效).

## Consequences

- Zero GitHub API tokens or `git` CLI required on the user's machine.
- Deterministic content-hash comparison for update checks.
- Strict compliance with the sole online data source requirement.
