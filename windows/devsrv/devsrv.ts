#!/usr/bin/env bun
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { freemem, uptime } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { heatGuard } from "./heat.ts";

type Proc = { pid: number; ppid: number; name: string; rss: number; created: number; cmd: string | null };
type Ident = { pid: number; created: number };
type Server = {
  name: string;
  cwd: string;
  port: number;
  command: string;
  path: string;
  status: "running" | "idle-stopped" | "gave-up";
  pid?: number; // undefined while waiting to (re)start
  startedAt: number;
  lastActive: number;
  crashes: number;
  retryAt: number;
  tree: Ident[];
};

const env = process.env;
const setting = (key: string, fallback: number) => Number(env[key] ?? fallback);
const HOME = env.DEVSRV_HOME ?? join(env.LOCALAPPDATA ?? "", "devsrv");
const API = `http://127.0.0.1:${setting("DEVSRV_API_PORT", 47615)}`;
const TICK_MS = setting("DEVSRV_TICK_S", 30) * 1000;
const IDLE_MS = setting("DEVSRV_IDLE_MIN", 120) * 60_000;
const LOW_FREE_MB = setting("DEVSRV_LOW_FREE_MB", 1536);
const HOT_C = setting("DEVSRV_HOT_C", 90);
const HOT_MS = setting("DEVSRV_HOT_MIN", 2) * 60_000;
const NEXT_MAX_MB = setting("DEVSRV_NEXT_MAX_MB", 2560);
const FAST_CRASH_MS = 60_000;
const MAX_FAST_CRASHES = 5;
const MB = 2 ** 20;
const BOOTED_AT = Date.now() - uptime() * 1000;
const REGISTRY = join(HOME, "registry.json");
const logFile = (name: string) => join(HOME, "logs", `${name}.log`);
mkdirSync(join(HOME, "logs"), { recursive: true });

const SCAN = `Get-CimInstance Win32_Process | ForEach-Object { @{ pid = $_.ProcessId; ppid = $_.ParentProcessId; name = $_.Name; rss = $_.WorkingSetSize; created = $(if ($_.CreationDate) { ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() } else { 0 }); cmd = $_.CommandLine } } | ConvertTo-Json -Compress`;

function run(cmd: string, args: string[]) {
  return spawnSync(cmd, args, { encoding: "utf8", windowsHide: true, maxBuffer: 64 * MB, timeout: 60_000 }).stdout;
}

function scan() {
  const procs: Proc[] = JSON.parse(run("pwsh.exe", ["-NoProfile", "-NonInteractive", "-Command", SCAN]));
  return new Map(procs.map((p) => [p.pid, p]));
}
type Procs = ReturnType<typeof scan>;

// Ports with a live or just-closed connection. A local client that closes first keeps its
// TIME_WAIT on its own side, so the loopback remote end counts too; that catches short requests
// that open and close between ticks.
function activePorts() {
  const ports = new Set<number>();
  const port = (address: string) => Number(address.slice(address.lastIndexOf(":") + 1));
  for (const line of run("netstat.exe", ["-an"]).split("\n")) {
    const [proto, local, remote, state] = line.trim().split(/\s+/);
    if (proto !== "TCP" || (state !== "ESTABLISHED" && state !== "TIME_WAIT")) continue;
    ports.add(port(local));
    if (/^(127\.0\.0\.1|\[::1\]):/.test(remote)) ports.add(port(remote));
  }
  return ports;
}

// Pids get reused, so a pid counts as ours only while its creation time still matches.
const alive = (id: Ident, procs: Procs) => procs.get(id.pid)?.created === id.created;

// The root was created while spawn() ran, so a process under its pid made much later is a reuse.
function rootOf(s: Server, procs: Procs) {
  const p = s.pid ? procs.get(s.pid) : undefined;
  return p && Math.abs(p.created - s.startedAt) < 10_000 ? p : undefined;
}

// Windows keeps a dead parent's pid in its children's ppid, so this also finds a dead root's
// orphans. A child is created after its parent, which skips processes whose ppid is a reused pid.
function descendants(pid: number, since: number, procs: Procs): Ident[] {
  return [...procs.values()]
    .filter((p) => p.ppid === pid && p.pid !== pid && p.created >= since)
    .flatMap((p) => [{ pid: p.pid, created: p.created }, ...descendants(p.pid, p.created, procs)]);
}

// The live tree under a server's root, and leftovers to kill: the remembered tree's members that
// are no longer linked to a live root, which covers both a dead root and a broken chain.
function owned(s: Server, procs: Procs) {
  const root = rootOf(s, procs);
  // After a reboot every process is newer than startedAt, so a reused pid would pass descendants().
  const pidFree = s.pid !== undefined && !procs.has(s.pid) && s.startedAt > BOOTED_AT;
  const linked = s.pid && (root || pidFree) ? descendants(s.pid, s.startedAt - 10_000, procs) : [];
  const tree = root ? linked : [];
  const leftovers = [...(root ? [] : linked), ...s.tree.filter((id) => alive(id, procs) && !linked.some((t) => t.pid === id.pid))];
  return { root, tree, leftovers };
}

