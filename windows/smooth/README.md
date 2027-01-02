# Smooth

[Smooth](https://github.com/fursonek/smooth) is the bar, Start, Alt+Tab and quick settings. [`smooth.patch`](smooth.patch) changes it:

- The middle pill is as tall as the others.
- Islands stay still when the pointer is on them.
- The wheel over the left islands, except the desktops, changes the brightness. Its slider no longer jumps back while the wheel turns.
- Lyrics in Hindi and Punjabi script are shown in Latin letters.
- The apps island can be taken off the bar.
- It can start before Explorer, in the colours of the last wallpaper.
- Win+Shift+N switches night light.

[`build.ps1`](build.ps1) builds it with Git, Rust and PowerShell 7. Smooth's update button runs the same script for the new version and keeps the old one if the patch no longer fits.

## Install

```powershell
& (C:\Dev\configs\windows\smooth\build.ps1) --install
```

Quit Smooth, make `%LOCALAPPDATA%\Smooth` a junction to this folder, and start it at logon from an administrator PowerShell:

```powershell
Register-ScheduledTask -TaskName Smooth `
    -Action (New-ScheduledTaskAction -Execute "$env:LOCALAPPDATA\Programs\Smooth\smooth.exe") `
    -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME) `
    -Principal (New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive) `
    -Settings (New-ScheduledTaskSettingsSet -Priority 4 -ExecutionTimeLimit 0 -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries)
```

Keep "Start with Windows" off in Smooth, or its settings open at every logon.
