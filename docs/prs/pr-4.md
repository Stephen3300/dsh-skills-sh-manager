Closes #{{ISSUE_NUMBER}}

## Summary

```text
install / update
  -> check duplicate collision (409 ALREADY_EXISTS unless overwrite: true)
  -> fetchSnapshot from skills.sh
  -> validate every snapshot path via PathGuard
  -> stage into <DSH Skill Root>/.skills-sh-staging/<op-id>
  -> atomic backup + swap (rollback to backup on any error)
  -> persist ManagedManifestStore
```

## Evidence

- **Before:** Individual building blocks not orchestrated into install/update/uninstall lifecycle.
- **After:** `npm test` passes 22/22 tests including duplicate install `409` & overwrite confirmation, all 4 update-check states, simulated mid-update swap failure rollback, malicious zip-slip snapshot rejection, and refusal to uninstall unmanaged skills.

## Merge Danger

**Door:** Two-way

**Blast Radius:** Medium (performs bounded filesystem mutations inside DSH Skill Root)

## AI Tools & Model

- **Tool:** Antigravity Agent
- **Model:** Gemini 4 Neon (High)

## Key Human Judgements

- Normalized non-compliant `SKILL.md` frontmatter (`ensureDshDiscoverableSkillMd`) while preserving valid files verbatim so DSH's strict kebab-case `name` + `description` discovery check never silently drops an installed skill.
- Added atomic backup-and-rollback inside `.skills-sh-staging/` so failed updates never leave a half-written skill directory.
