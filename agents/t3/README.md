# T3 Code

`~/.t3/userdata/settings.json` isn't linked from this repo: T3 rewrites it, and it holds secrets (the opencode server password, GitHub sign-ins).

## Copy settings to another machine

Close T3 on the target first, or it may write over the file. Take everything except these:

- `providerInstances.opencode.config.serverPassword` and `sourceControlHosts` (secrets);
- `backgroundActivity`, `backgroundActivityProfile`, `automaticGitFetchInterval` and `providerHealthRefreshInterval` (load settings that suit only the machine they came from).

## Start at sign-in

The desktop app has no start-at-login option, so add a Run value:

```powershell
Set-ItemProperty HKCU:\Software\Microsoft\Windows\CurrentVersion\Run 'T3 Code' "`"$env:LOCALAPPDATA\Programs\t3code\T3 Code (Beta).exe`""
```

Closing the app's last window stops its server, and with it the link to other machines.

## Environment variables

Agents only see a variable such as `OPENROUTER_API_KEY` if T3 started after the variable was set. opencode also runs its own background server, which keeps the environment it started with. After setting a variable, restart T3 from Explorer and run `opencode service restart` from a new shell.

## MCP servers

Settings > Tools lists the servers in each agent's own config under "Found in your agents", and Add copies one to every agent T3 runs. Servers worth adding only for a job are in the [agents README](../README.md#mcp-servers-to-add-when-needed).

## Linked machines

Linked machines connect through T3 Connect and don't need Tailscale or SSH. The machine being reached has to be signed in with T3 running.
