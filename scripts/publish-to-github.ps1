<#
.SYNOPSIS
  End-to-end GitHub publisher for Stephen3300/dsh-skills-sh-manager.
  Creates the public repository, Matt Pocock triage labels, Spec parent issue,
  6 sub-issues with native blocked-by dependencies, and 6 REAL merged Pull Requests
  (one per feature slice) referencing each issue with test evidence, AI tool/model,
  and key human judgements.

.NOTES
  Prerequisites: run `gh auth login` first.
  Run from repository root:
    .\scripts\publish-to-github.ps1
#>
param(
  [string]$Repo = "Stephen3300/dsh-skills-sh-manager"
)

# Use Continue so Windows PowerShell 5.1 does not abort on benign stderr from git/gh;
# we explicitly check $LASTEXITCODE on every critical command.
$ErrorActionPreference = 'Continue'

# Ensure gh CLI is on PATH in fresh PowerShell sessions
$ghBin = "C:\Program Files\GitHub CLI"
if ((Test-Path $ghBin) -and ($env:Path -notlike "*$ghBin*")) {
  $env:Path = "$ghBin;$env:Path"
}

function Invoke-Checked {
  param([string]$Label, [scriptblock]$Action)
  Write-Host "==> $Label" -ForegroundColor Cyan
  & $Action
  if ($LASTEXITCODE -ne 0) {
    throw "Command failed ($Label) with exit code $LASTEXITCODE"
  }
}

function Get-IssueNumberFromUrl([string]$Url) {
  if ($Url -match '/issues/(\d+)$') { return [int]$Matches[1] }
  throw "Could not extract issue number from URL: $Url"
}

Write-Host "Checking GitHub CLI authentication..." -ForegroundColor Cyan
gh auth status
if ($LASTEXITCODE -ne 0) {
  Write-Host "You are not logged into GitHub CLI yet. Please run: gh auth login" -ForegroundColor Yellow
  exit 1
}

# Verify clean working tree
$dirty = git status --porcelain
if ($dirty) {
  throw "Working tree has uncommitted changes. Please commit or stash them first."
}

# 1. Create public GitHub repo if missing
$repoExists = $true
gh repo view $Repo *> $null
if ($LASTEXITCODE -ne 0) { $repoExists = $false }

if (-not $repoExists) {
  Invoke-Checked "Creating public repository $Repo" {
    gh repo create $Repo --public --description "DeepSeek Harness (DSH) plugin to browse, install, update, and uninstall skills from https://www.skills.sh/"
  }
}

$remotes = git remote
if ($remotes -notcontains "origin") {
  Invoke-Checked "Adding origin remote" {
    git remote add origin "https://github.com/$Repo.git"
  }
} else {
  Invoke-Checked "Updating origin remote URL" {
    git remote set-url origin "https://github.com/$Repo.git"
  }
}

# 2. Create canonical Matt Pocock triage labels
Write-Host "==> Creating Matt Pocock triage labels" -ForegroundColor Cyan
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

# 3. Create Spec parent issue
$specBody = Get-Content "docs/issues/00-spec.md" -Raw
$specUrl = (gh issue create --repo $Repo --title "Spec: DSH Skills.sh Skill Management Plugin" --label "ready-for-agent" --body $specBody).Trim()
$specNum = Get-IssueNumberFromUrl $specUrl
Write-Host "Created Spec Issue #$specNum : $specUrl" -ForegroundColor Green

# 4. Create 6 sub-issues in dependency order with native parent + blocked-by links
$slices = @(
  @{
    idx = 1
    branch = "feat/issue-1-scaffold"
    issueFile = "docs/issues/01-scaffold.md"
    prFile = "docs/prs/pr-1.md"
    title = "Scaffold DSH plugin package, build pipeline, and verification commands"
    blockedByIdx = @()
  },
  @{
    idx = 2
    branch = "feat/issue-2-path-guard-and-store"
    issueFile = "docs/issues/02-path-guard-and-store.md"
    prFile = "docs/prs/pr-2.md"
    title = "Implement Path Guard and Managed Manifest store inside DSH Skill Root"
    blockedByIdx = @(1)
  },
  @{
    idx = 3
    branch = "feat/issue-3-skills-sh-client"
    issueFile = "docs/issues/03-skills-sh-client.md"
    prFile = "docs/prs/pr-3.md"
    title = "Implement Skills.sh search, description enrichment, and snapshot client"
    blockedByIdx = @(1)
  },
  @{
    idx = 4
    branch = "feat/issue-4-skill-manager-service"
    issueFile = "docs/issues/04-skill-manager-service.md"
    prFile = "docs/prs/pr-4.md"
    title = "Implement install, duplicate conflict confirmation, update check, atomic update with rollback, and uninstall"
    blockedByIdx = @(2, 3)
  },
  @{
    idx = 5
    branch = "feat/issue-5-host-routes"
    issueFile = "docs/issues/05-host-routes.md"
    prFile = "docs/prs/pr-5.md"
    title = "Register authenticated DSH Host routes and DSH plugin entrypoint"
    blockedByIdx = @(4)
  },
  @{
    idx = 6
    branch = "feat/issue-6-webui-panel"
    issueFile = "docs/issues/06-webui-panel.md"
    prFile = "docs/prs/pr-6.md"
    title = "Build DSH WebUI Settings panel with Confirmation Gates, full error states, and README"
    blockedByIdx = @(5)
  }
)

