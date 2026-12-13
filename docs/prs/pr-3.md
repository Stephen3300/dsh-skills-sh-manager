Closes #{{ISSUE_NUMBER}}

## Summary

```text
search(query)
  -> GET https://www.skills.sh/api/search
  -> concurrent description enrichment (TTL cache):
       1. GET https://www.skills.sh/api/download/<owner>/<repo>/<skillId> -> SKILL.md frontmatter description
       2. fallback: GET https://www.skills.sh/<owner>/<repo>/<skillId> -> <meta name="description">
```

## Evidence

- **Before:** No remote Skills.sh client or frontmatter normalizer.
- **After:** `npm test` passes 17/17 tests covering sole-origin enforcement, description enrichment, empty results, network errors, timeouts, HTTP 404/410 `SOURCE_UNAVAILABLE`, and DSH frontmatter normalization.

## Merge Danger

**Door:** Two-way

**Blast Radius:** Low (pure remote client and parser)

## AI Tools & Model

- **Tool:** Antigravity Agent
- **Model:** Gemini 4 Neon (High)

## Key Human Judgements

- Live probing revealed `/api/search` omits `description`, while `/api/download/<owner>/<repo>/<skillId>` works across third-party repos on `https://www.skills.sh/` and returns both `SKILL.md` and `skills-sh-tree-v2` SHA-256 `hash`. Enforced `assertAllowedSkillsShBaseUrl` to guarantee strict sole-source compliance without GitHub API or `git clone`.
