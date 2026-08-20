import { EventEmitter } from "events";
import type { ByteCounters, TrafficSample } from "../types";
import { findSshProcesses } from "./processFinder";
import { readLinuxCounters } from "./linux";
import { readDarwinCounters } from "./darwin";
import { WindowsSampler, windowsSamplerPath } from "./windows";

export interface CollectorOptions {
  extensionPath: string;
  pollIntervalMs: number;
  historyPoints: number;
  remoteHost?: string;
  previewSampleData: boolean;
}

export class TrafficCollector extends EventEmitter {
  private timer: NodeJS.Timeout | undefined;
  private history: TrafficSample[] = [];
  private previous: ByteCounters | undefined;
  private previousAt = 0;
  private pids: number[] = [];
  private pidRefreshAt = 0;
  private windowsSampler: WindowsSampler | undefined;
  private running = false;
  private previewOverride = false;
  private ticking = false;

  constructor(private readonly options: CollectorOptions) {
    super();
  }

  getHistory(): TrafficSample[] {
    return [...this.history];
  }

  getLatest(): TrafficSample | undefined {
    return this.history[this.history.length - 1];
  }

  setPreviewOverride(enabled: boolean): void {
    this.previewOverride = enabled;
  }

  private get previewEnabled(): boolean {
    return this.options.previewSampleData || this.previewOverride;
  }

  get isPreviewing(): boolean {
    return this.previewEnabled;
  }

  start(): void {
    if (this.running) {
      return;
    }
    this.running = true;
    if (process.platform === "win32") {
      this.windowsSampler = new WindowsSampler(windowsSamplerPath(this.options.extensionPath), () => this.pids);
      this.windowsSampler.start();
    }
    void this.tick();
    this.timer = setInterval(() => {
      void this.tick();
    }, this.options.pollIntervalMs);
  }

  stop(): void {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
    this.windowsSampler?.dispose();
    this.windowsSampler = undefined;
  }

  private async tick(): Promise<void> {
    if (this.ticking) {
      return;
    }
    this.ticking = true;
    try {
      const now = Date.now();
      if (this.pids.length === 0 || now - this.pidRefreshAt > 5000) {
        const processes = await findSshProcesses(this.options.remoteHost);
        this.pids = processes.map((proc) => proc.pid);
        this.pidRefreshAt = now;
      }

      const counters = await this.readCounters();
      let sample: TrafficSample;

      if (counters) {
        sample = this.toSample(now, counters);
      } else if (this.previewEnabled) {
        sample = previewSample(now);
      } else {
        sample = { timestamp: now, upBps: 0, downBps: 0 };
      }

      this.push(sample);
      this.emit("sample", sample);
    } finally {
      this.ticking = false;
    }
  }

  private async readCounters(): Promise<ByteCounters | undefined> {
    if (this.pids.length === 0) {
      this.previous = undefined;
      return undefined;
    }

    switch (process.platform) {
      case "win32":
        return this.windowsSampler?.poll();
      case "darwin":
        return readDarwinCounters(this.pids);
      default:
        return readLinuxCounters(this.pids);
    }
  }

  private toSample(now: number, counters: ByteCounters): TrafficSample {
    if (!this.previous || now <= this.previousAt) {
      this.previous = counters;
      this.previousAt = now;
      return { timestamp: now, upBps: 0, downBps: 0 };
    }

    const elapsedSec = (now - this.previousAt) / 1000;
    const upDelta = counters.upBytes - this.previous.upBytes;
    const downDelta = counters.downBytes - this.previous.downBytes;
    this.previous = counters;
    this.previousAt = now;

    if (upDelta < 0 || downDelta < 0) {
      return { timestamp: now, upBps: 0, downBps: 0 };
    }

    return {
      timestamp: now,
      upBps: upDelta / elapsedSec,
      downBps: downDelta / elapsedSec,
    };
  }

  private push(sample: TrafficSample): void {
    this.history.push(sample);
    const extra = this.history.length - this.options.historyPoints;
    if (extra > 0) {
      this.history.splice(0, extra);
    }
  }
}

function previewSample(timestamp: number): TrafficSample {
  const t = timestamp / 1000;
  const burst = Math.sin(t / 4) > 0.82 ? 90_000 * Math.random() : 0;
  const downBurst = Math.sin(t / 5 + 1) > 0.75 ? 140_000 * Math.random() : 0;
  return {
    timestamp,
    upBps: 40 + burst * 0.4 + Math.random() * 30,
    downBps: 35 + downBurst + Math.random() * 25,
  };
}
