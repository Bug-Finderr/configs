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
| `~/.playwright/cli.config.json` | `playwright/cli.config.json` |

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

## My Chrome

Agents use my own Chrome, with its logins, through `playwright-cli` and the [Playwright Extension](https://chromewebstore.google.com/detail/playwright-extension/mmlmfjhmonkocbjadbfplnigmagldckm). Claude in Chrome does the same jobs but stays off:

- **Accounts:** it works only while the extension and Claude Code are signed in to the [same claude.ai account](https://code.claude.com/docs/en/chrome). Playwright has no account, so every Claude account and Codex can use one Chrome profile at the same time.
- **Focus:** its site permission popup opens in front of my work. Playwright asks nothing once its token is set, and `background` in [`playwright/cli.config.json`](playwright/cli.config.json) keeps Chrome behind. A site that opens its own window can still come forward.

The file also doubles the 5 second limit on every action, because Chrome 159 draws hidden tabs so slowly that a screenshot takes 3 to 4. Chrome 162 should fix that.

Claude's steps for this are in my `playwright-cli` skill. Codex has one line in `codex/AGENTS.md` instead, and needs it: without it, it types and clicks in my open Chrome windows.

On a new machine:

1. Run `bun add -g @playwright/cli`, create `~/.playwright` for the link above, and copy my edited `~/.claude/skills/playwright-cli` from another PC. Playwright's own version lacks the steps for my Chrome.
2. Install the extension in each Chrome profile and save its token as a user variable: `PLAYWRIGHT_MCP_EXTENSION_TOKEN` for the default profile, and that name plus the profile folder for others, like `PLAYWRIGHT_MCP_EXTENSION_TOKEN_PROFILE_4`. Playwright reads only the first, so agents copy the other into it and attach with `--profile-dir-name="Profile 4"`.

## Computer Use

Claude drives the desktop through Codex's Computer Use, registered as a user MCP server named `codex-cua`. It stays out of T3 Code's shared MCP list so Codex doesn't load it twice, and it reads the Codex desktop app's current path on each start, so app updates carry over:

```powershell
claude mcp add-json -s user codex-cua '{"type":"stdio","command":"pwsh.exe","args":["-NoLogo","-NoProfile","-NonInteractive","-Command","$ErrorActionPreference=''Stop''; $m=(codex mcp get cua_repl --json | ConvertFrom-Json -AsHashtable).transport; foreach($item in $m.env.GetEnumerator()){[Environment]::SetEnvironmentVariable($item.Key,$item.Value)}; & $m.command $m.args; exit $LASTEXITCODE"]}'
```

- The `Elicitation` hook accepts only its "Allow Codex to use <app>?" prompt, so desktop work needs no approval cards. Sign-ins and forms still ask.
- The `Stop` hook releases the session, and its on-screen glow, when Claude finishes a reply. Claude never needs to reset it between steps.
- `cua-guard.ts` adds a hint on known Windows errors and very long output.

## Log pruning

`prune-agent-logs.ts` runs weekly (the Windows task is in the [Windows README](../windows/README.md#agent-log-pruning)). It deletes old Claude subagent logs, old `codex exec` sessions and old Codex versions, and compacts the Codex thread database. Main Claude sessions and interactive, Desktop and T3 Code sessions stay, and nothing changed in the last 24 hours is deleted. `--dry-run` previews.
