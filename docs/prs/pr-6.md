Closes #{{ISSUE_NUMBER}}

## Summary

```text
<SkillsManagerPanel> (registered on settings.section + settings.section.icon)
  ├── Discover Tab (search, quick chips, loading/empty/error+retry, metadata + Skills.sh link)
  ├── Managed Tab (managed list, DSH discovery badge, source status, check updates, update, uninstall)
  └── Confirmation Gate Modal (overwrite install, single update, batch update, uninstall)
```

## Evidence

- **Before:** Stub client entrypoint; no WebUI Settings panel or README install docs.
- **After:** `npm run typecheck` (0 errors), `npm run build` (`lib/index.js` + `lib/client.js`, 0 warnings), `npm test` (9 suites, 30/30 tests passing), plus live end-to-end smoke test against production `https://www.skills.sh/` (`find-skills` search -> install -> update check -> uninstall).

## Merge Danger

**Door:** Two-way

**Blast Radius:** Low (isolated `settings.section` entry, `.dsm-*` scoped styles, fixed height preventing Settings modal jump)

## AI Tools & Model

- **Tool:** Antigravity Agent
- **Model:** Gemini 4 Neon (High)

## Key Human Judgements

- Used fixed `clamp(460px, calc(100vh - 210px), 680px)` panel height and in-panel absolute confirmation modal with capture-phase `Escape` handling so opening/closing confirmations never dismisses DSH's outer Settings modal or causes layout jump.
- Added a real bundle artifact test (`src/bundle-artifact.test.ts`) executing the compiled `lib/client.js` against a mock `window.__ModuleLoader__.load` to catch packaging regressions before publishing.
