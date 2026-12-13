# Issue #1: Scaffold DSH plugin package, build pipeline, and verification commands

**Parent:** Spec: DSH Skills.sh Skill Management Plugin (`docs/issues/00-spec.md`)
**Labels:** `ready-for-agent`
**Blocked by:** None (can start immediately)

## What to build

Set up the `dsh-skills-sh-manager` TypeScript package following DSH bundle specifications (`package.json` with `dsh.bundle` + `dsh.client`, `cordis.patch.yml`, dual-target `tsdown` config emitting ESM Host `lib/index.js` and DSH ModuleLoader CJS `lib/client.js`, strict `tsconfig.json`, and `vitest` test runner) with working `build`, `typecheck`, and `test` scripts.

## Acceptance criteria

- [ ] `package.json` declares `dsh.bundle.patch` pointing to `./cordis.patch.yml`, `dsh.client.platform: "web"`, `exports` for `.` and `./client`, and `engines.dsh` compatible with DSH `0.2.x` and `0.3.x`.
- [ ] `npm run typecheck`, `npm run build`, and `npm test` all succeed cleanly.
- [ ] Built `lib/client.js` wraps exports with `window.__ModuleLoader__.load({ id: "dsh-skills-sh-manager", factory: (require) => { ... } })`.
