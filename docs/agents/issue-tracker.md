# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues in `Splash-savage/dsh-skills-sh-manager`. Use the `gh` CLI for all operations.

## Conventions

- **Create an issue**: `gh issue create --title "..." --body "..."`.
- **Read an issue**: `gh issue view <number> --json number,title,body,labels,comments`.
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments`.
- **Make an issue a sub-issue of a parent**: `gh issue create --parent <parent> ...` or `gh issue edit <parent> --add-sub-issue <child>`.
- **Blocking**: GitHub native issue dependencies via `gh issue create --blocked-by <n> ...` or `gh issue edit <child> --add-blocked-by <blocker>`.
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`.
- **Close**: post explanation with `gh issue comment <number> --body "..."`, then `gh issue close <number>`, or link via `Closes #<number>` in the merged PR.

## Pull requests as a triage surface

**PRs as a request surface: no.**

## Local Mirror

When working offline prior to GitHub authentication, full specs, tracer-bullet tickets, and PR descriptions are mirrored under `docs/issues/` and can be synchronized to GitHub Issues via `scripts/publish-to-github.ps1`.
