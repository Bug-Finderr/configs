# Puts AdGuard DNS (ads + trackers, no adult filter) with DNS over HTTPS on every adapter, virtual ones
# (Tailscale, WSL, WARP) included, because Windows restores each Wi-Fi network's own DNS on join and
# asks the lowest-metric adapter first. Only touches adapters whose DNS is wrong, and logs what it replaced.
$v4 = '94.140.14.14', '94.140.15.15'
$v6 = '2a10:50c0::ad1:ff', '2a10:50c0::ad2:ff'
$template = 'https://dns.adguard-dns.com/dns-query'
$log = Join-Path $PSScriptRoot 'apply.log'

foreach ($ip in $v4 + $v6) {
    $doh = Get-DnsClientDohServerAddress -ServerAddress $ip -ErrorAction SilentlyContinue
    if (-not $doh) {
        Add-DnsClientDohServerAddress -ServerAddress $ip -DohTemplate $template -AllowFallbackToUdp $false -AutoUpgrade $true | Out-Null
    } elseif ($doh.DohTemplate -ne $template -or -not $doh.AutoUpgrade -or $doh.AllowFallbackToUdp) {
        Set-DnsClientDohServerAddress -ServerAddress $ip -DohTemplate $template -AllowFallbackToUdp $false -AutoUpgrade $true | Out-Null
    }
}

$changed = @()
foreach ($a in Get-NetAdapter | Where-Object { $_.Status -eq 'Up' -or -not $_.Virtual }) {
    $base = "HKLM:\SYSTEM\CurrentControlSet\Services\Dnscache\InterfaceSpecificParameters\$($a.InterfaceGuid)\DohInterfaceSettings"
    $was = (Get-DnsClientServerAddress -InterfaceIndex $a.ifIndex).ServerAddresses | Select-Object -Unique
    $encrypted = @($v4 | ForEach-Object { "$base\Doh\$_" }) + @($v6 | ForEach-Object { "$base\Doh6\$_" }) |
        Where-Object { (Get-ItemProperty $_ -ErrorAction SilentlyContinue).DohFlags -eq 1 }
    if (($was -join ',') -eq (($v4 + $v6) -join ',') -and $encrypted.Count -eq 4) { continue }
    try {
        Set-DnsClientServerAddress -InterfaceIndex $a.ifIndex -ServerAddresses ($v4 + $v6) -ErrorAction Stop
        # Same per-adapter flag the Settings app writes for "Encrypted only (DNS over HTTPS)".
        foreach ($pair in @(@('Doh', $v4), @('Doh6', $v6))) {
            foreach ($ip in $pair[1]) {
                $k = "$base\$($pair[0])\$ip"
                New-Item -Path $k -Force -ErrorAction Stop | Out-Null
                New-ItemProperty -Path $k -Name DohFlags -PropertyType QWord -Value 1 -Force -ErrorAction Stop | Out-Null
            }
        }
        $changed += "fixed $($a.Name) (was: $(if ($was) { $was -join ' ' } else { 'automatic' }))"
    } catch {
        $changed += "FAILED $($a.Name): $($_.Exception.Message)"
    }
}
if ($changed) {
    Clear-DnsClientCache
    "$(Get-Date -Format s) $($changed -join '; ')" | Add-Content $log
}
