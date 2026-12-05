# Terminal-Only Agent Configs

Kept for when the Claude Code or Codex terminal apps are back in use. T3 Code ignores all of it.

## Claude Code

- `claude/statusline.ps1`: status line with path, Git state, model, context use and effort.
- `claude/mods/agent-rows`: adds each subagent's label and model to the agent list, in the status line's colors. Test it with `claude plugin test claude/mods/agent-rows`.
- `claude/notify.ps1`: Windows toasts when a turn ends, dies on an API error, or a permission prompt waits. It only shows them when `CLAUDE_CODE_ENTRYPOINT` is `cli`.
- `claude/keybindings.json`: terminal key bindings, linked from `~/.claude/keybindings.json`.
- `claude/settings.json`: the settings these need plus the terminal-only preferences. Merge it into `agents/claude/settings.json` and change the `C:/Dev/configs` paths to the clone.

## Codex

`codex/tui.toml` holds the `[tui]` tables. Paste them into `~/.codex/config.toml`.
