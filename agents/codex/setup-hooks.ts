// Writes the shell-guard hook into this machine's ~/.codex/config.toml, then trusts it as Settings > Hooks would.
// Codex runs hooks without the user's environment, so the command needs full paths and can't live in a shared file.
// Rerun after moving this repo or bun: Codex skips a hook whose command changed until it is trusted again.
import { join } from "node:path"

type Hook = { key: string; currentHash: string; trustStatus: string; source: string; sourcePath: string; eventName: string }

const guard = join(import.meta.dir, "..", "shell-guard.ts")
// Codex names every shell call Bash; on Windows that shell is PowerShell.
const command = `${process.execPath} ${guard}${process.platform === "win32" ? " --powershell" : ""}`

const server = Bun.spawn(["codex", "app-server"], { stdin: "pipe", stdout: "pipe", stderr: "ignore" })
const pending = new Map<number, (result: unknown) => void>()
let nextId = 0

function request<T>(method: string, params: unknown): Promise<T> {
  const id = nextId++
  server.stdin.write(JSON.stringify({ id, method, params }) + "\n")
  return new Promise((resolve) => pending.set(id, resolve as (result: unknown) => void))
}

;(async () => {
  let buffer = ""
  for await (const chunk of server.stdout.pipeThrough(new TextDecoderStream())) {
    buffer += chunk
    let newline: number
    while ((newline = buffer.indexOf("\n")) >= 0) {
      const message = JSON.parse(buffer.slice(0, newline))
      buffer = buffer.slice(newline + 1)
      if (message.error) throw new Error(JSON.stringify(message.error))
      pending.get(message.id)?.(message.result)
    }
  }
})()

await request("initialize", { clientInfo: { name: "setup-hooks", version: "1" } })
server.stdin.write(JSON.stringify({ method: "initialized" }) + "\n")
await request("config/value/write", {
  keyPath: "hooks.PreToolUse",
  mergeStrategy: "replace",
  value: [{ matcher: "^Bash$", hooks: [{ type: "command", command, timeout: 10 }] }],
})

const { data } = await request<{ data: { hooks: Hook[] }[] }>("hooks/list", { cwds: [process.cwd()] })
const hooks = data.flatMap((entry) => entry.hooks).filter((hook) => hook.source === "user")
const toTrust = hooks.filter((hook) => hook.trustStatus === "untrusted" || hook.trustStatus === "modified")
if (toTrust.length) {
  const state = Object.fromEntries(toTrust.map((hook) => [hook.key, { trusted_hash: hook.currentHash }]))
  await request("config/value/write", { keyPath: "hooks.state", mergeStrategy: "upsert", value: state })
}
console.log(`hook command: ${command}`)
for (const hook of hooks) console.log(`${toTrust.includes(hook) ? "trusted now" : hook.trustStatus}: ${hook.eventName} from ${hook.sourcePath}`)
server.kill()
process.exit(0)
