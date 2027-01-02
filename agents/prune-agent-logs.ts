import { Database } from "bun:sqlite"
import { lstat, open, readdir, realpath, rename, rm, stat, utimes } from "node:fs/promises"
import { homedir } from "node:os"
import { basename, join } from "node:path"

const dryRun = process.argv.includes("--dry-run")
const DAY = 86_400_000
const now = Date.now()
const claudeProjects = join(homedir(), ".claude", "projects")
const codex = join(homedir(), ".codex")
const notes: string[] = []

type Entry = { path: string; rel: string; size: number; age: number }
type Category = { name: string; items: Entry[]; clean: (item: Entry) => Promise<unknown> }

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

// Base64 barely compresses. An image starts its string or data URL; the same letters deeper in are other data.
const IMAGE = /(?<=["',])(?:iVBORw0KGgo|\/9j\/)[A-Za-z0-9+/]{500,}={0,2}/g

// Packs a log next to itself as .zst, which DuckDB reads directly, and keeps its date.
async function pack({ path }: Entry) {
  if (await Bun.file(`${path}.zst`).exists()) throw new Error("an earlier packed copy exists")
  const { atime, mtime } = await stat(path)
  const text = (await Bun.file(path).text()).replace(IMAGE, "[image removed]")
  await Bun.write(`${path}.tmp`, await Bun.zstdCompress(text, { level: 9 }))
  await utimes(`${path}.tmp`, atime, mtime)
  await rename(`${path}.tmp`, `${path}.zst`)
  await rm(path)
}

async function claudeCategories(): Promise<Category[]> {
  const logs: Entry[] = []
  const media: Entry[] = []
  for (const f of await walk(claudeProjects)) {
    if (f.age < 7 * DAY) continue
    const dirs = f.rel.split(/[\\/]/).slice(0, -1)
    if (dirs.includes("subagents") && f.path.endsWith(".jsonl")) logs.push(f)
    else if (dirs.includes("tool-results") && /\.(png|jpe?g|gif|webp|pdf|docx|xlsx|pptx)$/i.test(f.path)) media.push(f)
  }
  return [
    { name: "Claude subagent logs packed", items: logs, clean: pack },
    { name: "Claude saved media removed", items: media, clean: ({ path }) => rm(path) },
  ]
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
async function removeVersion({ path }: Entry) {
  const files = (await lstat(path)).isDirectory() ? await walk(path) : []
  for (const f of files) if (/\.(exe|dll|node)$/i.test(f.path)) await (await open(f.path, "r+")).close()
  await rm(path, { recursive: true })
}

async function cleanAll({ items, clean }: Category): Promise<Entry[]> {
  const done: Entry[] = []
  for (const item of items) {
    try {
      await clean(item)
      done.push(item)
    } catch (e) {
      notes.push(`Could not clean ${item.path}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  return done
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
  { name: "Codex old versions removed", items: await oldCodexVersions(), clean: removeVersion },
]

const rows: [string, Entry[]][] = []
for (const category of categories) rows.push([category.name, dryRun ? category.items : await cleanAll(category)])
const vacuum = await vacuumThreadHistory().catch((error: unknown) => {
  notes.push(`VACUUM skipped: ${error instanceof Error ? error.message : String(error)}`)
  return undefined
})
if (vacuum) rows.push([dryRun ? "Codex thread history VACUUM (estimate)" : "Codex thread history VACUUM", [vacuum]])

console.log(dryRun ? "Dry run: nothing was changed.\n" : `Pruned agent logs on ${new Date().toISOString()}\n`)
let total = 0
for (const [name, done] of rows) {
  const bytes = done.reduce((sum, e) => sum + e.size, 0)
  total += bytes
  console.log(`${name.padEnd(40)} ${String(done.length).padStart(6)} items ${size(bytes).padStart(10)}`)
}
console.log(`${"Total".padEnd(53)} ${size(total).padStart(10)}`)
if (notes.length) console.log(`\nNotes:\n${notes.map((n) => `- ${n}`).join("\n")}`)
