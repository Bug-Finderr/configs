# devsrv

`devsrv` runs dev servers from a watchdog that lives outside any agent session, so an agent's background time limit never kills them.

The watchdog restarts crashed servers (and gives up on repeated fast crashes), restarts the biggest `next dev` server when RAM runs low, stops servers left idle, and kills orphaned children. On the MSI laptop, on charger, it also limits the CPU to 3.6 GHz after 2 minutes at 90 °C or more, until it cools to 75 °C, and logs both to `daemon.log`. The `DEVSRV_*` settings at the top of `devsrv.ts` set the idle and memory limits and how long the CPU may run hot, and let a test watchdog use its own folder and port.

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
