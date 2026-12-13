Closes #{{ISSUE_NUMBER}}

## Summary

```text
resolveSafeSkillDir / resolveSafeSnapshotFilePath
  -> assertValidSkillDirName (rejects .., /, \, :, \0, dotfiles, Windows devices)
  -> assertInsideRoot (relative() containment, rejects cross-drive & sibling prefix)
  -> assertNoSymlinkEscape (lstat + realpath walk from canonical DSH Skill Root)
```

## Evidence

- **Before:** No filesystem confinement or manifest persistence.
- **After:** `npm test` passes 10/10 tests including path traversal, sibling-prefix tricks, Windows reserved device names, real symlink/junction escape blocking, and serialized concurrent manifest writes.

## Merge Danger

**Door:** Two-way

**Blast Radius:** Low (isolated security and store modules)

## AI Tools & Model

- **Tool:** Antigravity Agent
- **Model:** Gemini 4 Neon (High)

## Key Human Judgements

- Verified in `deepseek-harness/packages/skill/skill-filesystem/src/discover.ts` that DSH ignores non-`.md` files and dot-directories without a top-level `SKILL.md`. Placed both `.skills-sh-manager.json` and `.skills-sh-staging/` strictly inside `<DSH_HOME>/skills` so ZERO filesystem writes occur outside the DSH Skill Root.
