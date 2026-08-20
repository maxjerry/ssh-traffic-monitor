import * as vscode from "vscode";
import type { TrafficSample } from "./types";

export class TrafficPanel implements vscode.Disposable {
  public static current: TrafficPanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private disposables: vscode.Disposable[] = [];
  private disposed = false;

  private constructor(
    panel: vscode.WebviewPanel,
    private readonly extensionUri: vscode.Uri,
    private history: TrafficSample[],
    private readonly onClose?: () => void
  ) {
    this.panel = panel;
    this.panel.webview.html = this.renderHtml();
    this.panel.webview.onDidReceiveMessage(
      (message) => {
        if (message?.type === "ready") {
          this.postHistory(this.history);
        }
      },
      null,
      this.disposables
    );
    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);
  }

  static show(extensionUri: vscode.Uri, history: TrafficSample[], onClose?: () => void): TrafficPanel {
    if (TrafficPanel.current) {
      TrafficPanel.current.panel.reveal(vscode.ViewColumn.Active);
      TrafficPanel.current.postHistory(history);
      return TrafficPanel.current;
    }

    const panel = vscode.window.createWebviewPanel(
      "sshTrafficMonitor",
      "SSH Traffic Monitor",
      vscode.ViewColumn.Active,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.joinPath(extensionUri, "media")],
      }
    );

    TrafficPanel.current = new TrafficPanel(panel, extensionUri, history, onClose);
    return TrafficPanel.current;
  }

  postSample(sample: TrafficSample): void {
    this.history.push(sample);
    if (this.history.length > 300) {
      this.history.splice(0, this.history.length - 300);
    }
    this.panel.webview.postMessage({ type: "update", data: sample });
  }

  postHistory(history: TrafficSample[]): void {
    this.history = history;
    this.panel.webview.postMessage({ type: "history", data: history });
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    TrafficPanel.current = undefined;
    this.onClose?.();
    this.panel.dispose();
    while (this.disposables.length) {
      this.disposables.pop()?.dispose();
    }
  }

  private renderHtml(): string {
    const webview = this.panel.webview;
    const nonce = getNonce();
    const media = (...parts: string[]) =>
      webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, "media", ...parts));

    const cssUri = media("trafficGraph.css");
    const scriptUri = media("trafficGraph.js");

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data:; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';" />
  <title>SSH Traffic Monitor</title>
  <link rel="stylesheet" href="${cssUri}" />
</head>
<body>
  <div class="container">
    <h1>SSH Traffic Monitor</h1>
    <div class="stats">
      <div class="stat-card">
        <div class="stat-label">Upload Speed</div>
        <div class="stat-value" id="uploadSpeed">0 B/s</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Download Speed</div>
        <div class="stat-value" id="downloadSpeed">0 B/s</div>
      </div>
    </div>
    <h2>Bandwidth Usage</h2>
    <div class="chart-container">
      <canvas id="bandwidthChart"></canvas>
    </div>
  </div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }
}

function getNonce(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let nonce = "";
  for (let i = 0; i < 32; i++) {
    nonce += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return nonce;
}
