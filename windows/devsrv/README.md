# devsrv

`devsrv` runs dev servers from a watchdog that lives outside any agent session, so an agent's background time limit never kills them.

The watchdog restarts crashed servers (and gives up on repeated fast crashes), restarts the biggest `next dev` server when RAM runs low, stops servers left idle, and kills orphaned children. It also moves busy processes to below normal priority, except Windows itself and the shells and desktop apps named in `calm.ts`, so small commands stay quick next to builds and renders. The `DEVSRV_*` settings at the top of `devsrv.ts` set the idle and memory limits, and let a test watchdog use its own folder and port.

State and logs live in `%LOCALAPPDATA%\devsrv`. Restarting the watchdog restarts the servers.

## Install

Install the command and start the watchdog at logon:

```powershell
Set-Location C:\Dev\configs\windows\devsrv; bun link
Register-ScheduledTask -TaskName devsrv `
    -Action (New-ScheduledTaskAction -Execute conhost.exe -Argument "--headless `"$env:USERPROFILE\.bun\bin\bun.exe`" C:\Dev\configs\windows\devsrv\devsrv.ts daemon") `
    -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME) `
    -Principal (New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive) `
    -Settings (New-ScheduledTaskSettingsSet -Hidden -ExecutionTimeLimit 0 -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries)
Start-ScheduledTask devsrv
```

`conhost.exe --headless` keeps the watchdog's console window from showing.
