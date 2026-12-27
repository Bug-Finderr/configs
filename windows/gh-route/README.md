# gh-route

A `gh.exe` shim. Inside `D:\Files\Dev\work-folder` it runs the real GitHub CLI as `work-account`; anywhere else as `personal-account`. It passes the account's stored token in `GH_TOKEN` per run, so the globally active account never changes and both trees work at the same time.

`gh auth ...` and runs with `GH_TOKEN` or `GITHUB_TOKEN` already set go straight to the real CLI. Both accounts must be logged in (`gh auth status`).

## Install

From an elevated PowerShell:

```powershell
cargo build --release
New-Item -ItemType Directory -Force 'C:\Program Files\gh-route' | Out-Null
Copy-Item -Force target\release\gh.exe 'C:\Program Files\gh-route\gh.exe'
```

Then add `C:\Program Files\gh-route` to the Machine PATH directly before `C:\Program Files\GitHub CLI\`. The User PATH comes after the Machine PATH, so an entry there loses to the real `gh`. Edit the raw value (`GetValue('Path', $null, 'DoNotExpandEnvironmentNames')`, written back as `ExpandString`); `setx` truncates long paths. Restart terminals and editors afterwards.

Rebuild and recopy after changing the work root or account names in `src/main.rs`.

## T3 Code

T3 Code (0.1.18 or later) skips the shim: it reads each account's token with `gh auth token` and calls GitHub itself, so it needs its own rule. In Settings → Source control & issues → GitHub, keep `personal-account` as the default account and add an override that gives the work org `work-account`.

**Add override** lists only owners of projects whose folder is a repo. If the work org is missing, add it to `~/.t3/userdata/settings.json`; T3 picks it up without a restart:

```json
"sourceControlHosts": { "github": { "hosts": { "github.com": {
  "enabled": true, "account": "personal-account", "owners": { "work-org": "work-account" }
} } } }
```

T3 also gives agents working in a repo that account's `GH_TOKEN`, so their `gh` goes past the shim. T3's own terminal doesn't get it and still relies on the shim.
