import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export interface SshProcess {
  pid: number;
  commandLine: string;
}

const EDITOR_PARENTS = [
  "cursor",
  "code",
  "code - insiders",
  "code - oss",
  "cursor helper",
  "code helper",
];

export async function findSshProcesses(remoteHost?: string): Promise<SshProcess[]> {
  const processes = process.platform === "win32" ? await findWindows() : await findUnix();
  if (processes.length === 0) {
    return [];
  }

  const hostMatches = remoteHost
    ? processes.filter((proc) => commandMentionsHost(proc.commandLine, remoteHost))
    : [];
  if (hostMatches.length > 0) {
    return hostMatches;
  }

  const tunnelMatches = processes.filter(looksLikeEditorTunnel);
  if (tunnelMatches.length > 0) {
    return tunnelMatches;
  }

  return processes;
}

function commandMentionsHost(commandLine: string, host: string): boolean {
  const lower = commandLine.toLowerCase();
  const needle = host.toLowerCase();
  if (lower.includes(needle)) {
    return true;
  }
  const short = needle.split(".")[0];
  return short.length > 2 && lower.includes(short);
}

function looksLikeEditorTunnel(proc: SshProcess): boolean {
  const cmd = proc.commandLine.toLowerCase();
  return (
    cmd.includes("vscode-server") ||
    cmd.includes("cursor-server") ||
    cmd.includes("cursor-remote") ||
    /\s-d\s+\d+/.test(cmd) ||
    cmd.includes("controlpath") ||
    cmd.includes("controlmaster")
  );
}

async function findWindows(): Promise<SshProcess[]> {
  const detailed = await findWindowsCim();
  if (detailed.length > 0) {
    return detailed;
  }
  return findWindowsTasklist();
}

async function findWindowsCim(): Promise<SshProcess[]> {
  const script =
    "Get-CimInstance Win32_Process -Filter \"Name = 'ssh.exe'\" | Select-Object ProcessId, CommandLine | ConvertTo-Json -Compress";

  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
      { windowsHide: true, timeout: 5000, encoding: "utf8" }
    );
    return parseProcessJson(stdout);
  } catch {
    return [];
  }
}

async function findWindowsTasklist(): Promise<SshProcess[]> {
  try {
    const { stdout } = await execFileAsync(
      "tasklist.exe",
      ["/FI", "IMAGENAME eq ssh.exe", "/FO", "CSV", "/NH"],
      { windowsHide: true, timeout: 4000, encoding: "utf8" }
    );
    return parseTasklistCsv(stdout);
  } catch {
    return [];
  }
}

async function findUnix(): Promise<SshProcess[]> {
  try {
    const { stdout } = await execFileAsync("ps", ["-axo", "pid=,args="], {
      timeout: 5000,
      encoding: "utf8",
    });
    return stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const match = line.match(/^(\d+)\s+(.*)$/);
        if (!match) {
          return undefined;
        }
        const commandLine = match[2];
        if (!isSshCommand(commandLine)) {
          return undefined;
        }
        return { pid: Number(match[1]), commandLine };
      })
      .filter((proc): proc is SshProcess => Boolean(proc));
  } catch {
    return [];
  }
}

function isSshCommand(commandLine: string): boolean {
  const base = commandLine.trim();
  return (
    base === "ssh" ||
    base.startsWith("ssh ") ||
    /\/ssh(\s|$)/.test(base) ||
    base.endsWith("\\ssh.exe") ||
    base.endsWith("/ssh")
  );
}

function parseTasklistCsv(stdout: string): SshProcess[] {
  const processes: SshProcess[] = [];
  for (const line of stdout.split(/\r?\n/)) {
    const match = line.match(/^"[^"]+","(\d+)"/);
    if (match) {
      processes.push({ pid: Number(match[1]), commandLine: "ssh.exe" });
    }
  }
  return processes;
}

function parseProcessJson(stdout: string): SshProcess[] {
  const trimmed = stdout.trim();
  if (!trimmed) {
    return [];
  }
  try {
    const parsed = JSON.parse(trimmed) as
      | { ProcessId: number; CommandLine?: string }
      | Array<{ ProcessId: number; CommandLine?: string }>;
    const rows = Array.isArray(parsed) ? parsed : [parsed];
    return rows.map((row) => ({
      pid: Number(row.ProcessId),
      commandLine: String(row.CommandLine ?? ""),
    }));
  } catch {
    return [];
  }
}

export function isEditorProcessName(name: string): boolean {
  const lower = name.toLowerCase();
  return EDITOR_PARENTS.some((parent) => lower.includes(parent));
}
