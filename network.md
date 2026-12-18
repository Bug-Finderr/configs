# Network

Two separate problems with two separate fixes: ads and trackers are blocked by DNS, and sites a Wi-Fi network blocks are reached through Cloudflare WARP.

## Which problem is it

These are strong clues, not proof:

- **The site's name resolves to `0.0.0.0`** through the system resolver (`Resolve-DnsName` on Windows, `resolvectl query` on Linux, `dscacheutil -q host -a name` on macOS; `nslookup` bypasses encryption): your own DNS is blocking it. With AdGuard that's usually a sponsored-result or email-tracking link. Open the site directly instead.
- **The name resolves normally but the connection dies** (`curl -v https://site`, `curl.exe` on Windows, ends in "connection reset" or a timeout during the TLS handshake): the network is likely reading the site name from each connection and blocking it. No DNS setting fixes this. Use WARP.
- **It loads on a phone hotspot but not on this Wi-Fi**: the Wi-Fi probably filters. Same answer.

## Ads and trackers: AdGuard DNS

Use AdGuard's default servers. Its "Family" servers also block adult sites and force Safe Search.

| | Address |
|---|---|
| IPv4 | `94.140.14.14`, `94.140.15.15` |
| IPv6 | `2a10:50c0::ad1:ff`, `2a10:50c0::ad2:ff` |
| Encrypted | DNS over HTTPS `https://dns.adguard-dns.com/dns-query`, DNS over TLS `dns.adguard-dns.com` |

Everywhere:

- Set both IPv4 and IPv6. With only IPv4 set, the router's IPv6 DNS keeps answering and ads get through.
- Use the encrypted form, or the network can see and rewrite lookups.
- A browser's own "secure DNS" setting skips the system DNS. Set it to use the system's DNS.

Per OS:

- **Windows**: set the servers on every adapter except a corporate VPN's, virtual ones too (WSL, WARP, Tailscale), and turn on encrypted-only DNS over HTTPS for each. If Windows doesn't offer encryption for AdGuard, register its template first with `Add-DnsClientDohServerAddress`. Windows keeps DNS per Wi-Fi network, so a network you join later brings back its own DNS. A scheduled task triggered by network-change events that sets it all again keeps it applied. Tailscale's own names keep working, because Windows routes them to Tailscale by separate rules.
- **macOS**: install AdGuard's DNS configuration profile from its site. It's encrypted and applies on every network.
- **Linux**: in systemd-resolved, set `DNS=94.140.14.14#dns.adguard-dns.com` (and the other three) with `DNSOverTLS=yes`, and tell NetworkManager to ignore each network's own DNS (`ipv4.ignore-auto-dns yes` and `ipv6.ignore-auto-dns yes`). That setting is per connection, so repeat it for every Wi-Fi network you join, or its DNS answers alongside AdGuard. Leave Tailscale's DNS alone.

Know the costs:

- **Sign-in Wi-Fi (hotels, airports)** often blocks encrypted DNS until you sign in, so nothing loads and the sign-in page never shows. On Windows, plain-DNS fallback didn't help in testing. Hand DNS back to the network until you're signed in: on Windows switch that adapter to automatic DNS (pausing anything that re-applies it), on macOS turn the profile off, on Linux turn `DNSOverTLS` off.
- **A corporate VPN** that supplies its own DNS breaks if you overwrite it: internal names stop resolving. Leave its DNS alone.
- **DNS can't block ads served from the same servers as the content**, such as YouTube ads and sponsored social posts. Keep uBlock Origin in the browser (uBlock Origin Lite on Chrome).

## Sites the network blocks: Cloudflare WARP

WARP tunnels your traffic to Cloudflare, so the network sees nothing to filter. Sites still see your own country. Browser calls (WebRTC) can skip the tunnel. Use tunnel-only mode, which leaves DNS to AdGuard; WARP's default modes take over DNS and fight anything that sets AdGuard again.

```sh
warp-cli registration new
warp-cli mode tunnel_only
warp-cli connect
```

The app is the free "Cloudflare One Client" (also called "1.1.1.1"), on Windows, macOS and Linux. It reconnects by itself after its service restarts. `warp-cli disconnect` turns it off, and speeds go straight back to normal. If it never connects, the network blocks WARP too; try a filter-bypass tool below.

Measured on one Wi-Fi that blocks sites by name:

| | Without WARP | With WARP |
|---|---|---|
| Blocked sites that open | 0 of 6 | 6 of 6 |
| Large downloads | 37 to 71 Mbps | 65 Mbps from every server |
| Upload | 37 Mbps | 22 Mbps |
| Delay to Google | 26 ms | 42 ms |
| First lookup of a new site | about 45 ms | 75 to 230 ms |

It used about 150 MB of memory and 1 to 4% CPU while downloading.

WARP can push Tailscale peers that connected directly onto Tailscale's slower relay. If `tailscale status` shows "relay" for a peer that needs full speed, disconnect WARP.

The alternative is a filter-bypass tool: GoodbyeDPI on Windows, or zapret on Windows and Linux (partly macOS). It splits each connection's first message so the filter can't read the site name. GoodbyeDPI cost no speed and opened all 6 sites. But a firewall update can defeat it, GoodbyeDPI's last stable release is from 2022 (test builds since), and Windows Defender quarantined zapret on download.
