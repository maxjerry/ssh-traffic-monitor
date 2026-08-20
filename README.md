# SSH Traffic Monitor

VS Code extension that adds Cursor-style SSH bandwidth monitoring:

- Status bar: `SSH: 44 B/s ↑ 90 B/s ↓`
- Command **SSH Traffic Monitor: Show Traffic Graph**
- Live upload/download cards and a 60-second bandwidth chart

![Status bar](https://img.shields.io/badge/status%20bar-SSH%20traffic-blue)

## Install

1. Open this folder in VS Code or Cursor.
2. Run `npm install`
3. Press **F5** to launch an Extension Development Host.

To install as a VSIX:

```bash
npm run package
```

Then Command Palette → **Extensions: Install from VSIX…**

## Usage

1. Connect to a host with **Remote - SSH** (Microsoft in VS Code, or Anysphere in Cursor).
2. The status bar on the right shows live upload ↑ and download ↓ rates.
3. Click the status bar item (or run **SSH Traffic Monitor: Show Traffic Graph**) to open the panel.

If you already use Cursor’s built-in monitor, turn one of them off to avoid two status bar items:

- Cursor: `remote.SSH.showTrafficMonitor`
- This extension: `sshTrafficMonitor.enabled`

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| `sshTrafficMonitor.enabled` | `true` | Show the status bar item |
| `sshTrafficMonitor.pollIntervalMs` | `1000` | Sample interval |
| `sshTrafficMonitor.historyPoints` | `60` | Graph window size |
| `sshTrafficMonitor.previewSampleData` | `false` | Drive the UI with sample data when no SSH session is active |

## How traffic is measured

The extension runs locally (`ui`) and samples the SSH client process used by the Remote-SSH tunnel:

- **Linux:** `ss -tni -p` byte counters for `ssh` sockets
- **macOS:** `nettop` `bytes_in` / `bytes_out` for those PIDs
- **Windows:** TCP extended stats (`GetPerTcpConnectionEStats`) for `ssh.exe` connections

Rates are derived from counter deltas, so the first second after connect reads as `0 B/s`.
