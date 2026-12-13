# Issue #5: Register authenticated DSH Host routes and DSH plugin entrypoint

**Parent:** Spec: DSH Skills.sh Skill Management Plugin (`docs/issues/00-spec.md`)
**Labels:** `ready-for-agent`
**Blocked by:** Issue #4

## What to build

Wire the Cordis Host plugin entrypoint (`src/index.ts`) and exact Fetch routes (`/api/skills-sh-manager/*`) on `ctx.connection.fetch.register()` so both DSH Web and Desktop clients reach the backend through DSH's official authentication and request-trust fence, with optional live DSH discovery probing via `ctx.skills` / `ctx.agentPresets`.

## Acceptance criteria

- [ ] Host plugin exposes `GET /status`, `GET /search`, `GET /managed`, `POST /install`, `POST /check-updates`, `POST /update`, `POST /uninstall` under `/api/skills-sh-manager`.
- [ ] Conflict responses return HTTP 409 with `code: "ALREADY_EXISTS"`; source-unavailable returns HTTP 404/410 details; network errors return HTTP 502 with user-actionable messages.
- [ ] Disposing the Cordis plugin cleanly unregisters all Fetch routes.
- [ ] Automated route tests verify every endpoint, error status code, and lifecycle cleanup.
