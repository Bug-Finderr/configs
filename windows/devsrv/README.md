# devsrv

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

State and logs live in `%LOCALAPPDATA%\devsrv`. Restarting the watchdog restarts the servers.

## Install

Install the command and start the watchdog at logon:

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
