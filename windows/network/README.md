# Network

AdGuard DNS blocks ads and trackers for the whole machine, and Cloudflare WARP gets past Wi-Fi networks that block sites by name.

## AdGuard DNS

[`apply-adguard-dns.ps1`](./apply-adguard-dns.ps1) puts AdGuard's ads-and-trackers servers, with DNS over HTTPS, on every network adapter. Setting DNS once is not enough: Windows brings back each Wi-Fi network's own DNS when you join it, and Tailscale, WSL and WARP add adapters that Windows may ask first.

Don't install it on a PC whose VPN supplies its own DNS, such as a corporate VPN: the task overwrites that DNS and internal names stop resolving. Tailscale is fine, since it resolves its names through its own rules.

From an admin PowerShell, register the 'AdGuard DNS' task, which runs the script as SYSTEM at boot, at logon, when a network connects or changes state, and every 5 minutes:

```powershell
C:\Dev\configs\windows\network\install-adguard-dns.ps1
```

Run it again after editing the script, since the task runs a copy in `C:\Program Files\AdGuardDns`, where only admins can write. The task logs each adapter it had to fix, with the DNS that adapter had, to `apply.log` in that folder. To remove it, delete the task and that folder, then put every adapter back on automatic DNS from an admin PowerShell:

```powershell
Get-NetAdapter | ForEach-Object { Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ResetServerAddresses }
```

## Cloudflare WARP

WARP encrypts all traffic to Cloudflare, so a network that reads site names to block them sees nothing. In tunnel-only mode it leaves DNS to AdGuard; its other modes take over DNS and fight the task above.

```powershell
winget install --id Cloudflare.Warp
warp-cli registration new
warp-cli mode tunnel_only
warp-cli connect
```

WARP reconnects by itself after a restart. `warp-cli disconnect` turns it off.

- Large downloads hold the Wi-Fi's full speed, and servers abroad often get faster. Delay rises by about 15 ms and upload drops by about 40%.
- It uses about 150 MB of memory, and about 2% CPU while downloading.
- Tailscale peers that connected directly go through a Tailscale relay instead, which is slower; disconnect WARP when a peer needs full speed.
