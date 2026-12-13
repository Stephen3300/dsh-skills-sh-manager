Closes #{{ISSUE_NUMBER}}

## Summary

```text
apply(ctx)
  -> ctx.inject(['connection'], host => {
       register 7 routes on host.connection.fetch:
         GET  /api/skills-sh-manager/{status,search,managed}
         POST /api/skills-sh-manager/{install,check-updates,update,uninstall}
       probeDshLiveDiscovery(host) via agentPresets.acquireScope + skills.snapshot
     })
```

## Evidence

- **Before:** Service layer had no DSH Host entrypoint or HTTP transport.
- **After:** `npm run typecheck`, `npm run build`, and `npm test` (25/25) all pass, verifying all 7 endpoints, HTTP error codes (`400/404/405/409/502`), preset-scoped discovery probing, and clean route disposal.

## Merge Danger

**Door:** Two-way

**Blast Radius:** Low (exact `/api/skills-sh-manager/*` paths only)

## AI Tools & Model

- **Tool:** Antigravity Agent
- **Model:** Gemini 4 Neon (High)

## Key Human Judgements

- Registered routes via `ctx.connection.fetch.register()` instead of raw `webServer` so every call inherits DSH's official authentication and CSRF/Origin trust fence on both Web and Desktop.
- Probed `agentPresets.acquireScope(id)` with `Symbol.asyncDispose` cleanup because DSH 0.2.x/0.3.x mounts `dsh-skill-filesystem` at preset scope rather than global scope.
