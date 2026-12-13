# PR Records (Matt Pocock `/pr` Template + Exam Metadata)

Use these PR bodies when synchronizing branches to GitHub Pull Requests via `gh pr create` or `scripts/publish-to-github.ps1`.

---

## PR #1: Scaffold DSH plugin package and build pipeline (`feat/issue-1-scaffold`)

Closes #1

### Summary

```text
dsh-skills-sh-manager/
├── package.json        # dsh.bundle + dsh.client + engines.dsh (>=0.2.0 <0.4.0-0)
├── cordis.patch.yml    # registers skills-sh-manager entry
├── tsdown.config.mjs   # dual build: Host ESM (lib/index.js) + Browser ModuleLoader CJS (lib/client.js)
├── tsconfig*.json      # strict TS + declaration emit
└── vitest.config.ts    # automated test harness
```

### Evidence

- **Before:** Empty repository with no build/test scripts or DSH bundle manifest.
- **After:** `npm run typecheck`, `npm run build` (22ms, 0 warnings), and `npm test` (1/1 passed) all green; `lib/client.js` wraps exports with `window.__ModuleLoader__.load({ id: "dsh-skills-sh-manager", ... })`.

### Merge Danger

- **Door:** Two-way
- **Blast Radius:** Low (initial scaffold only)

### AI Tools & Model

- **Tool:** Antigravity Agent
- **Model:** Gemini 4 Neon (High)

### Key Human / Engineering Judgements

- Used `tsdown --config-loader native` with `tsdown.config.mjs` so builds work on Node 20/22 without requiring optional `unrun`.
- Set `engines.dsh: ">=0.2.0 <0.4.0-0"` and `react: ">=18.2.0 <20.0.0"` after verifying latest published DSH tags (`0.2.2-rc.5` on React 18 and `0.3.0-rc.1` on React 19).
- Committed `lib/` build outputs so `dsh plugin add github:...` installs directly without hitting pnpm v10 `allowBuilds` restrictions.

---

## PR #2: Path Guard and Managed Manifest store inside DSH Skill Root (`feat/issue-2-path-guard-and-store`)

Closes #2

### Summary

```text
resolveSafeSkillDir / resolveSafeSnapshotFilePath
  -> assertValidSkillDirName (rejects .., /, \, :, \0, dotfiles, Windows devices)
  -> assertInsideRoot (relative() containment, rejects cross-drive & sibling prefix)
  -> assertNoSymlinkEscape (lstat + realpath walk from canonical DSH Skill Root)
```

### Evidence

- **Before:** No filesystem confinement or manifest persistence.
- **After:** `npm test` passes 10/10 tests including path traversal, sibling-prefix tricks, Windows reserved device names, real symlink/junction escape blocking, and serialized concurrent manifest writes.

### Merge Danger

- **Door:** Two-way
- **Blast Radius:** Low (new isolated modules)

### AI Tools & Model

- **Tool:** Antigravity Agent
- **Model:** Gemini 4 Neon (High)

### Key Human / Engineering Judgements

- Verified in `deepseek-harness/packages/skill/skill-filesystem/src/discover.ts` that DSH ignores non-`.md` files and dot-directories without a top-level `SKILL.md`. Placed both `.skills-sh-manager.json` and `.skills-sh-staging/` strictly inside `<DSH_HOME>/skills` so ZERO filesystem writes occur outside the DSH Skill Root.

---

## PR #3: Skills.sh sole-source search, description enrichment, and snapshot client (`feat/issue-3-skills-sh-client`)

Closes #3

### Summary

```text
search(query)
  -> GET https://www.skills.sh/api/search
  -> concurrent description enrichment (TTL cache):
       1. GET https://www.skills.sh/api/download/<owner>/<repo>/<skillId> -> SKILL.md frontmatter description
       2. fallback: GET https://www.skills.sh/<owner>/<repo>/<skillId> -> <meta name="description">
```

### Evidence

- **Before:** No remote Skills.sh client or frontmatter normalizer.
- **After:** `npm test` passes 17/17 tests covering sole-origin enforcement, description enrichment, empty results, network errors, timeouts, HTTP 404/410 `SOURCE_UNAVAILABLE`, and DSH frontmatter normalization.

### Merge Danger

- **Door:** Two-way
- **Blast Radius:** Low (pure remote client & parser)

### AI Tools & Model

- **Tool:** Antigravity Agent
- **Model:** Gemini 4 Neon (High)

### Key Human / Engineering Judgements

- Live probing revealed `/api/search` omits `description`, while `/api/download/<owner>/<repo>/<skillId>` works across third-party repos on `https://www.skills.sh/` and returns both `SKILL.md` and `skills-sh-tree-v2` SHA-256 `hash`. Enforced `assertAllowedSkillsShBaseUrl` to guarantee strict sole-source compliance without GitHub API or `git clone`.

