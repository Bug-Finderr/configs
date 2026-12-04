# gh-route

A `gh.exe` shim. Inside `D:\Files\Dev\work-folder` it runs the real GitHub CLI as `work-account`; anywhere else as `personal-account`. It passes the account's stored token in `GH_TOKEN` per run, so the globally active account never changes and both trees work at the same time. It works in every shell and in programs that start `gh` themselves, with or without a profile.

`gh auth ...` and runs with `GH_TOKEN` or `GITHUB_TOKEN` already set go straight to the real CLI. Both accounts must be logged in (`gh auth status`).

## Install

From an elevated PowerShell:

```powershell
cargo build --release
New-Item -ItemType Directory -Force 'C:\Program Files\gh-route' | Out-Null
Copy-Item -Force target\release\gh.exe 'C:\Program Files\gh-route\gh.exe'
```

Then add `C:\Program Files\gh-route` to the Machine PATH directly before `C:\Program Files\GitHub CLI\`. The User PATH comes after the Machine PATH, so an entry there loses to the real `gh`. Edit the raw value (`GetValue('Path', $null, 'DoNotExpandEnvironmentNames')`, written back as `ExpandString`); `setx` truncates long paths. Restart terminals and editors afterwards.

## Check

```powershell
(Get-Command gh).Source                                  # C:\Program Files\gh-route\gh.exe
Set-Location D:\Files\Dev\work-folder; gh api user --jq .login   # work-account
Set-Location D:\Files\Dev; gh api user --jq .login            # personal-account
```

Rebuild and recopy after changing the work root or account names in `src/main.rs`.

## T3 Code

T3 Code skips the shim: it reads one token per host with `gh auth token --hostname github.com` from its own folder, so every repo uses its gh login, `personal-account`. A GitHub App adds the work side. T3 uses the app's sign-in on repos where the app is installed and falls back to the gh login everywhere else.

- `work-account` owns a public GitHub App with Device Flow on, no webhook, and read/write access to contents, pull requests, issues and actions, plus read access to checks and statuses. It is installed only on the work org, which needs an org owner to approve. Read its client ID with `gh api apps/<app-slug> --jq .client_id`.
- The User variable `T3CODE_FEATURE_FLAGS=github_app_client_id=<client id>` turns on T3's app sign-in. T3 reads it only at start, so quit and reopen the app.
- In T3, Settings → Source control & issues → GitHub: leave the gh login as `personal-account`, then sign in under "T3 Code for GitHub" and approve the code as `work-account`.
- Keep the app off personal accounts: T3 sends repos the app covers to the app alone, and `work-account` can't see personal repos.
- The flag is internal to T3 and may change in an update. Drop it once T3 can pick a GitHub account per owner or repo.
