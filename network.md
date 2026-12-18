# Network

Two separate problems with two separate fixes: ads and trackers are blocked by DNS, and sites a Wi-Fi network blocks are reached through Cloudflare WARP.

## Which problem is it

- **The site's name resolves to `0.0.0.0`**: your own DNS is blocking it. That's AdGuard doing its job, usually a sponsored-result or email-tracking link. Open the site directly instead.
- **The name resolves normally but the connection is cut** (`curl -v https://site` ends in "connection reset" during the TLS handshake): the network reads the site name from each connection and blocks it. No DNS setting fixes this. Use WARP.
- **It loads on a phone hotspot but not on this Wi-Fi**: the Wi-Fi filters. Same answer.

## Ads and trackers: AdGuard DNS

Use AdGuard's default servers. Its "Family" servers also block adult sites and force Safe Search.

| | Address |
|---|---|
| IPv4 | `94.140.14.14`, `94.140.15.15` |
| IPv6 | `2a10:50c0::ad1:ff`, `2a10:50c0::ad2:ff` |
| DNS over HTTPS | `https://dns.adguard-dns.com/dns-query` |

Setting it once is not enough:

- Windows keeps DNS settings per Wi-Fi network, so joining a new network brings back that network's DNS. Changing networks needs a re-apply, so run it as a task triggered by network changes.
- Every adapter needs it, virtual ones too (Tailscale, WSL, WARP). The OS may ask an adapter you didn't set first.
- Turn on encrypted-only DNS over HTTPS per adapter, or the network can see and rewrite lookups.
- A browser's own "secure DNS" setting skips the system DNS. Set it to use the system's DNS.

Know the costs:

- **Sign-in Wi-Fi (hotels, airports)** often blocks encrypted DNS until you sign in, so nothing loads and the sign-in page never shows. Plain-DNS fallback didn't help in testing. Pause the re-apply task, switch the adapter to automatic DNS, sign in, then turn it back on.
- **A corporate VPN** that supplies its own DNS breaks if you overwrite that adapter: internal names stop resolving. Leave its adapter alone. Tailscale is fine, since it resolves its own names separately.
- **DNS can't block ads served from the same servers as the content**, such as YouTube ads and sponsored social posts. Keep uBlock Origin in the browser.

## Sites the network blocks: Cloudflare WARP

WARP encrypts all traffic to Cloudflare, so the network sees nothing to filter. Sites still see your own country. Use tunnel-only mode, which leaves DNS to AdGuard; WARP's other modes take over DNS and fight anything re-applying AdGuard.

```sh
warp-cli registration new
warp-cli mode tunnel_only
warp-cli connect
```

The app is the free "Cloudflare One Client" (also called "1.1.1.1"), on Windows, macOS and Linux. It reconnects by itself after its service restarts. `warp-cli disconnect` turns it off, and speeds go straight back to normal.

Measured on a 65 Mbps Wi-Fi that blocks sites by name:

| | Without WARP | With WARP |
|---|---|---|
| Blocked sites that open | 0 of 6 | 6 of 6 |
| Large downloads | 37 to 71 Mbps | 65 Mbps from every server |
| Upload | 37 Mbps | 22 Mbps |
| Delay to Google | 26 ms | 42 ms |
| First lookup of a new site | about 45 ms | 75 to 230 ms |

It used about 150 MB of memory and 1 to 4% CPU while downloading.

While WARP is on, Tailscale peers that connected directly go through Tailscale's relay instead, which is slower. Disconnect WARP when a peer needs full speed.

The alternative is a filter-bypass tool such as GoodbyeDPI or zapret. It splits each connection's first message so the filter can't read the site name. It cost no speed and opened all 6 sites. But a firewall update can defeat it, GoodbyeDPI's last release is from 2022, and Windows Defender quarantined zapret on download.
