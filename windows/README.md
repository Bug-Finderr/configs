# Windows Configs

Clone this repo to `C:\Dev\configs`, or put a junction there pointing at the clone, because `claude/settings.json` uses that path on every machine. A machine that only uses these configs keeps them current with an hourly 'Pull configs' task, which runs `git pull --ff-only` in this repo and in the skills repo at logon and every hour.

- [`catfetch/`](./catfetch/) - cat image and system details for Windows Terminal.
- [`claude/`](./claude/) - Claude Code settings, status line, and toast notifications.
- [`codex/`](./codex/) - Codex settings, global `AGENTS.md`, browser settings, and saved command approvals; the same files in `~/.codex` are symbolic links to these.
- [`devsrv/`](./devsrv/) - keeps local dev servers alive and the machine out of memory trouble.
- [`gh-route/`](./gh-route/) - `gh.exe` shim that picks the GitHub account by folder.
- [`powershell/`](./powershell/) - shared profile and scheduled maintenance.
- [`t3/`](./t3/) - T3 Code setup on another machine: settings to copy, autostart, environment variables.
- [`windhawk/`](./windhawk/) - exports for the taskbar, Start menu, notification center, and window corners.
- [`yasb/`](./yasb/) - YASB bar, styles, theme helpers, and audio controls.

## YASB

Point YASB at the tracked directory:

```powershell
[Environment]::SetEnvironmentVariable(
    'YASB_CONFIG_HOME',
    'D:\Files\Dev\configs\windows\yasb',
    'User'
)
```

![Current YASB bar](./yasb/preview.png)

## Agent log pruning

[`claude/prune-agent-logs.ts`](./claude/prune-agent-logs.ts) frees disk from Claude Code and Codex logs once a week. Register the task from PowerShell:

```powershell
Register-ScheduledTask -TaskName 'Prune agent logs' `
    -Trigger (New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At 3am) `
    -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable) `
    -Action (New-ScheduledTaskAction -Execute 'conhost.exe' `
        -Argument '--headless cmd /c %USERPROFILE%\.bun\bin\bun.exe C:\Dev\configs\windows\claude\prune-agent-logs.ts >> %USERPROFILE%\.claude\prune-agent-logs.log 2>&1')
```
