# Windows Configs

- [`catfetch/`](./catfetch/) - cat image and system details for Windows Terminal.
- [`claude/`](./claude/) - Claude Code settings, status line, and toast notifications.
- [`codex/`](./codex/) - Codex settings, global `AGENTS.md`, browser settings, and saved command approvals; the same files in `~/.codex` are symbolic links to these.
- [`devsrv/`](./devsrv/) - keeps local dev servers alive and the machine out of memory trouble.
- [`gh-route/`](./gh-route/) - `gh.exe` shim that picks the GitHub account by folder.
- [`powershell/`](./powershell/) - shared profile and scheduled maintenance.
- [`windhawk/`](./windhawk/) - exports for the taskbar, Start menu, notification center, and window corners.
- [`yasb/`](./yasb/) - YASB bar, styles, theme helpers, and audio controls.

## devsrv

Keeps local dev servers running outside any agent session: a watchdog started at logon restarts servers that crash, restarts the biggest Next dev server when memory runs low and stops servers idle for 2 hours. Commands, watchdog rules and setup are in [`devsrv/README.md`](./devsrv/README.md).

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
        -Argument '--headless cmd /c %USERPROFILE%\.bun\bin\bun.exe D:\Files\Dev\configs\windows\claude\prune-agent-logs.ts >> %USERPROFILE%\.claude\prune-agent-logs.log 2>&1')
```

Each run appends its summary to `~/.claude/prune-agent-logs.log`. Run the script with `--dry-run` to see what it would delete.
