// Writes the shell-guard hook into this machine's ~/.codex/config.toml, then trusts that hook alone as Settings > Hooks would.
// Codex runs hooks without the user's environment, so the command needs full paths and can't live in a shared file.
// Rerun after moving this repo or bun: Codex skips a hook whose command changed until it is trusted again.
import { spawn } from "node:child_process"
import { join } from "node:path"
import { createInterface } from "node:readline"

type Handler = { type: string; command?: string; timeout?: number }
type Group = { matcher?: string; hooks: Handler[] }
type Layer = { name: { type: string }; config: { hooks?: { PreToolUse?: Group[] } } }
type Hook = { key: string; currentHash: string; trustStatus: string; source: string; command?: string }

const guard = join(import.meta.dir, "..", "shell-guard.ts")
// Codex names every shell call Bash; on Windows that shell is PowerShell.
const command = `${process.execPath} ${guard}${process.platform === "win32" ? " --powershell" : ""}`
const handler = { type: "command", command, timeout: 10 }

const server = spawn("codex", ["app-server"], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true })
const lines = createInterface({ input: server.stdout })[Symbol.asyncIterator]()
let id = 0

async function request<T>(method: string, params: object): Promise<T> {
  server.stdin.write(JSON.stringify({ id: ++id, method, params }) + "\n")
  for (;;) {
    const { value, done } = await lines.next()
    if (done) throw new Error(`codex app-server exited during ${method}`)
    const message = JSON.parse(value)
    if (message.id !== id) continue
    if (message.error) throw new Error(`${method}: ${message.error.message}`)
    return message.result
  }
}

await request("initialize", { clientInfo: { name: "setup-hooks", version: "1" } })
server.stdin.write(JSON.stringify({ method: "initialized" }) + "\n")

// Edit the user layer only: the merged config also holds project hooks, which don't belong in this file.
const { layers } = await request<{ layers: Layer[] }>("config/read", { includeLayers: true })
const groups = layers.find((layer) => layer.name.type === "user")?.config.hooks?.PreToolUse ?? []
const before = JSON.stringify(groups)
// Trust keys hold each hook's array position, so replace the guard in place or append it; reordering untrusts other hooks.
const isGuard = (hook: Handler) => /[\\/]shell-guard\.ts\b/.test(hook.command ?? "")
const group = groups.find((g) => g.hooks.some(isGuard))
if (group) group.hooks = group.hooks.map((hook) => (isGuard(hook) ? handler : hook))
else groups.push({ matcher: "^Bash$", hooks: [handler] })
if (JSON.stringify(groups) !== before)
  await request("config/value/write", { keyPath: "hooks.PreToolUse", mergeStrategy: "replace", value: groups })

const { data } = await request<{ data: { hooks: Hook[] }[] }>("hooks/list", { cwds: [process.cwd()] })
const hook = data.flatMap((entry) => entry.hooks).find((h) => h.source === "user" && h.command === command)
if (!hook) throw new Error("Codex does not list the shell guard")
if (hook.trustStatus !== "trusted") {
  const value = { [hook.key]: { trusted_hash: hook.currentHash } }
  await request("config/value/write", { keyPath: "hooks.state", mergeStrategy: "upsert", value })
}
console.log(`${hook.trustStatus === "trusted" ? "Already trusted" : "Trusted"}: ${command}`)
server.kill()
