# SSH Traffic Monitor

Status bar and live bandwidth graph for **Remote SSH** upload/download traffic in VS Code and Cursor.

![Traffic graph](resources/screenshot-panel.jpg)

## Features

- Status bar: `SSH: 44 B/s ↑ 90 B/s ↓`
- Command **SSH Traffic Monitor: Show Traffic Graph**
- Live upload/download cards and a 60-second bandwidth chart
- Runs on the local UI side and samples the SSH client used by Remote-SSH

## Requirements

- [Remote - SSH](https://marketplace.visualstudio.com/items?itemName=ms-vscode-remote.remote-ssh) (VS Code) or Cursor’s built-in Remote SSH
- A local SSH client (`ssh` / `ssh.exe`) — the same one Remote-SSH uses

## Install

**VS Code Marketplace** (after publish):

```
ext install maxjerry0107.ssh-traffic-monitor
```

Or search **SSH Traffic Monitor** in the Extensions view.

**Cursor / Open VSX:** install from the Open VSX listing, or Command Palette → **Extensions: Install from VSIX…** after downloading the `.vsix`.

**From source (development):**

1. Clone this repository and run `npm install`
2. Press **F5** to launch an Extension Development Host

## Usage

1. Connect to a host with Remote SSH.
2. The status bar on the right shows live upload ↑ and download ↓ rates.
3. Click the status bar item, or run **SSH Traffic Monitor: Show Traffic Graph**, to open the panel.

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
- **Windows:** `ssh.exe` process I/O (`OtherTransferCount`), the same counter Task Manager uses for process network traffic

Rates are derived from counter deltas, so the first second after connect reads as `0 B/s`.

## Known issues

- The status bar is shown only while `vscode.env.remoteName` is `ssh-remote`.
- On Windows, TCP per-connection upload/download split (EStats) requires elevation. The monitor therefore reports combined SSH process I/O, shown mainly as download.
- Other SSH sessions on the same machine can be included if host matching cannot identify the editor tunnel.
- Preview sample data is synthetic and is not real traffic.

## Contributing

Issues and pull requests are welcome at [github.com/maxjerry/ssh-traffic-monitor](https://github.com/maxjerry/ssh-traffic-monitor).

1. Fork the repo and create a branch
2. Run `npm install` and `npm run compile`
3. Press **F5** to test in the Extension Development Host
4. Open a pull request with a short description of the change

## License

[MIT](LICENSE)
