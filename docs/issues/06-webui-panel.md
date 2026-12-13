# Issue #6: Build DSH WebUI Settings panel with Confirmation Gates, full error states, and README

**Parent:** Spec: DSH Skills.sh Skill Management Plugin (`docs/issues/00-spec.md`)
**Labels:** `ready-for-agent`
**Blocked by:** Issue #5

## What to build

Build the DSH WebUI browser client (`src/client/`) registering an independent **Skills.sh 技能管理** entry in DSH Settings (`settings.section` + `settings.section.icon`). Include two clean tabs — **发现与安装 (Skills.sh)** and **已安装管理 (本机受管)** — displaying skill name, description, source, install count, and Skills.sh page link, with built-in Confirmation Gates before overwrite install, update, and uninstall, plus explicit UI states for loading, empty results, network failure (with retry), duplicate install conflict, update failure, and source unavailable. Complete `README.md` with a copy-pasteable `dsh plugin` install command, architecture overview, and GitHub publish script.

## Acceptance criteria

- [ ] Plugin registers `settings.section` and `settings.section.icon` with id `skills-sh-manager`, using DSH `--dsw-alias-*` theme tokens for dark/light mode compatibility.
- [ ] Search displays name, description, source, formatted install count, and clickable `https://www.skills.sh/...` link.
- [ ] Overwrite install, update (single & batch), and uninstall all open an explicit Confirmation Gate modal before mutating disk.
- [ ] Loading, empty result, network failure, duplicate install, update failure, and source unavailable states are all visibly rendered and tested.
- [ ] `npm run typecheck`, `npm run build`, and `npm test` all pass; built `lib/` artifacts are committed for zero-friction `dsh plugin add github:...` installation.
