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

`devsrv` runs dev servers from a watchdog that lives outside any agent session, so an agent's background time limit never kills them.

```sh
devsrv up web --port 3000 --cwd D:/Files/Dev/app -- bun run dev   # start, or say it is already running
devsrv ls                                                          # port, pid, memory, uptime, last activity
devsrv down web
```

Every 30 seconds the watchdog:

- restarts a server that died, waiting longer after each quick crash, and gives up after 5 crashes within a minute of starting (`ls` says so);
- restarts the biggest `next dev` server over 2.5 GB when free memory drops under 1.5 GB, and otherwise shows one toast naming the 3 biggest processes it does not own, which it leaves alone;
- stops a server whose port has had no connection for 2 hours (`devsrv up` brings it back);
- kills processes a server left behind when its parent died, by process id.

State and logs live in `%LOCALAPPDATA%\devsrv`. Restarting the watchdog restarts the servers. Install the command and start the watchdog at logon:

```powershell
Set-Location D:\Files\Dev\configs\windows\devsrv; bun link
Register-ScheduledTask -TaskName devsrv `
    -Action (New-ScheduledTaskAction -Execute conhost.exe -Argument "--headless `"$env:USERPROFILE\.bun\bin\bun.exe`" D:\Files\Dev\configs\windows\devsrv\devsrv.ts daemon") `
    -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME) `
    -Principal (New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive) `
    -Settings (New-ScheduledTaskSettingsSet -Hidden -ExecutionTimeLimit 0 -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries)
Start-ScheduledTask devsrv
```

`conhost.exe --headless` keeps the watchdog's console window from showing. Test runs can point a separate watchdog elsewhere with `DEVSRV_HOME`, `DEVSRV_API_PORT`, `DEVSRV_TICK_S`, `DEVSRV_IDLE_MIN`, `DEVSRV_LOW_FREE_MB` and `DEVSRV_NEXT_MAX_MB`.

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
