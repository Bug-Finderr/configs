# YASB

Point the user env var `YASB_CONFIG_HOME` at this folder. YASB reads it in place and reloads on change.

![Bar](preview.png)

`config.yaml` leaves out settings that equal YASB's defaults (checked against 2.0.9), so a YASB upgrade that changes a default can change the bar. Its click actions run the helper scripts from `D:\Files\Dev\configs`.

The right-pill editor (middle-click brightness) saves `right-pill.json` and generates `right-pill.css`. Width `0` is automatic, and an empty glyph keeps native state icons. The theme panel (middle-click wallpaper) saves `theme-settings.json` and generates `palette.css`. The accent follows the wallpaper, and wallpaper changes apply to all desktops. `yasb_colors.css` and logs are generated, not source files.

Requires PowerShell 7, thide, Nerd Fonts and Segoe Fluent Icons. `wallpaper-accent.ps1` installs the VirtualDesktop module on first use.
