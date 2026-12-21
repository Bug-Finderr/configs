# PowerShell

`Optimize-PSReadlineHistory/` (a Git submodule) removes duplicate and short entries from PSReadLine history. Run it by hand from this folder, after `git submodule update --init` on a fresh clone or after pulling:

```powershell
.\Optimize-PSReadlineHistory\Optimize-PSReadlineHistory.ps1
```

## Profile activation

Put this launcher in both profile files:

- `~/Documents/PowerShell/Microsoft.PowerShell_profile.ps1`
- `~/Documents/WindowsPowerShell/Microsoft.PowerShell_profile.ps1`

```powershell
$ConfigProfile = 'C:\Dev\configs\windows\powershell\Microsoft.PowerShell_profile.ps1'

if (Test-Path -LiteralPath $ConfigProfile) {
    . $ConfigProfile
}
```
