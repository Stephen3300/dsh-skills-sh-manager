# ADR-0003: Transport-Agnostic Authenticated Host Routes and Settings Section UI

- **Status**: Accepted
- **Date**: 2026-12-13

## Context

DSH plugins must work without modifying DSH source code, expose an independent entry in DSH WebUI Settings, and protect state-mutating HTTP routes against CSRF / unauthenticated local access.

## Decision

1. **Host Routes**: Register `/api/skills-sh-manager/*` via `ctx.connection.fetch.register()` (`@deepseek-ai/dsh-client-connection`). DSH's built-in `Connection` layer enforces Host/Origin trust checks, `sec-fetch-site`, and authenticated owner-peer Cookies automatically on both Web and Desktop transports.
2. **Client Slot Entry**: Export `./client` built as a DSH lazy-CJS `window.__ModuleLoader__.load` factory (`platform: "web"`) registering `settings.section` and `settings.section.icon` with id `skills-sh-manager`.
3. **DSH Discovery Verification**: When installing or updating a skill, validate `SKILL.md` frontmatter against DSH's rules (`name` + `description`), write `<DSH Skill Root>/<localName>/SKILL.md`, and optionally probe `ctx.skills` / `agentPresets` scopes to report live DSH discovery status without touching DSH source code.
4. **Zero-Friction GitHub Install**: Commit built `lib/` outputs alongside `src/` and declare `dsh.bundle.patch: "./cordis.patch.yml"`, with `engines.dsh: ">=0.2.0 <0.4.0-0"`, so `dsh plugin --profile web add github:Splash-savage/dsh-skills-sh-manager` works out of the box without requiring pnpm `allowBuilds` approval.

## Consequences

- Safe by default across Web and Desktop DSH runtimes.
- Compatible with both DSH `0.2.2-rc.x` (`latest`) and `0.3.0-rc.x` (`next`).
- One copy-pasteable install command in `README.md`.
