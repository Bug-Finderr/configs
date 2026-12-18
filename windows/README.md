# Windows Configs

Claude Code, Codex and T3 Code settings are in [`../agents`](../agents/). Commands here assume the clone is at `C:\Dev\configs`; change the path if it's elsewhere. A machine that only uses these configs keeps them current with an hourly 'Pull configs' task, which runs `git pull --ff-only` in this repo and in the skills repo at logon and every hour.

- [`catfetch/`](./catfetch/) - cat image and system details for Windows Terminal.
- [`devsrv/`](./devsrv/) - keeps local dev servers alive and the machine out of memory trouble.
- [`gh-route/`](./gh-route/) - `gh.exe` shim that picks the GitHub account by folder.
- [`network/`](./network/) - AdGuard DNS on every adapter, and WARP for Wi-Fi that blocks sites.
- [`powershell/`](./powershell/) - shared profile and scheduled maintenance.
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

[`prune-agent-logs.ts`](../agents/prune-agent-logs.ts) frees disk from Claude Code and Codex logs once a week. Register the task from PowerShell:

```powershell
Register-ScheduledTask -TaskName 'Prune agent logs' `
    -Trigger (New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At 3am) `
    -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable) `
    -Action (New-ScheduledTaskAction -Execute 'conhost.exe' `
        -Argument '--headless cmd /c %USERPROFILE%\.bun\bin\bun.exe C:\Dev\configs\agents\prune-agent-logs.ts >> %USERPROFILE%\.claude\prune-agent-logs.log 2>&1')
```
