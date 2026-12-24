# chrome-attach

`chrome-attach <name>` attaches a `playwright-cli` session to the Chrome profile used last, with that profile's Playwright extension token. Chrome records a profile switch about 10 seconds late.

## Install

```powershell
Set-Location C:\Dev\configs\windows\chrome-attach; bun link
```

Install the [Playwright extension](https://chromewebstore.google.com/detail/playwright-extension/mmlmfjhmonkocbjadbfplnigmagldckm) in each profile and save its token as a user variable: `PLAYWRIGHT_MCP_EXTENSION_TOKEN` for the `Default` profile folder, `PLAYWRIGHT_MCP_EXTENSION_TOKEN_PROFILE_4` for `Profile 4`, and so on. `playwright-cli list --all` shows the folder names.
