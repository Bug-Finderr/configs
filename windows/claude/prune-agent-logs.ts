// Frees disk from Claude Code and Codex logs. Runs weekly; --dry-run reports the same summary without deleting.
import { Database } from "bun:sqlite"
import { lstat, open, readdir, realpath, rm, rmdir, stat } from "node:fs/promises"
import { homedir } from "node:os"
import { basename, dirname, join } from "node:path"

const dryRun = process.argv.includes("--dry-run")
const DAY = 86_400_000
const now = Date.now()
const claudeProjects = join(homedir(), ".claude", "projects")
const codex = join(homedir(), ".codex")
const notes: string[] = []

type Entry = { path: string; rel: string; size: number; age: number }
// Folders under root that a run empties are removed too.
type Category = { name: string; items: Entry[]; remove: (path: string) => Promise<void>; root?: string }

async function walk(root: string): Promise<Entry[]> {
  const entries: Entry[] = []
  for (const rel of await readdir(root, { recursive: true })) {
    const path = join(root, rel)
    // Files can vanish between listing and stat while agents are running.
    const s = await lstat(path).catch(() => undefined)
    if (s?.isFile()) entries.push({ path, rel, size: s.size, age: now - s.mtimeMs })
  }
  return entries
}

// A folder counts as modified as recently as its newest file.
async function measure(path: string): Promise<Entry> {
  const s = await lstat(path)
  const files = s.isDirectory() ? await walk(path) : []
  const size = s.isDirectory() ? files.reduce((sum, f) => sum + f.size, 0) : s.size
  const age = Math.min(now - s.mtimeMs, ...files.map((f) => f.age))
  return { path, rel: basename(path), size, age }
}

async function firstLine(path: string): Promise<string> {
  const file = Bun.file(path).stream()
  // Widened only so pipeThrough accepts DecompressionStream's input type.
  const bytes: ReadableStream<ArrayBuffer | ArrayBufferView> = file
  const stream = path.endsWith(".zst") ? bytes.pipeThrough(new DecompressionStream("zstd")) : file
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let text = ""
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    text += decoder.decode(value, { stream: true })
    const end = text.indexOf("\n")
    if (end >= 0) {
      text = text.slice(0, end)
      break
    }
  }
  await reader.cancel()
  return text
}

async function originator(path: string): Promise<string | undefined> {
  try {
    const meta: { type?: string; payload?: { originator?: string } } = JSON.parse(await firstLine(path))
    return meta.type === "session_meta" ? meta.payload?.originator : undefined
  } catch {
    return undefined
  }
}

async function claudeCategories(): Promise<Category[]> {
  const transcripts: Entry[] = []
  const toolResults: Entry[] = []
  for (const f of await walk(claudeProjects)) {
    if (f.age < 7 * DAY) continue
    const dirs = f.rel.split(/[\\/]/).slice(0, -1)
    if (dirs.includes("tool-results")) toolResults.push(f)
    else if (dirs.includes("subagents") || /^agent-.*\.jsonl$/.test(basename(f.path)))
      transcripts.push(f)
  }
  const remove = (path: string) => rm(path)
  return [
    { name: "Claude subagent transcripts", items: transcripts, remove, root: claudeProjects },
    { name: "Claude tool results", items: toolResults, remove, root: claudeProjects },
  ]
}

async function codexExecSessions(dir: string): Promise<Entry[]> {
  const exec: Entry[] = []
  for (const f of await walk(join(codex, dir))) {
    if (!/\.jsonl(\.zst)?$/.test(f.path) || f.age < 3 * DAY) continue
    const origin = await originator(f.path)
    if (origin === "codex_exec") exec.push(f)
    else if (!origin) notes.push(`Kept ${f.path}: its first line is not a readable session_meta.`)
  }
  return exec
}

type Versioned = { path: string; version: string }

function beyondNewestTwo(list: Versioned[]): string[] {
  return list
    .toSorted((a, b) => Bun.semver.order(b.version, a.version))
    .slice(2)
    .map((v) => v.path)
}

async function oldCodexVersions(): Promise<Entry[]> {
  const releases = join(codex, "packages", "standalone", "releases")
  const names = await readdir(releases)
  const parsed = names.map((name) => /^(\d+\.\d+\.\d+)-(.+)$/.exec(name))
  const targets = new Set(parsed.map((m) => m?.[2]))
  const old: string[] = []
  if (targets.size === 1 && !targets.has(undefined)) {
    const current = basename(await realpath(join(releases, "..", "current")))
    const versions = parsed.flatMap((m) => (m?.[1] ? [{ path: join(releases, m[0]), version: m[1] }] : []))
    old.push(...beyondNewestTwo(versions).filter((path) => basename(path) !== current))
  } else notes.push(`Left ${releases} alone: its folders are not all named <version>-<same target>.`)

  const sandbox = join(codex, ".sandbox-bin")
  const runners = (await readdir(sandbox)).flatMap((name) => {
    const version = /^codex-command-runner-(\d+\.\d+\.\d+)\.exe$/.exec(name)?.[1]
    return version ? [{ path: join(sandbox, name), version }] : []
  })
  old.push(...beyondNewestTwo(runners))

  const entries = await Promise.all(old.map(measure))
  return entries.filter((e) => e.age >= DAY)
}

