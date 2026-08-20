import { ChildProcessWithoutNullStreams, spawn } from "child_process";
import * as path from "path";
import type { ByteCounters } from "../types";

export class WindowsSampler {
  private child: ChildProcessWithoutNullStreams | undefined;
  private latest: ByteCounters | undefined;
  private buffer = "";
  private started = false;

  constructor(
    private readonly scriptPath: string,
    private readonly getPids: () => number[]
  ) {}

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    this.child = spawn(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        this.scriptPath,
      ],
      { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] }
    );

    this.child.stdout.setEncoding("utf8");
    this.child.stdout.on("data", (chunk: string) => {
      this.buffer += chunk;
      let newline = this.buffer.indexOf("\n");
      while (newline >= 0) {
        const line = this.buffer.slice(0, newline).trim();
        this.buffer = this.buffer.slice(newline + 1);
        if (line) {
          this.consumeLine(line);
        }
        newline = this.buffer.indexOf("\n");
      }
    });

    this.child.on("exit", () => {
      this.started = false;
      this.child = undefined;
    });
  }

  poll(): ByteCounters | undefined {
    this.sendPids();
    return this.latest;
  }

  dispose(): void {
    if (this.child && !this.child.killed) {
      this.child.kill();
    }
    this.child = undefined;
    this.started = false;
  }

  private sendPids(): void {
    if (!this.child || !this.child.stdin.writable) {
      return;
    }
    const pids = this.getPids();
    this.child.stdin.write(`${JSON.stringify({ pids })}\n`);
  }

  private consumeLine(line: string): void {
    try {
      const parsed = JSON.parse(line) as { upBytes?: number; downBytes?: number };
      if (typeof parsed.upBytes === "number" && typeof parsed.downBytes === "number") {
        this.latest = { upBytes: parsed.upBytes, downBytes: parsed.downBytes };
      }
    } catch {
      // Ignore sampler log noise.
    }
  }
}

export function windowsSamplerPath(extensionPath: string): string {
  return path.join(extensionPath, "scripts", "windowsSampler.ps1");
}
