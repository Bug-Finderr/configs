# Agent Configs

Claude Code and Codex settings for any OS, set up for use through T3 Code. Terminal-only pieces, such as the status line and toasts, are kept in [`../legacy/tui`](../legacy/tui/).

## Setup on a new machine

Link these files from the clone, as symbolic links (Windows needs Developer Mode for them):

| Link | Target |
| --- | --- |
| `~/.claude/CLAUDE.md` | `claude/CLAUDE.md` |
| `~/.claude/settings.json` | `claude/settings.json` |
| `~/.claude/shell-guard.ts` | `shell-guard.ts` |
| `~/.claude/cua-guard.ts` | `cua-guard.ts` |
| `~/.codex/AGENTS.md` | `codex/AGENTS.md` |
| `~/.codex/browser/config.toml` | `codex/browser/config.toml` |

Then run `bun codex/setup-hooks.ts` once Codex is installed.

`~/.codex/config.toml` stays a plain file on each machine, because the Codex app rewrites it with that machine's install paths. Set these by hand, or in the app:

```toml
model_reasoning_effort = "high"
plan_mode_reasoning_effort = "ultra"
approval_policy = "never"
sandbox_mode = "danger-full-access"
personality = "pragmatic"

[features]
memories = true
goals = true
```

## Shell guard

`shell-guard.ts` blocks slow or error-prone shell habits and names the tool to use instead. Claude runs it from `settings.json`. Codex needs full paths, so rerun `bun codex/setup-hooks.ts` after moving the clone or bun (Codex skips a changed hook until it is trusted again). Add other Codex `PreToolUse` hooks inside the one inline array it saves.

## Claude settings

`deniedMcpServers` hides claude.ai connectors from Claude Code in every project, by their `claude.ai <Name>` server name. On a Team plan, connectors the organisation adds can't be removed per member, so this is where unused ones go.

My own skills are published at [Bug-Finderr/skills](https://github.com/Bug-Finderr/skills), which has install steps for other machines and agents.

## MCP servers to add when needed

Each adds tools to every session, so add one for the job and remove it after.

- [chrome-devtools-mcp](https://github.com/ChromeDevTools/chrome-devtools-mcp), pointed at an Android phone over adb: test a site in the phone's real Chrome.
- [google_workspace_mcp](https://github.com/taylorwilsdon/google_workspace_mcp): edit Google Docs, Sheets and Drive as you, when a claude.ai Google connector refuses a change.

## Computer Use

Claude drives the desktop through Codex's Computer Use, registered as a user MCP server named `codex-cua`. It stays out of T3 Code's shared MCP list so Codex doesn't load it twice, and it reads the Codex desktop app's current path on each start, so app updates carry over:

```powershell
claude mcp add-json -s user codex-cua '{"type":"stdio","command":"pwsh.exe","args":["-NoLogo","-NoProfile","-NonInteractive","-Command","$ErrorActionPreference=''Stop''; $m=(codex mcp get cua_repl --json | ConvertFrom-Json -AsHashtable).transport; foreach($item in $m.env.GetEnumerator()){[Environment]::SetEnvironmentVariable($item.Key,$item.Value)}; & $m.command $m.args; exit $LASTEXITCODE"]}'
```

- The `Elicitation` hook accepts only its "Allow Codex to use <app>?" prompt, so desktop work needs no approval cards. Sign-ins and forms still ask.
- `cua-guard.ts` stops Claude from finishing until it resets a session it opened, which turns off the on-screen glow. It also adds a hint on known Windows errors and very long output.

## Log pruning

`prune-agent-logs.ts` runs weekly (the Windows task is in the [Windows README](../windows/README.md#agent-log-pruning)). It deletes old Claude subagent logs, old `codex exec` sessions and old Codex versions, and compacts the Codex thread database. Main Claude sessions and interactive, Desktop and T3 Code sessions stay, and nothing changed in the last 24 hours is deleted. `--dry-run` previews.
