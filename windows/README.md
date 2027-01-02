# Windows Configs

Claude Code, Codex and T3 Code settings are in [`../agents`](../agents/). Commands here assume the clone is at `C:\Dev\configs`; change the path if it's elsewhere. A machine that only uses these configs keeps them current with an hourly 'Pull configs' task, which runs `git pull --ff-only` in this repo and in the skills repo at logon and every hour.

## Command line, for every agent and shell

- **`python3`, `unzip`, `bc`, `strings`, `rev` and `identify`** are links in `~/.local/bin`, which must come before `WindowsApps` on PATH, or Microsoft's fake `python3` wins. The middle four are hard links to the Unicode build of [busybox-w32](https://frippery.org/busybox/) (`busybox64u.exe`, as `busybox.exe` in the same folder); the plain build, which winget installs, breaks accented file names when it unzips. `python3.exe` and `identify.exe` are symbolic links to `python.exe` and `magick.exe`; skip `identify.exe` if ImageMagick came with its own.
- **[`bashrc`](bashrc)** fixes `jq`, `python -I` and paths like `/staging` in Git Bash. Link it as `~/.bashrc` and set the user variable `BASH_ENV` to its full path, so scripts load it too.
- **`PYTHONUTF8=1`** as a user variable stops Python from crashing on characters such as ✓.

## Line endings

Windows has no single switch for LF, so it is set where files are made:

- **Git:** link [`gitattributes`](gitattributes) as `~/.config/git/attributes`. Every repo without its own rule then checks out and commits LF, except `.bat` and `.cmd`. Files a repo already stores with CRLF stay that way.
- **VS Code and Zed:** their settings in [`../editor`](../editor/) create new files with LF.
- **PowerShell, Notepad and Python** still write CRLF to new files. Git turns that into LF on commit.

## Agent log pruning

[`prune-agent-logs.ts`](../agents/prune-agent-logs.ts) frees disk from Claude Code and Codex logs once a week. Register the task from PowerShell:

```powershell
Register-ScheduledTask -TaskName 'Prune agent logs' `
    -Trigger (New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At 3am) `
    -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable) `
    -Action (New-ScheduledTaskAction -Execute 'conhost.exe' `
        -Argument '--headless cmd /c %USERPROFILE%\.bun\bin\bun.exe C:\Dev\configs\agents\prune-agent-logs.ts >> %USERPROFILE%\.claude\prune-agent-logs.log 2>&1')
```

## Apps

- [Smooth](smooth/): bar, Start, Alt+Tab and quick settings
- [Raycast](https://raycast.com): launcher with clipboard history and snippets
- [WinRust](https://github.com/HuhDept/WinRust): file manager that opens on Win+E
- [Argus](https://github.com/Ray-lea/Argus): task manager with history and temperatures
- [Sonora](https://github.com/sonorahq/sonora): light Spotify player, needs Premium
- [Free Download Manager](https://freedownloadmanager.org): download accelerator with torrent support
- [VLC](https://www.videolan.org/vlc/): video player
- [Wispr Flow](https://wisprflow.ai): voice typing in any app
- [Tailscale](https://tailscale.com): private network between your own machines
- [PowerToys](https://github.com/microsoft/PowerToys): Microsoft's extra tools for Windows
- [WinUtil](https://github.com/ChrisTitusTech/winutil): Windows tweaks, fixes and app installs in one window
- [Revo Uninstaller](https://www.revouninstaller.com): removes what an app's own uninstaller leaves
- [gsudo](https://github.com/gerardog/gsudo): `sudo` for Windows
