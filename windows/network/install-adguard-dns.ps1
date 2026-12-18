# Run as admin. Copies the script out of the repo, since the task runs as SYSTEM, and registers the task.
$ErrorActionPreference = 'Stop'
# SYSTEM runs code from here, so it must sit where only admins can write; ProgramData lets any user add files.
$dir = 'C:\Program Files\AdGuardDns'
New-Item -ItemType Directory -Force $dir | Out-Null
Copy-Item (Join-Path $PSScriptRoot 'apply-adguard-dns.ps1') "$dir\apply.ps1" -Force

$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$dir\apply.ps1`""
$net = New-CimInstance -CimClass (Get-CimClass -Namespace ROOT\Microsoft\Windows\TaskScheduler -ClassName MSFT_TaskEventTrigger) -ClientOnly
$net.Enabled = $true
$net.Delay = 'PT5S'
$net.Subscription = '<QueryList><Query Id="0" Path="Microsoft-Windows-NetworkProfile/Operational"><Select Path="Microsoft-Windows-NetworkProfile/Operational">*[System[(EventID=10000 or EventID=4004)]]</Select></Query></QueryList>'
$triggers = @(
    New-ScheduledTaskTrigger -AtStartup
    New-ScheduledTaskTrigger -AtLogOn
    $net
    New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5)
)
Register-ScheduledTask -TaskName 'AdGuard DNS' -Action $action -Trigger $triggers -Force `
    -Principal (New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest) `
    -Settings (New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 2)) | Out-Null
Start-ScheduledTask -TaskName 'AdGuard DNS'
