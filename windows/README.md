# Windows Configs

Claude Code, Codex and T3 Code settings are in [`../agents`](../agents/). Commands here assume the clone is at `C:\Dev\configs`; change the path if it's elsewhere. A machine that only uses these configs keeps them current with an hourly 'Pull configs' task, which runs `git pull --ff-only` in this repo and in the skills repo at logon and every hour.

## Git Bash

Git for Windows no longer ships `unzip` and `bc`, and some Windows programs print Windows line endings or the old text encoding. [`bashrc`](bashrc) fixes both for Git Bash and for Claude's Bash tool. Save the Unicode build of [busybox-w32](https://frippery.org/busybox/) (`busybox64u.exe`) as `~/.local/bin/busybox.exe`, then link `~/.bashrc` to the file. The plain build, which winget installs, breaks file names with accents when it unzips.

`MSYS2_ARG_CONV_EXCL` in [`settings.json`](../agents/claude/settings.json) stops Git Bash from turning an argument like `/staging` into `C:/Program Files/Git/staging`. It lists the starts of paths to leave alone. Paths starting with a small b, c, d, h, t or u, `/C` or `/D` still change, and so do some starting with e, because Git Bash's own folders and the drives need it. Write a drive from F: on as `F:/...`, not `/f/...`.

## Agent log pruning

[`prune-agent-logs.ts`](../agents/prune-agent-logs.ts) frees disk from Claude Code and Codex logs once a week. Register the task from PowerShell:

```powershell
Register-ScheduledTask -TaskName 'Prune agent logs' `
    -Trigger (New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At 3am) `
    -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable) `
    -Action (New-ScheduledTaskAction -Execute 'conhost.exe' `
        -Argument '--headless cmd /c %USERPROFILE%\.bun\bin\bun.exe C:\Dev\configs\agents\prune-agent-logs.ts >> %USERPROFILE%\.claude\prune-agent-logs.log 2>&1')
```
