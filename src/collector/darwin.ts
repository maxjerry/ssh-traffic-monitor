import { execFile } from "child_process";
import { promisify } from "util";
import type { ByteCounters } from "../types";

const execFileAsync = promisify(execFile);

export async function readDarwinCounters(pids: number[]): Promise<ByteCounters | undefined> {
  if (pids.length === 0) {
    return undefined;
  }

  let upBytes = 0;
  let downBytes = 0;
  let matched = false;

  for (const pid of pids) {
    try {
      const { stdout } = await execFileAsync(
        "nettop",
        ["-P", "-L", "1", "-x", "-J", "bytes_in,bytes_out", "-p", String(pid)],
        { timeout: 5000, encoding: "utf8" }
      );
      const parsed = parseNettop(stdout);
      if (parsed) {
        upBytes += parsed.upBytes;
        downBytes += parsed.downBytes;
        matched = true;
      }
    } catch {
      // Try the next pid.
    }
  }

  return matched ? { upBytes, downBytes } : undefined;
}

export function parseNettop(output: string): ByteCounters | undefined {
  let upBytes = 0;
  let downBytes = 0;
  let found = false;

  for (const line of output.split(/\r?\n/)) {
    const parts = line.split(/[,\t]+/).map((part) => part.trim());
    if (parts.length < 2) {
      continue;
    }
    const nums = parts.map((part) => Number(part.replace(/[^\d]/g, ""))).filter((n) => Number.isFinite(n));
    if (nums.length >= 2) {
      downBytes += nums[0];
      upBytes += nums[1];
      found = true;
    }
  }

  return found ? { upBytes, downBytes } : undefined;
}