function treeRss(s: Server, procs: Procs) {
  const { root, tree } = owned(s, procs);
  return root ? tree.reduce((sum, id) => sum + (procs.get(id.pid)?.rss ?? 0), root.rss) : 0;
}

// One call for all pids: /T on the first one frees the pids under it, and a later call could hit
// a new process that took one of them.
const kill = (ids: Ident[]) => ids.length && run("taskkill.exe", ["/F", "/T", ...ids.flatMap((id) => ["/PID", String(id.pid)])]);

// Matches `next dev` in a script and the `...\next\dist\bin\next" dev` form in a live command line.
const NEXT_DEV = /\bnext(?:\.exe|\.cmd)?["']?\s+dev\b/i;

const loadRegistry = (): Record<string, Server> => (existsSync(REGISTRY) ? JSON.parse(readFileSync(REGISTRY, "utf8")) : {});

const servers = loadRegistry();
let lowMemoryLogged = false;
let queue: Promise<unknown> = Promise.resolve();
const serial = <T>(job: () => T | Promise<T>): Promise<T> => {
  const next = queue.then(job);
  queue = next.catch((e) => log(`error: ${e}`));
  return next;
};

function log(message: string) {
  const line = `${new Date().toISOString()} ${message}`;
  console.log(line);
  appendFileSync(join(HOME, "daemon.log"), `${line}\n`);
}

function save() {
  writeFileSync(`${REGISTRY}.tmp`, JSON.stringify(servers, null, 2));
  renameSync(`${REGISTRY}.tmp`, REGISTRY);
}

// One argument is a ready cmd.exe line; several are escaped the way cross-spawn does, twice over
// for .cmd/.bat shims because the shim's %* is parsed by cmd again.
const CMD_META = /([()\][%!^"`<>&|;, *?])/g;
function cmdLine(argv: string[], cwd: string) {
  if (argv.length === 1) return argv[0];
  // cmd runs the first match with a PATHEXT extension, so fnm's extensionless npx listed before npx.cmd doesn't count.
  const exts = (env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD").toLowerCase().split(";");
  const spec = /[\\/]/.test(argv[0]) ? `${resolve(cwd, dirname(argv[0]))}:${basename(argv[0])}` : argv[0];
  const found = run("where", [spec])?.split(/\r?\n/).find((l) => exts.includes(extname(l.trim()).toLowerCase()));
  const shim = /\.(cmd|bat)$/i.test(found?.trim() ?? "");
  const escape = (a: string) => {
    const quoted = `"${a.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, "$1$1")}"`.replace(CMD_META, "^$1");
    return shim ? quoted.replace(CMD_META, "^$1") : quoted;
  };
  return [`"${argv[0]}"`.replace(CMD_META, "^$1"), ...argv.slice(1).map(escape)].join(" ");
}

function start(s: Server) {
  const out = openSync(logFile(s.name), "a");
  appendFileSync(out, `\n--- ${new Date().toISOString()} devsrv start: ${s.command}\n`);
  const childEnv = Object.fromEntries(Object.entries(env).filter(([k]) => k.toUpperCase() !== "PATH"));
  // cmd resolves .cmd shims like npx. If the daemon exits, its job object takes cmd but not the
  // server under it; the next daemon reads that as a crash, kills the leftovers and restarts.
  const child = spawn("cmd.exe", ["/d", "/s", "/c", `"${s.command}"`], {
    cwd: s.cwd,
    env: { ...childEnv, PATH: s.path, PORT: String(s.port) },
    stdio: ["ignore", out, out],
    windowsHide: true,
    windowsVerbatimArguments: true,
  });
  child.on("error", (e) => log(`${s.name}: failed to start: ${e.message}`));
  closeSync(out);
  Object.assign(s, { status: "running", pid: child.pid ?? 0, startedAt: Date.now(), lastActive: Date.now(), tree: [] });
  log(`${s.name}: started pid ${s.pid} on port ${s.port}`);
}

function stop(s: Server, procs: Procs) {
  const { root, leftovers } = owned(s, procs);
  kill([...(root ? [root] : []), ...leftovers]);
  Object.assign(s, { pid: undefined, tree: [] });
}

function tick() {
  // A scan costs about a CPU-second, so with nothing to watch it only runs to log what fills low RAM.
  if (!Object.values(servers).some((s) => s.status === "running")) {
    const low = freemem() / MB < LOW_FREE_MB;
    if (!low) lowMemoryLogged = false;
    if (!low || lowMemoryLogged) return;
  }
  const procs = scan();
  const ports = activePorts();
  const now = Date.now();
  for (const s of Object.values(servers)) {
    const { root, tree, leftovers } = owned(s, procs);
    if (leftovers.length) {
      log(`${s.name}: killing orphaned ${leftovers.map((id) => `${procs.get(id.pid)?.name} ${id.pid}`).join(", ")}`);
      kill(leftovers);
    }
    s.tree = tree;
    if (s.status !== "running") continue;

    if (!root) {
      if (s.pid !== undefined) {
        const fast = now - s.startedAt < FAST_CRASH_MS;
        s.crashes = fast ? s.crashes + 1 : 0;
        s.pid = undefined;
        if (s.crashes >= MAX_FAST_CRASHES) {
          s.status = "gave-up";
          log(`${s.name}: gave up after ${MAX_FAST_CRASHES} fast crashes, see ${logFile(s.name)}`);
          continue;
        }
        s.retryAt = now + (fast ? TICK_MS * 2 ** (s.crashes - 1) : 0);
        log(`${s.name}: process died, restarting ${fast ? `after ${(s.retryAt - now) / 1000}s` : "now"}`);
      }
      if (now >= s.retryAt) start(s);
      continue;
    }

    if (ports.has(s.port)) s.lastActive = now;
    else if (now - s.lastActive > IDLE_MS) {
      stop(s, procs);
      s.status = "idle-stopped";
      log(`${s.name}: no connections on port ${s.port} for ${IDLE_MS / 60_000} min, stopped`);
    }
  }
  checkMemory(procs);
  save();
}

function checkMemory(procs: Procs) {
  const freeMb = freemem() / MB;
  if (freeMb >= LOW_FREE_MB) {
    lowMemoryLogged = false;
    return;
  }
  const biggestNext = Object.values(servers)
    .filter((s) => s.status === "running" && (NEXT_DEV.test(s.command) || s.tree.some((id) => NEXT_DEV.test(procs.get(id.pid)?.cmd ?? ""))))
    .map((s) => ({ s, rss: treeRss(s, procs) }))
    .filter(({ rss }) => rss > NEXT_MAX_MB * MB)
    .sort((a, b) => b.rss - a.rss)[0];
  if (biggestNext) {
    log(`${biggestNext.s.name}: free RAM ${Math.round(freeMb)} MB, restarting it at ${Math.round(biggestNext.rss / MB)} MB`);
    stop(biggestNext.s, procs);
    start(biggestNext.s);
    return;
  }
  if (lowMemoryLogged) return;
  lowMemoryLogged = true;
  const registered = new Set(Object.values(servers).flatMap((s) => [s.pid, ...s.tree.map((t) => t.pid)]));
  const top = [...procs.values()]
    .filter((p) => !registered.has(p.pid) && p.pid !== process.pid && p.name !== "Memory Compression")
    .sort((a, b) => b.rss - a.rss)
    .slice(0, 3)
    .map((p) => `${label(p)} ${(p.rss / 2 ** 30).toFixed(1)} GB`);
  const message = `Low memory (${Math.round(freeMb)} MB free): ${top.join(", ")}`;
  log(message);
}

// node.exe and bun.exe say little on their own; the script name (tsserver.js) says what it is.
function label(p: Proc) {
  const script = /(?:node|bun)\.exe$/i.test(p.name) && p.cmd?.match(/([\w.-]+\.[cm]?[jt]s)\b/)?.[1];
  return script ? `${p.name} (${script})` : p.name;
}

function up(spec: Pick<Server, "name" | "cwd" | "port" | "command" | "path">) {
  const s = servers[spec.name];
  const procs = scan();
  const same = s && s.status === "running" && s.command === spec.command && s.cwd === spec.cwd && s.port === spec.port;
  if (same && rootOf(s, procs)) return { pid: s.pid, already: true };
  if (s) stop(s, procs);
  const fresh: Server = { ...spec, status: "running", startedAt: 0, lastActive: 0, crashes: 0, retryAt: 0, tree: [] };
  servers[spec.name] = fresh;
  writeFileSync(logFile(spec.name), "");
  start(fresh);
  save();
  return { pid: fresh.pid, already: false };
}

function down(name: string) {
  const s = servers[name];
  if (!s) return false;
  stop(s, scan());
  delete servers[name];
  save();
  log(`${name}: removed`);
  return true;
}

function daemon() {
  // Binding the API port is the single-instance lock.
  Bun.serve({
    hostname: "127.0.0.1",
    port: Number(new URL(API).port),
    async fetch(req) {
      // Web pages can reach localhost too: the custom header needs a CORS preflight this server
      // never approves, and the Host check turns away DNS rebinding.
      if (req.headers.get("x-devsrv") !== "1" || req.headers.get("host") !== new URL(API).host) {
        return new Response("forbidden", { status: 403 });
      }
      const path = new URL(req.url).pathname;
      if (path === "/up") return Response.json(await serial(async () => up(await req.json())));
      if (path === "/down") return Response.json({ removed: await serial(async () => down((await req.json()).name)) });
      return new Response("devsrv");
    },
  });
  log(`daemon ${process.pid} watching ${Object.keys(servers).length} servers, state in ${HOME}`);
  const checkHeat = heatGuard(HOT_C, HOT_MS, log);
  const loop = () => serial(() => (checkHeat(), tick())).catch(() => {}).finally(() => setTimeout(loop, TICK_MS));
  loop();
}

const call = (path: string, body?: object) =>
  fetch(API + path, { method: body ? "POST" : "GET", headers: { "x-devsrv": "1" }, body: body && JSON.stringify(body) });

const ping = () =>
  call("/")
    .then((r) => r.ok)
    .catch(() => false);

// WMI starts the daemon outside the caller's process tree and job, so closing an agent session
// does not take it down, and ShowWindow 0 keeps its console hidden.
async function ensureDaemon() {
  if (await ping()) return;
  const commandLine = `"${process.execPath}" "${import.meta.path}" daemon`.replaceAll("'", "''");
  run("pwsh.exe", [
    "-NoProfile",
    "-NonInteractive",
    "-Command",
    `$si = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }; Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = '${commandLine}'; ProcessStartupInformation = $si } | Out-Null`,
  ]);
  for (let i = 0; i < 40; i++) {
    if (await ping()) return;
    await Bun.sleep(250);
  }
  throw new Error(`daemon did not start, see ${join(HOME, "daemon.log")}`);
}

const post = <T>(path: string, body: object) => call(path, body).then((r) => r.json() as Promise<T>);

const ago = (ms: number) => {
  const m = Math.floor(ms / 60_000);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : m ? `${m}m` : `${Math.floor(ms / 1000)}s`;
};

async function ls() {
  const list = Object.values(loadRegistry());
  const procs = scan();
  const now = Date.now();
  const rows = list.map((s) => {
    const running = !!rootOf(s, procs);
    const state =
      s.status === "gave-up" ? `gave up after ${MAX_FAST_CRASHES} fast crashes` : s.status === "idle-stopped" ? "stopped: idle" : running ? "running" : "restarting";
    return [
      s.name,
      String(s.port),
      running ? String(s.pid) : "-",
      running ? `${Math.round(treeRss(s, procs) / MB)} MB` : "-",
      running ? ago(now - s.startedAt) : "-",
      `${ago(now - s.lastActive)} ago`,
      state,
    ];
  });
  const table = [["NAME", "PORT", "PID", "RSS", "UPTIME", "LAST ACTIVE", "STATUS"], ...rows];
  const widths = table[0].map((_, i) => Math.max(...table.map((r) => r[i].length)));
  for (const row of table) console.log(row.map((cell, i) => cell.padEnd(widths[i])).join("  ").trimEnd());
  if (!(await ping())) console.log("\ndaemon is not running; `devsrv up` starts it");
}

const usage = `usage:
  devsrv up <name> --port <n> [--cwd <dir>, default: current folder] -- <command...>
  devsrv down <name>
  devsrv ls
  devsrv daemon`;

const [cmd, ...args] = process.argv.slice(2);
if (cmd === "daemon") daemon();
else if (cmd === "ls") await ls();
else if (cmd === "down" && args[0]) {
  await ensureDaemon();
  const { removed } = await post<{ removed: boolean }>("/down", { name: args[0] });
  console.log(removed ? `${args[0]} stopped and removed` : `no server named ${args[0]}`);
} else if (cmd === "up" && args[0] && args.includes("--")) {
  const split = args.indexOf("--");
  const flags = args.slice(1, split);
  const flag = (name: string) => (flags.includes(name) ? flags[flags.indexOf(name) + 1] : undefined);
  const cwd = resolve(flag("--cwd") ?? ".");
  const command = cmdLine(args.slice(split + 1), cwd);
  const port = Number(flag("--port"));
  if (!port || !command || !existsSync(cwd)) {
    console.error(usage);
    process.exit(1);
  }
  await ensureDaemon();
  const { pid, already } = await post<{ pid: number; already: boolean }>("/up", { name: args[0], cwd, port, command, path: env.PATH ?? "" });
  console.log(`${args[0]} ${already ? "already running" : "started"}: pid ${pid}, port ${port}, log ${logFile(args[0])}`);
} else {
  console.error(cmd === "up" && args[0] ? `devsrv up: put a separate -- before the command\n${usage}` : usage);
  process.exit(1);
}
