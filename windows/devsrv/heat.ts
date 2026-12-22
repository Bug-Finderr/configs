import { dlopen, ptr } from "bun:ffi";
import { spawnSync } from "node:child_process";

const LIMIT_MHZ = 3600;
const HOT_C = 90;
const COOL_C = 75;

const powercfg = (...args: string[]) => spawnSync("powercfg.exe", args, { encoding: "utf8", windowsHide: true }).stdout;
const FREQ = ["SUB_PROCESSOR", "PROCFREQMAX"];

// Sets every power plan, so switching plans while hot can't leave a limit behind.
function setLimit(mhz: number) {
  for (const plan of powercfg("/list").match(/[0-9a-f]{8}-[0-9a-f-]{27}/g) ?? []) powercfg("/setacvalueindex", plan, ...FREQ, String(mhz));
  powercfg("/setactive", "SCHEME_CURRENT");
}

// Reads the CPU temperature, in whole kelvins, through the performance counter API, which costs
// far less than a PowerShell call. Gives NaN where the counter doesn't exist, as in a virtual machine.
function thermometer() {
  const pdh = dlopen("pdh.dll", {
    PdhOpenQueryW: { args: ["ptr", "u64", "ptr"], returns: "u32" },
    PdhAddEnglishCounterW: { args: ["u64", "ptr", "u64", "ptr"], returns: "u32" },
    PdhCollectQueryData: { args: ["u64"], returns: "u32" },
    PdhGetFormattedCounterValue: { args: ["u64", "u32", "ptr", "ptr"], returns: "u32" },
  }).symbols;
  const DOUBLE = 0x200;
  const query = new BigUint64Array(1);
  const counter = new BigUint64Array(1);
  const value = new Float64Array(2);
  const path = Buffer.from("\\Thermal Zone Information(\\_TZ.THRM)\\Temperature\0", "utf16le");
  pdh.PdhOpenQueryW(null, 0n, ptr(query));
  pdh.PdhAddEnglishCounterW(query[0], ptr(path), 0n, ptr(counter));
  return () => (pdh.PdhCollectQueryData(query[0]) || pdh.PdhGetFormattedCounterValue(counter[0], DOUBLE, null, ptr(value)) ? NaN : value[1] - 273);
}

// After minutes near its heat limit the MSI Bravo 15 locks its CPU at about 1.4 GHz until a
// restart. A 3.6 GHz limit costs 9% of full-load speed and runs about 10 C cooler, so it goes on first.
export function heatGuard(hotMs: number, log: (message: string) => void) {
  const temperature = thermometer();
  // A watchdog that died while the limit was on left it behind.
  let limited = parseInt(powercfg("/qh", "SCHEME_CURRENT", ...FREQ).match(/Current AC Power Setting Index: 0x([0-9a-f]+)/)?.[1] ?? "0", 16) === LIMIT_MHZ;
  let hotSince: number | undefined;
  return () => {
    const c = temperature();
    if (limited) {
      if (!(c <= COOL_C)) return;
      setLimit(0);
      limited = false;
      log(`CPU cooled to ${Math.round(c)} C, speed limit off`);
      return;
    }
    hotSince = c >= HOT_C ? (hotSince ?? Date.now()) : undefined;
    if (hotSince === undefined || Date.now() - hotSince < hotMs) return;
    setLimit(LIMIT_MHZ);
    limited = true;
    hotSince = undefined;
    log(`CPU at ${Math.round(c)} C for ${hotMs / 60_000} min, limited to ${LIMIT_MHZ / 1000} GHz until it cools`);
  };
}