---

## PR #4: Core SkillManagerService with install, rollback update, and uninstall (`feat/issue-4-skill-manager-service`)

Closes #4

### Summary

```text
install / update
  -> check duplicate collision (409 ALREADY_EXISTS unless overwrite: true)
  -> fetchSnapshot from skills.sh
  -> validate every snapshot path via PathGuard
  -> stage into <DSH Skill Root>/.skills-sh-staging/<op-id>
  -> atomic backup + swap (rollback to backup on any error)
  -> persist ManagedManifestStore
```

### Evidence

- **Before:** Individual building blocks not orchestrated into install/update/uninstall lifecycle.
- **After:** `npm test` passes 22/22 tests including duplicate install `409` & overwrite confirmation, all 4 update-check states, simulated mid-update swap failure rollback, malicious zip-slip snapshot rejection, and refusal to uninstall unmanaged skills.

### Merge Danger

- **Door:** Two-way
- **Blast Radius:** Medium (performs bounded filesystem mutations inside DSH Skill Root)

### AI Tools & Model

- **Tool:** Antigravity Agent
- **Model:** Gemini 4 Neon (High)

### Key Human / Engineering Judgements

- Normalized non-compliant `SKILL.md` frontmatter (`ensureDshDiscoverableSkillMd`) while preserving valid files verbatim so DSH's strict kebab-case `name` + `description` discovery check never silently drops an installed skill.
- Added atomic backup-and-rollback inside `.skills-sh-staging/` so failed updates never leave a half-written skill directory.

---

## PR #5: Authenticated DSH Host routes and live discovery probe (`feat/issue-5-host-routes`)

Closes #5

### Summary

```text
apply(ctx)
  -> ctx.inject(['connection'], host => {
       register 7 routes on host.connection.fetch:
         GET  /api/skills-sh-manager/{status,search,managed}
         POST /api/skills-sh-manager/{install,check-updates,update,uninstall}
       probeDshLiveDiscovery(host) via agentPresets.acquireScope + skills.snapshot
     })
```

### Evidence

- **Before:** Service layer had no DSH Host entrypoint or HTTP transport.
- **After:** `npm run typecheck`, `npm run build`, and `npm test` (25/25) all pass, verifying all 7 endpoints, HTTP error codes (`400/404/405/409/502`), preset-scoped discovery probing, and clean route disposal.

### Merge Danger

- **Door:** Two-way
- **Blast Radius:** Low (exact `/api/skills-sh-manager/*` paths only)

### AI Tools & Model

- **Tool:** Antigravity Agent
- **Model:** Gemini 4 Neon (High)

### Key Human / Engineering Judgements

- Registered routes via `ctx.connection.fetch.register()` instead of raw `webServer` so every call inherits DSH's official authentication and CSRF/Origin trust fence on both Web and Desktop.
- Probed `agentPresets.acquireScope(id)` with `Symbol.asyncDispose` cleanup because DSH 0.2.x/0.3.x mounts `dsh-skill-filesystem` at preset scope rather than global scope.

---

## PR #6: DSH WebUI Settings panel, Confirmation Gates, and documentation (`feat/issue-6-webui-panel`)

Closes #6

### Summary

```text
<SkillsManagerPanel> (registered on settings.section + settings.section.icon)
  ├── Discover Tab (search, quick chips, loading/empty/error+retry, metadata + Skills.sh link)
  ├── Managed Tab (managed list, DSH discovery badge, source status, check updates, update, uninstall)
  └── Confirmation Gate Modal (overwrite install, single update, batch update, uninstall)
```

### Evidence

- **Before:** Stub client entrypoint; no WebUI Settings panel or README install docs.
- **After:** `npm run typecheck` (0 errors), `npm run build` (`lib/index.js` + `lib/client.js`, 0 warnings), `npm test` (9 suites, 30/30 tests passing), plus live end-to-end smoke test against production `https://www.skills.sh/` (`find-skills` search → install → update check → uninstall).

### Merge Danger

- **Door:** Two-way
- **Blast Radius:** Low (isolated `settings.section` entry, `.dsm-*` scoped styles, fixed height preventing Settings modal jump)

### AI Tools & Model

- **Tool:** Antigravity Agent
- **Model:** Gemini 4 Neon (High)

### Key Human / Engineering Judgements

- Used fixed `clamp(460px, calc(100vh - 210px), 680px)` panel height and in-panel absolute confirmation modal with capture-phase `Escape` handling so opening/closing confirmations never dismisses DSH's outer Settings modal or causes layout jump.
- Added a real bundle artifact test (`src/bundle-artifact.test.ts`) executing the compiled `lib/client.js` against a mock `window.__ModuleLoader__.load` to catch packaging regressions before publishing.
