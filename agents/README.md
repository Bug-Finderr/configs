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
| `~/.codex/rules/default.rules` | `codex/rules/default.rules` |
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

`shell-guard.ts` blocks slow or error-prone shell habits before they run and names the tool to use instead.

- Claude Code runs it from `settings.json` through `~/.claude/shell-guard.ts`. Claude runs that hook in Git Bash on Windows and in the normal shell elsewhere, and both fill in `$HOME`.
- Codex runs hooks without the user's environment, so its hook needs full paths. `codex/setup-hooks.ts` writes it into `~/.codex/config.toml` with this machine's paths, then trusts it, leaving other hooks and their trust alone. It saves `hooks.PreToolUse` as one inline array, so add other hooks inside that array. Codex skips a hook whose command changed until it is trusted again, so rerun the script after moving the clone or bun.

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
'{"type":"stdio","command":"pwsh.exe","args":["-NoLogo","-NoProfile","-NonInteractive","-Command","$ErrorActionPreference=''Stop''; $m=(codex mcp get cua_repl --json | ConvertFrom-Json -AsHashtable).transport; foreach($item in $m.env.GetEnumerator()){[Environment]::SetEnvironmentVariable($item.Key,$item.Value)}; & $m.command $m.args; exit $LASTEXITCODE"]}' | claude mcp add-json -s user codex-cua -
```

- The `Elicitation` hook accepts only its "Allow Codex to use <app>?" prompt, so desktop work needs no approval cards. Sign-ins and forms still ask.
- `cua-guard.ts` stops Claude from finishing until it resets a session it opened, which turns off the on-screen glow. It also adds a hint on known Windows errors and very long output.

## Log pruning

`prune-agent-logs.ts` runs weekly (the Windows task is in the [Windows README](../windows/README.md#agent-log-pruning)) and deletes:

- Claude subagent transcripts and tool results older than 7 days. Main session transcripts stay.
- Codex sessions started by `codex exec` and older than 3 days, judged by the `originator` on each file's first line. Interactive, Desktop and T3 Code sessions stay.
- Codex releases and sandbox runners older than the newest two versions. The release `current` points to always stays, and a release a running program still uses is skipped whole.

It also runs `VACUUM` on `~/.codex/thread_history_1.sqlite` when at least 1% of it is free pages and no other process has it open. Apart from that VACUUM, it never touches anything changed in the last 24 hours, or `generated_images`. `--dry-run` prints the same summary without deleting.
