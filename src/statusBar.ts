import * as vscode from "vscode";
import { formatBps, formatStatusBar } from "./format";
import type { TrafficSample } from "./types";

export class TrafficStatusBar implements vscode.Disposable {
  private readonly item: vscode.StatusBarItem;
  private visible = false;

  constructor() {
    this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 80);
    this.item.name = "SSH Traffic Monitor";
    this.item.command = "sshTrafficMonitor.show";
    this.item.tooltip = "SSH Traffic Monitor";
    this.item.text = "SSH: 0 B/s ↑ 0 B/s ↓";
  }

  update(sample: TrafficSample | undefined, enabled: boolean, sshSession: boolean): void {
    if (!enabled || !sshSession) {
      this.hide();
      return;
    }

    const up = sample?.upBps ?? 0;
    const down = sample?.downBps ?? 0;
    this.item.text = formatStatusBar(up, down);
    this.item.tooltip = new vscode.MarkdownString(
      [
        "**SSH Traffic Monitor**",
        "",
        `- Upload: ${formatBps(up)}`,
        `- Download: ${formatBps(down)}`,
        "",
        "Click to open the bandwidth graph.",
      ].join("\n")
    );
    this.show();
  }

  dispose(): void {
    this.item.dispose();
  }

  private show(): void {
    if (!this.visible) {
      this.item.show();
      this.visible = true;
    }
  }

  private hide(): void {
    if (this.visible) {
      this.item.hide();
      this.visible = false;
    }
  }
}
