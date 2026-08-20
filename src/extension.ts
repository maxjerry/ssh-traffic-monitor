import * as vscode from "vscode";
import { TrafficCollector } from "./collector";
import { parseSshRemoteHost } from "./remoteHost";
import { TrafficStatusBar } from "./statusBar";
import { TrafficPanel } from "./trafficPanel";
import type { TrafficSample } from "./types";

let collector: TrafficCollector | undefined;
let statusBar: TrafficStatusBar | undefined;

export function activate(context: vscode.ExtensionContext): void {
  statusBar = new TrafficStatusBar();
  context.subscriptions.push(statusBar);

  context.subscriptions.push(
    vscode.commands.registerCommand("sshTrafficMonitor.show", () => {
      const sshSession = vscode.env.remoteName === "ssh-remote";
      if (!sshSession) {
        collector?.setPreviewOverride(true);
      }
      TrafficPanel.show(context.extensionUri, collector?.getHistory() ?? [], () => {
        collector?.setPreviewOverride(false);
      });
    }),
    vscode.commands.registerCommand("sshTrafficMonitor.toggle", async () => {
      const config = vscode.workspace.getConfiguration("sshTrafficMonitor");
      const next = !config.get<boolean>("enabled", true);
      await config.update("enabled", next, vscode.ConfigurationTarget.Global);
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration("sshTrafficMonitor")) {
        restartCollector(context);
      }
    })
  );

  startCollector(context);
}

export function deactivate(): void {
  collector?.stop();
  collector = undefined;
}

function startCollector(context: vscode.ExtensionContext): void {
  const config = vscode.workspace.getConfiguration("sshTrafficMonitor");
  const enabled = config.get<boolean>("enabled", true);
  const remoteName = vscode.env.remoteName;
  const sshSession = remoteName === "ssh-remote";
  const preview = config.get<boolean>("previewSampleData", false);

  collector = new TrafficCollector({
    extensionPath: context.extensionPath,
    pollIntervalMs: config.get<number>("pollIntervalMs", 1000),
    historyPoints: config.get<number>("historyPoints", 60),
    remoteHost: parseSshRemoteHost(getRemoteAuthority()),
    previewSampleData: preview && !sshSession,
  });

  collector.on("sample", (sample: TrafficSample) => {
    const showBar = sshSession || preview || Boolean(collector?.isPreviewing);
    statusBar?.update(sample, enabled, showBar);
    TrafficPanel.current?.postSample(sample);
  });

  collector.start();
  statusBar?.update(undefined, enabled, sshSession || preview);
}

function restartCollector(context: vscode.ExtensionContext): void {
  collector?.stop();
  collector = undefined;
  startCollector(context);
}

/** Remote authority from workspace URIs — vscode.env.remoteAuthority is a proposed API. */
function getRemoteAuthority(): string | undefined {
  const uris: vscode.Uri[] = [];
  if (vscode.workspace.workspaceFile) {
    uris.push(vscode.workspace.workspaceFile);
  }
  for (const folder of vscode.workspace.workspaceFolders ?? []) {
    uris.push(folder.uri);
  }
  for (const editor of vscode.window.visibleTextEditors) {
    uris.push(editor.document.uri);
  }

  const remote = uris.find((uri) => uri.scheme === "vscode-remote");
  return remote?.authority;
}
