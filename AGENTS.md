# AGENTS.md

Repository instructions for AI coding agents working on `dsh-skills-sh-manager`.

## Project Overview

`dsh-skills-sh-manager` is a DeepSeek Harness (DSH) plugin that adds a dedicated Settings entry in DSH WebUI to search and install skills exclusively from <https://www.skills.sh/> and manage plugin-installed local skills (list, check updates, update, uninstall).

## Engineering Guardrails

- **Sole online source**: All remote queries, descriptions, downloads, and update checks MUST target `https://www.skills.sh/` only. Never call GitHub APIs or invoke `git clone`.
- **DSH Skill Root confinement**: Every file creation, staging write, metadata write, update, and deletion MUST stay strictly inside the resolved DSH Skill Root (`<DSH_HOME>/skills`, defaulting to `~/.dsh/skills`). Always route filesystem writes through `src/path-guard.ts`.
- **No DSH core patches**: Integrate solely through standard DSH plugin manifests (`dsh.bundle`, `dsh.client`), `ctx.connection.fetch.register`, and `settings.section` / `settings.section.icon` slots.
- **Explicit user confirmation**: Overwrite install, update, and uninstall MUST require explicit user confirmation in the UI (and explicit `overwrite: true` on the API when overwriting an existing skill directory).
- **Commands**:
  - `npm run build` — compile declaration types and build `lib/index.js` (Host ESM) + `lib/client.js` (DSH Browser ModuleLoader CJS factory)
  - `npm run typecheck` — strict TypeScript check (`tsc --noEmit`)
  - `npm test` — Vitest automated test suite

## Agent skills

### Issue tracker

GitHub Issues (`Splash-savage/dsh-skills-sh-manager`, via `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five canonical triage roles (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context (`GLOSSARY.md` and `docs/adr/` at repo root). See `docs/agents/domain.md`.
