# Claude Code

## Settings

`settings.json` and `keybindings.json` are the tracked sources for the same
files in `~/.claude`, which are symbolic links to them.

Its `deniedMcpServers` list hides claude.ai connectors from Claude Code in every
project, by their `claude.ai <Name>` server name. On a Team plan, connectors the
organisation adds can't be removed per member, so this is where unused ones go.

## Status line

`statusline.ps1` renders the current path, Git state, model, context use and
effort. `settings.json` invokes the tracked script directly.

Subagent rows come from the `mods/agent-rows` mod,
which `settings.json` loads through `CLAUDE_CODE_PLUGIN_DIRS`. Run its test with
`claude plugin test mods/agent-rows`.

## Shell guard

`shell-guard.ts` blocks slow or error-prone shell habits before they run and names
the tool to use instead. Claude Code runs it from `settings.json`, Codex from
the `[[hooks.PreToolUse]]` block in `../codex/config.toml`, with `--powershell`.
Codex skips that block whenever it changes until it is trusted again, in the app
under Settings > Hooks or with `/hooks` in the CLI; either writes the
`[hooks.state]` entry below it, which the app and the CLI share.

## Skills

My own skills live in
`~/.claude/skills` and are published at [Bug-Finderr/skills](https://github.com/Bug-Finderr/skills),
which also has install steps for other machines and agents.

## Toast notifications

`notify.ps1` shows a Windows toast for the interactive CLI's main thread only:

- `Stop`: the turn finished.
- `StopFailure`: the turn died on an API error, such as a rate limit.
- `Notification` with `permission_prompt`: a permission prompt has waited a few
  seconds unanswered.

It exits without a toast unless `CLAUDE_CODE_ENTRYPOINT` is `cli`, which the
interactive CLI sets for its hooks. Other hosts, such as
T3 Code or `claude -p`, set another value and handle their own notifications. `PermissionRequest` and `idle_prompt` are not
hooked: each repeats a toast the two above already give.

Manual test (Windows PowerShell 5.1):

```powershell
$env:CLAUDE_CODE_ENTRYPOINT = 'cli'
'{"hook_event_name":"Stop","cwd":"D:/Files/Dev"}' | powershell.exe -NoProfile `
    -NonInteractive -ExecutionPolicy Bypass -File C:\Dev\configs\windows\claude\notify.ps1
```

## Log pruning

`prune-agent-logs.ts` runs weekly (setup in the [Windows README](../README.md#agent-log-pruning)) and deletes:

- Claude subagent transcripts and tool results older than 7 days. Main session transcripts stay.
- Codex sessions started by `codex exec` and older than 3 days, judged by the `originator` on each file's first line. Interactive, Desktop and T3 Code sessions stay.
- Codex releases and sandbox runners older than the newest two versions. The release `current` points to always stays, and a release a running program still uses is skipped whole.

It also runs `VACUUM` on `~/.codex/thread_history_1.sqlite` when at least 1% of it is free pages and no other process has it open. Apart from that VACUUM, it never touches anything changed in the last 24 hours, or `generated_images`. `--dry-run` prints the same summary without deleting.