// Windows refuses write access to a running program's files, so a release in use fails here instead of half deleting.
async function removeVersion(path: string) {
  const files = (await lstat(path)).isDirectory() ? await walk(path) : []
  for (const f of files) if (/\.(exe|dll|node)$/i.test(f.path)) await (await open(f.path, "r+")).close()
  await rm(path, { recursive: true })
}

async function removeAll(category: Category): Promise<Entry[]> {
  const removed: Entry[] = []
  for (const item of category.items) {
    try {
      await category.remove(item.path)
      removed.push(item)
    } catch (e) {
      notes.push(`Could not delete ${item.path}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  return removed
}

async function removeEmptyFolders(removed: Entry[], root: string) {
  const folders = new Set<string>()
  for (const { path } of removed) for (let d = dirname(path); d.length > root.length; d = dirname(d)) folders.add(d)
  for (const d of [...folders].sort((a, b) => b.length - a.length)) await rmdir(d).catch(() => {})
}

async function onDisk(path: string) {
  const wal = await stat(`${path}-wal`).catch(() => undefined)
  return (await stat(path)).size + (wal?.size ?? 0)
}

// Codex writes this database constantly, so it is gated on an exclusive lock rather than on its age.
async function vacuumThreadHistory(): Promise<Entry | undefined> {
  const path = join(codex, "thread_history_1.sqlite")
  const reader = new Database(path, { readonly: true })
  const pageSize = reader.query<{ page_size: number }, []>("PRAGMA page_size").get()?.page_size ?? 0
  const freePages = reader.query<{ freelist_count: number }, []>("PRAGMA freelist_count").get()?.freelist_count ?? 0
  const pages = reader.query<{ page_count: number }, []>("PRAGMA page_count").get()?.page_count ?? 0
  reader.close()
  const estimate = pageSize * freePages
  // A VACUUM rewrites the whole file, which is not worth it for a sliver of free pages.
  if (freePages < pages / 100) {
    notes.push(`Skipped VACUUM of ${path}: only ${size(estimate)} of it is free pages.`)
    return
  }

  const db = new Database(path, { readwrite: true })
  try {
    db.run("PRAGMA busy_timeout = 0")
    db.run("PRAGMA locking_mode = EXCLUSIVE")
    db.run("BEGIN EXCLUSIVE")
    db.run("COMMIT")
  } catch {
    db.close()
    notes.push(`Skipped VACUUM of ${path}: Codex has it open. About ${size(estimate)} of free pages waits for a run while Codex is closed.`)
    return
  }
  if (dryRun) {
    db.close()
    return { path, rel: "", size: estimate, age: 0 }
  }
  const before = await onDisk(path)
  db.run("VACUUM")
  db.run("PRAGMA wal_checkpoint(TRUNCATE)")
  db.close()
  return { path, rel: "", size: before - (await onDisk(path)), age: 0 }
}

function size(bytes: number) {
  return bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(2)} GB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`
}

const categories: Category[] = [
  ...(await claudeCategories()),
  {
    name: "Codex exec sessions",
    items: await codexExecSessions("sessions"),
    remove: (path) => rm(path),
    root: join(codex, "sessions"),
  },
  {
    name: "Codex exec archived sessions",
    items: await codexExecSessions("archived_sessions"),
    remove: (path) => rm(path),
    root: join(codex, "archived_sessions"),
  },
  { name: "Codex old versions", items: await oldCodexVersions(), remove: removeVersion },
]

const rows: [string, Entry[]][] = []
for (const category of categories) {
  if (dryRun) {
    rows.push([category.name, category.items])
    continue
  }
  const done = await removeAll(category)
  if (category.root) await removeEmptyFolders(done, category.root)
  rows.push([category.name, done])
}
const vacuum = await vacuumThreadHistory().catch((error: unknown) => {
  notes.push(`VACUUM skipped: ${error instanceof Error ? error.message : String(error)}`)
  return undefined
})
if (vacuum) rows.push([dryRun ? "Codex thread history VACUUM (estimate)" : "Codex thread history VACUUM", [vacuum]])

console.log(dryRun ? "Dry run: nothing was deleted.\n" : `Pruned agent logs on ${new Date().toISOString()}\n`)
let total = 0
for (const [name, done] of rows) {
  const bytes = done.reduce((sum, e) => sum + e.size, 0)
  total += bytes
  console.log(`${name.padEnd(40)} ${String(done.length).padStart(6)} items ${size(bytes).padStart(10)}`)
}
console.log(`${"Total".padEnd(53)} ${size(total).padStart(10)}`)
if (notes.length) console.log(`\nNotes:\n${notes.map((n) => `- ${n}`).join("\n")}`)
