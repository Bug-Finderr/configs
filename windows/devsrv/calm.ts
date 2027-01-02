// Moves every process that keeps the processor busy to "below normal" priority, so small commands and the desktop stay quick.
import { dlopen, type Pointer, ptr } from "bun:ffi";

const k32 = dlopen("kernel32.dll", {
  CreateToolhelp32Snapshot: { args: ["u32", "u32"], returns: "ptr" },
  Process32FirstW: { args: ["ptr", "ptr"], returns: "i32" },
  Process32NextW: { args: ["ptr", "ptr"], returns: "i32" },
  OpenProcess: { args: ["u32", "i32", "u32"], returns: "ptr" },
  GetProcessTimes: { args: ["ptr", "ptr", "ptr", "ptr", "ptr"], returns: "i32" },
  QueryFullProcessImageNameW: { args: ["ptr", "u32", "ptr", "ptr"], returns: "i32" },
  SetPriorityClass: { args: ["ptr", "u32"], returns: "i32" },
  CloseHandle: { args: ["ptr"], returns: "i32" },
}).symbols;

// Everything else drops together: a heavy job left at normal would starve the lowered ones.
// Shells are here because whatever a lowered process starts is lowered too.
const KEEP = /^(pwsh|bash|sh|t3|claude|codex|chatgpt|opencode|chrome(?!-headless)|msedge\w*|firefox|code|zed|windowsterminal|openconsole|smooth|powertoys|microsoft\.cmdpal|raycast|wispr|spotify|vlc|telegram|slack|teams|ms-teams)\b.*\.exe$/;
const NORMAL = 8;
const BELOW_NORMAL = 0x4000;
const SET_AND_QUERY = 0x0200 | 0x1000;
const STARTUP_S = 1; // short scripts finish before this

const entry = new Uint8Array(568); // PROCESSENTRY32W
const view = new DataView(entry.buffer);
const [made, ended, kernel, user] = [0, 1, 2, 3].map(() => new BigUint64Array(1));
const path = new Uint16Array(1024);
const chars = new Uint32Array(1);
const utf16 = new TextDecoder("utf-16le");
const used = new Map<number, number>();
let last = performance.now();

function candidates() {
  const pids = new Set<number>();
  const snapshot = k32.CreateToolhelp32Snapshot(2, 0);
  view.setUint32(0, entry.length, true);
  for (let ok = k32.Process32FirstW(snapshot, ptr(entry)); ok; ok = k32.Process32NextW(snapshot, ptr(entry))) {
    const name = utf16.decode(entry.subarray(44, 564)).split("\0", 1)[0].toLowerCase();
    if (view.getInt32(36, true) === NORMAL && !KEEP.test(name)) pids.add(view.getUint32(8, true));
  }
  k32.CloseHandle(snapshot);
  return pids;
}

function partOfWindows(handle: Pointer) {
  chars[0] = path.length;
  return !k32.QueryFullProcessImageNameW(handle, 0, ptr(path), ptr(chars)) || /^c:\\windows\\/i.test(utf16.decode(path.subarray(0, chars[0])));
}

export function calm() {
  const now = performance.now();
  const halfCore = (now - last) / 2000;
  last = now;
  const running = candidates();
  for (const pid of used.keys()) if (!running.has(pid)) used.delete(pid);
  for (const pid of running) {
    const handle = k32.OpenProcess(SET_AND_QUERY, 0, pid);
    if (!handle) continue;
    if (k32.GetProcessTimes(handle, ptr(made), ptr(ended), ptr(kernel), ptr(user))) {
      const cpu = Number(kernel[0] + user[0]) / 1e7;
      const busy = cpu - (used.get(pid) ?? cpu) > halfCore;
      if (busy && cpu > STARTUP_S && !partOfWindows(handle)) k32.SetPriorityClass(handle, BELOW_NORMAL);
      used.set(pid, cpu);
    }
    k32.CloseHandle(handle);
  }
}