$issueNums = @{}
foreach ($s in $slices) {
  $body = Get-Content $s.issueFile -Raw
  $body = "Part of #$specNum`n`n$body"
  $argsList = @("issue", "create", "--repo", $Repo, "--title", $s.title, "--label", "ready-for-agent", "--body", $body)
  $url = (& gh @argsList).Trim()
  $num = Get-IssueNumberFromUrl $url
  $issueNums[$s.idx] = $num
  Write-Host "Created Sub-Issue #$num ($($s.branch)): $url" -ForegroundColor Green

  # Best-effort native GitHub sub-issue & blocked-by links (supported in gh >= 2.94)
  gh issue edit $specNum --repo $Repo --add-sub-issue $num *> $null
  foreach ($blockerIdx in $s.blockedByIdx) {
    $blockerNum = $issueNums[$blockerIdx]
    gh issue edit $num --repo $Repo --add-blocked-by $blockerNum *> $null
  }
}

# 5. Replay root commit + 6 real feature branches as genuine GitHub PRs merged in order
$rootCommit = (git rev-list --max-parents=0 HEAD | Select-Object -First 1).Trim()
Write-Host "==> Pushing root setup commit ($rootCommit) to origin/main" -ForegroundColor Cyan

# Use a temporary worktree so we never disrupt local branches unexpectedly
$tmpWt = Join-Path $env:TEMP ("dsh-publish-wt-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
try {
  Invoke-Checked "Pushing initial setup commit to main" {
    git push origin "${rootCommit}:refs/heads/main"
  }

  Invoke-Checked "Creating temporary publish worktree" {
    git worktree add --detach $tmpWt $rootCommit
  }

  Push-Location $tmpWt
  try {
    git fetch origin main | Out-Null

    foreach ($s in $slices) {
      $branch = $s.branch
      $issueNum = $issueNums[$s.idx]
      $prBodyRaw = Get-Content (Join-Path $PSScriptRoot "..\$($s.prFile)") -Raw
      $prBody = $prBodyRaw.Replace("{{ISSUE_NUMBER}}", "$issueNum")

      # Find the feature commit(s) introduced on $branch relative to its parent merge base
      $sliceCommit = (git rev-parse $branch).Trim()
      Write-Host "==> Replaying $branch ($sliceCommit) as real PR for Issue #$issueNum" -ForegroundColor Cyan

      git checkout -B "pr/$branch" origin/main | Out-Null
      git cherry-pick $sliceCommit | Out-Null
      if ($LASTEXITCODE -ne 0) {
        throw "Cherry-pick failed for $branch ($sliceCommit)"
      }

      Invoke-Checked "Pushing branch $branch" {
        git push -u origin "pr/${branch}:refs/heads/${branch}" --force
      }

      $prUrl = (gh pr create --repo $Repo --base main --head $branch --title "feat: $($s.title) (#$issueNum)" --body $prBody).Trim()
      Write-Host "Created PR: $prUrl" -ForegroundColor Green

      Invoke-Checked "Merging PR $prUrl into main" {
        gh pr merge $prUrl --repo $Repo --merge --delete-branch=false
      }

      git fetch origin main | Out-Null
    }

    # If main in our local repo has any extra polish commits after PR #6 (e.g. publish script updates), push them via a final chore PR or direct push
    $localMainTip = (git rev-parse main).Trim()
    # Fetch latest origin/main
    git fetch origin main | Out-Null
  } finally {
    Pop-Location
  }
} finally {
  git worktree remove --force $tmpWt *> $null
}

# Sync local main with remote main (including any post-PR-6 commits if present)
$extraCommits = git log --oneline feat/issue-6-webui-panel..main --no-merges
if ($extraCommits) {
  Write-Host "==> Syncing post-PR-6 polish commits onto origin/main via chore PR" -ForegroundColor Cyan
  $syncWt = Join-Path $env:TEMP ("dsh-publish-sync-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
  try {
    git fetch origin main | Out-Null
    git worktree add --detach $syncWt origin/main | Out-Null
    Push-Location $syncWt
    try {
      git checkout -B chore/release-docs origin/main | Out-Null
      $hashes = git rev-list --reverse --no-merges feat/issue-6-webui-panel..main
      foreach ($h in $hashes) {
        git cherry-pick $h.Trim() | Out-Null
      }
      git push -u origin chore/release-docs --force | Out-Null
      $chorePr = (gh pr create --repo $Repo --base main --head chore/release-docs --title "chore: finalize PR templates and automated publish script" --body "Adds per-PR markdown templates and automated Issue/PR publisher script.`n`nPart of #$specNum").Trim()
      gh pr merge $chorePr --repo $Repo --merge | Out-Null
    } finally {
      Pop-Location
    }
  } finally {
    git worktree remove --force $syncWt *> $null
  }
}

git fetch origin main | Out-Null
Write-Host ""
Write-Host "ALL DONE! Public repository published with Spec Issue, 6 Sub-Issues, and 6 Merged PRs:" -ForegroundColor Green
Write-Host "  https://github.com/$Repo" -ForegroundColor White
Write-Host "  https://github.com/$Repo/issues" -ForegroundColor White
Write-Host "  https://github.com/$Repo/pulls" -ForegroundColor White
