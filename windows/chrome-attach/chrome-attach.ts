#!/usr/bin/env bun
const session = process.argv[2];
if (!session) {
  console.error("Usage: chrome-attach <session-name>");
  process.exit(1);
}

const { profile } = await Bun.file(`${process.env.LOCALAPPDATA}/Google/Chrome/User Data/Local State`).json();
const active: string = profile.last_used;
const suffix = active === "Default" ? "" : `_${active.toUpperCase().replaceAll(" ", "_")}`;
const tokenName = `PLAYWRIGHT_MCP_EXTENSION_TOKEN${suffix}`;
const token = process.env[tokenName];
if (!token) {
  console.error(`Chrome profile "${profile.info_cache[active].name}" (${active}) has no token. Set ${tokenName}.`);
  process.exit(1);
}

console.log(`Chrome profile: ${profile.info_cache[active].name} (${active})`);
const { exitCode } = Bun.spawnSync(
  ["playwright-cli", `-s=${session}`, "attach", "--extension=chrome", `--profile-dir-name=${active}`],
  { env: { ...process.env, PLAYWRIGHT_MCP_EXTENSION_TOKEN: token }, stdio: ["ignore", "inherit", "inherit"] },
);
process.exit(exitCode);
