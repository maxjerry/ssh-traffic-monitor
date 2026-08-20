import { execFile } from "child_process";
import { promisify } from "util";
import type { ByteCounters } from "../types";

const execFileAsync = promisify(execFile);

export async function readLinuxCounters(pids: number[]): Promise<ByteCounters | undefined> {
  if (pids.length === 0) {
    return undefined;
  }

  try {
    const { stdout } = await execFileAsync("ss", ["-tni", "-p"], {
      timeout: 5000,
      encoding: "utf8",
    });
    return parseSsOutput(stdout, new Set(pids));
  } catch {
    return undefined;
  }
}

export function parseSsOutput(output: string, pids: Set<number>): ByteCounters {
  let upBytes = 0;
  let downBytes = 0;
  const blocks = output.split(/\n(?=\S)/);

  for (const block of blocks) {
    if (!blockIncludesPid(block, pids)) {
      continue;
    }
    const sent = matchNumber(block, /bytes_sent:(\d+)/);
    const received = matchNumber(block, /bytes_received:(\d+)/);
    if (sent !== undefined) {
      upBytes += sent;
    }
    if (received !== undefined) {
      downBytes += received;
    }
  }

  return { upBytes, downBytes };
}

function blockIncludesPid(block: string, pids: Set<number>): boolean {
  for (const pid of pids) {
    if (block.includes(`pid=${pid},`) || block.includes(`pid=${pid})`)) {
      return true;
    }
  }
  return false;
}

function matchNumber(text: string, pattern: RegExp): number | undefined {
  const match = text.match(pattern);
  return match ? Number(match[1]) : undefined;
}
