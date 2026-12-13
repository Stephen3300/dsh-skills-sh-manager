# Optional helper script to publish this local repository, labels, Spec, and Issues to GitHub
# Prerequisites: run `gh auth login` first.
$ErrorActionPreference = 'Stop'

$Repo = "Splash-savage/dsh-skills-sh-manager"

Write-Host "Checking GitHub CLI authentication..." -ForegroundColor Cyan
gh auth status

Write-Host "Creating public GitHub repository $Repo (if it does not exist)..." -ForegroundColor Cyan
$exists = $true
try { gh repo view $Repo | Out-Null } catch { $exists = $false }
if (-not $exists) {
  gh repo create $Repo --public --description "DeepSeek Harness (DSH) plugin to browse, install, update, and uninstall skills from https://www.skills.sh/" --source . --remote origin --push
} else {
  $hasOrigin = (git remote) -contains "origin"
  if (-not $hasOrigin) {
    git remote add origin "https://github.com/$Repo.git"
  }
  git push -u origin main
}

Write-Host "Creating canonical Matt Pocock triage labels..." -ForegroundColor Cyan
$labels = @(
  @{ name = "needs-triage"; color = "ededed"; desc = "Maintainer needs to evaluate this issue" },
  @{ name = "needs-info"; color = "d876e3"; desc = "Waiting on reporter for more information" },
  @{ name = "ready-for-agent"; color = "0e8a16"; desc = "Fully specified, ready for an AFK agent" },
  @{ name = "ready-for-human"; color = "fbca04"; desc = "Requires human implementation" },
  @{ name = "wontfix"; color = "ffffff"; desc = "Will not be actioned" }
)
foreach ($l in $labels) {
  gh label create $l.name --repo $Repo --color $l.color --description $l.desc --force | Out-Null
}

Write-Host "Creating Spec and Tracer-Bullet Issues from docs/issues/..." -ForegroundColor Cyan
$specBody = Get-Content "docs/issues/00-spec.md" -Raw
$specUrl = gh issue create --repo $Repo --title "Spec: DSH Skills.sh Skill Management Plugin" --label "ready-for-agent" --body $specBody
Write-Host "Created Spec Issue: $specUrl" -ForegroundColor Green

$tickets = @(
  @{ file = "docs/issues/01-scaffold.md"; title = "Scaffold DSH plugin package, build pipeline, and verification commands" },
  @{ file = "docs/issues/02-path-guard-and-store.md"; title = "Implement Path Guard and Managed Manifest store inside DSH Skill Root" },
  @{ file = "docs/issues/03-skills-sh-client.md"; title = "Implement Skills.sh search, description enrichment, and snapshot client" },
  @{ file = "docs/issues/04-skill-manager-service.md"; title = "Implement install, duplicate conflict confirmation, update check, atomic update with rollback, and uninstall" },
  @{ file = "docs/issues/05-host-routes.md"; title = "Register authenticated DSH Host routes and DSH plugin entrypoint" },
  @{ file = "docs/issues/06-webui-panel.md"; title = "Build DSH WebUI Settings panel with Confirmation Gates, full error states, and README" }
)
foreach ($t in $tickets) {
  $body = Get-Content $t.file -Raw
  $url = gh issue create --repo $Repo --title $t.title --label "ready-for-agent" --body $body
  Write-Host "Created Ticket: $url" -ForegroundColor Green
}

Write-Host "Done! Feature branches are preserved locally and can be pushed for PR creation if desired." -ForegroundColor Cyan
