# Agent Configs

Claude Code and Codex settings for any OS, set up for use through T3 Code. Terminal-only pieces, such as the status line and toasts, are kept in [`../legacy/tui`](../legacy/tui/).

## Setup on a new machine

Link these files from the clone, as symbolic links (Windows needs Developer Mode for them):

| Link | Target |
| --- | --- |
| `~/.claude/CLAUDE.md` | `claude/CLAUDE.md` |
| `~/.claude/settings.json` | `claude/settings.json` |
| `~/.claude/shell-guard.ts` | `shell-guard.ts` |
| `~/.claude/warn-once.ts` | `warn-once.ts` |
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

These stay uninstalled because each one adds tools to every session. Add one for the job, then remove it with `claude mcp remove <name> -s user`, and from T3's Settings > Tools if you copied it there.

- **chrome-android** ([chrome-devtools-mcp](https://github.com/ChromeDevTools/chrome-devtools-mcp)) lets an agent drive Chrome on an Android phone, for checking a site on a real device. It uses the phone's own Chrome profile, signed in wherever you are. Turn on USB debugging on the phone, plug it in, allow the debugging prompt, open Chrome there, then run:

  ```sh
  adb forward tcp:9222 localabstract:chrome_devtools_remote
  claude mcp add chrome-android -s user -- npx -y chrome-devtools-mcp@latest --wsEndpoint=ws://127.0.0.1:9222/devtools/browser/
  ```

- **google-workspace** ([google_workspace_mcp](https://github.com/taylorwilsdon/google_workspace_mcp)) edits Google Docs, Sheets and Drive as you. Use it when a claude.ai Google connector refuses a change, such as the Drive connector refusing to rename, move, trash or share a file it didn't make. It needs a Google Cloud project with the Drive, Docs and Sheets APIs turned on, and an OAuth client of type "Desktop app" saved as `~/.google_workspace_mcp/client_secret.json`:

  ```sh
  claude mcp add google-workspace -s user -e GOOGLE_CLIENT_SECRET_PATH=~/.google_workspace_mcp/client_secret.json -- uvx workspace-mcp --single-user --tools docs sheets drive
  ```

## Log pruning

`prune-agent-logs.ts` runs weekly (the Windows task is in the [Windows README](../windows/README.md#agent-log-pruning)) and deletes:

- Claude subagent transcripts and tool results older than 7 days. Main session transcripts stay.
- Codex sessions started by `codex exec` and older than 3 days, judged by the `originator` on each file's first line. Interactive, Desktop and T3 Code sessions stay.
- Codex releases and sandbox runners older than the newest two versions. The release `current` points to always stays, and a release a running program still uses is skipped whole.

It also runs `VACUUM` on `~/.codex/thread_history_1.sqlite` when at least 1% of it is free pages and no other process has it open. Apart from that VACUUM, it never touches anything changed in the last 24 hours, or `generated_images`. `--dry-run` prints the same summary without deleting.
