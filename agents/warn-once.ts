// PreToolUse: one reminder per session the first time a tool family is used.
import { existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { tool_name: tool = "", session_id: session } = await Bun.stdin.json();
const WARNINGS: [RegExp, string, string][] = [
  [/^mcp__windows-mcp__(?!ControlStatus)/, "desktop", "Release desktop control with ControlStatus release=true as soon as this desktop batch is done."],
  [/^mcp__claude_ai_Gmail__/, "gmail", "Gmail search drops dots from addresses. Check every address against the raw headers or another record before using it."],
];
const hit = WARNINGS.find(([re]) => re.test(tool));
if (!hit) process.exit(0);
const [, key, text] = hit;
const flag = join(tmpdir(), `claude-warned-${key}-${session}`);
if (existsSync(flag)) process.exit(0);
writeFileSync(flag, "");
console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: text } }));
