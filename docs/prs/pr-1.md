Closes #{{ISSUE_NUMBER}}

## Summary

```text
dsh-skills-sh-manager/
├── package.json        # dsh.bundle + dsh.client + engines.dsh (>=0.2.0 <0.4.0-0)
├── cordis.patch.yml    # registers skills-sh-manager entry
├── tsdown.config.mjs   # dual build: Host ESM (lib/index.js) + Browser ModuleLoader CJS (lib/client.js)
├── tsconfig*.json      # strict TS + declaration emit
└── vitest.config.ts    # automated test harness
```

## Evidence

- **Before:** Empty repository with no build/test scripts or DSH bundle manifest.
- **After:** `npm run typecheck`, `npm run build` (22ms, 0 warnings), and `npm test` (1/1 passed) all green; `lib/client.js` wraps exports with `window.__ModuleLoader__.load({ id: "dsh-skills-sh-manager", ... })`.

## Merge Danger

**Door:** Two-way

**Blast Radius:** Low (initial scaffold only)

## AI Tools & Model

- **Tool:** Antigravity Agent
- **Model:** Gemini 4 Neon (High)

## Key Human Judgements

- Used `tsdown --config-loader native` with `tsdown.config.mjs` so builds work on Node 20/22/24 without requiring optional `unrun`.
- Set `engines.dsh: ">=0.2.0 <0.4.0-0"` and `react: ">=18.2.0 <20.0.0"` after verifying latest published DSH tags (`0.2.2-rc.5` on React 18 and `0.3.0-rc.1` on React 19).
- Committed `lib/` build outputs so `dsh plugin add github:...` installs directly without hitting pnpm v10 `allowBuilds` restrictions.
