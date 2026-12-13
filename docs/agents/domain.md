# Domain Docs

How engineering skills consume this repository's domain documentation before making changes.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root.
- **`docs/adr/`** for architectural decisions affecting the module being edited.

## File structure

Single-context repository:

```text
/
├── GLOSSARY.md
├── docs/adr/
│   ├── 0001-skills-sh-sole-online-source.md
│   ├── 0002-dsh-skill-root-confinement.md
│   └── 0003-connection-fetch-and-settings-section.md
└── src/
```

## Rules

- Use the exact terms defined in `GLOSSARY.md` across code, tests, issues, and PRs.
- Flag any contradiction with an existing ADR explicitly before deviating.
