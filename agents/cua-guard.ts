// Claude hooks for codex-cua: no stopping while its session (and its on-screen glow) is open, and hints on its known Windows errors.
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const input = await Bun.stdin.json();
const flag = (name: string) => join(tmpdir(), `claude-cua-${name}-${input.session_id}`);
const open = flag("open");

if (input.hook_event_name === "Stop" || input.hook_event_name === "SubagentStop") {
  if (existsSync(open) && !input.stop_hook_active)
    console.log(JSON.stringify({ decision: "block", reason: "Call mcp__codex-cua__js_reset to end the Computer Use session. Until then the 'ChatGPT is using your computer' glow stays on." }));
  process.exit(0);
}

if (input.tool_name.endsWith("__js_reset")) {
  rmSync(open, { force: true });
  process.exit(0);
}
writeFileSync(open, "");

const text = (v: unknown): string =>
  typeof v === "string" ? v
  : Array.isArray(v) ? v.map(text).join("\n")
  : v && typeof v === "object" ? text("text" in v ? v.text : "content" in v ? v.content : "")
  : "";
const output = text(input.tool_response ?? input.error);

const hints = [
  [/did not expose a targetable window/, "The app usually opened anyway: check cua.listWindows({ emit: false }) before launching it again."],
  [/window is minimized/, "Any input restores the window, but keys sent during the restore can be lost: send one input, take a fresh screenshot, then type."],
  [/unknown screenshotId/, "Take a fresh screenshot before coordinate actions; an accessibility-only read clears the coordinate mapping."],
].filter(([re]) => (re as RegExp).test(output)).map(([, hint]) => hint);

const verbose = flag("verbose");
if (output.length > 15000 && !/emit:\s*false/.test(input.tool_input?.code ?? "") && !existsSync(verbose)) {
  writeFileSync(verbose, "");
  hints.push("Pass { emit: false } to getState, listApps, listWindows and getAXState when you only need the value, then print just the part you need.");
}

if (hints.length)
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: input.hook_event_name, additionalContext: hints.join(" ") } }));
