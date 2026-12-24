// Claude hook for codex-cua: hints on its known Windows errors and very long output.
import { existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const input = await Bun.stdin.json();
const failed = input.hook_event_name === "PostToolUseFailure";
const output: string = failed ? input.error : input.tool_response.map((block: { text?: string }) => block.text ?? "").join("\n");
const HINTS: [RegExp, string][] = [
  [/did not expose a targetable window/, "The app usually opened anyway: check cua.listWindows({ emit: false }) before launching it again."],
  [/window is minimized/, "Any input restores the window, but keys sent during the restore can be lost: send one input, take a fresh screenshot, then type."],
  [/unknown screenshotId/, "Take a fresh screenshot before coordinate actions; an accessibility-only read clears the coordinate mapping."],
];
const hints = HINTS.filter(([re]) => re.test(output)).map(([, hint]) => hint);

const verbose = join(tmpdir(), `claude-cua-verbose-${input.session_id}-${input.agent_id ?? "main"}`);
if (output.length > 15000 && !/emit:\s*false/.test(input.tool_input?.code ?? "") && !existsSync(verbose)) {
  writeFileSync(verbose, "");
  hints.push("Pass { emit: false } to getState, listApps, listWindows and getAXState when you only need the value, then print just the part you need.");
}

if (hints.length)
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: input.hook_event_name, additionalContext: hints.join(" ") } }));
