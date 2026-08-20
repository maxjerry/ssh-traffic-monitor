# Samples process I/O counters for ssh.exe.
# TCP EStats (per-connection up/down) requires elevation and is skipped.
# Network bytes for ssh.exe land in OtherTransferCount (same as Task Manager).
# Reads JSON lines from stdin: {"pids":[123,456]}
# Writes JSON lines to stdout: {"upBytes":1,"downBytes":2}

$ErrorActionPreference = "SilentlyContinue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

function Read-PidsFromLine([string]$line) {
    try {
        $parsed = $line | ConvertFrom-Json
        if ($null -ne $parsed.pids) {
            return @($parsed.pids | ForEach-Object { [int]$_ })
        }
    } catch {}
    return @()
}

function Read-ProcessCounters([int[]]$pids) {
    [int64]$up = 0
    [int64]$down = 0
    if ($pids.Count -eq 0) {
        return @{ upBytes = 0; downBytes = 0 }
    }

    $filter = ($pids | ForEach-Object { "ProcessId = $_" }) -join " OR "
    $procs = Get-CimInstance Win32_Process -Filter $filter
    foreach ($proc in @($procs)) {
        if ($null -eq $proc) {
            continue
        }
        $up += [int64]$proc.WriteTransferCount
        $down += [int64]$proc.ReadTransferCount + [int64]$proc.OtherTransferCount
    }
    return @{ upBytes = $up; downBytes = $down }
}

while ($true) {
    $incoming = [Console]::In.ReadLine()
    if ($null -eq $incoming) {
        break
    }
    $pids = Read-PidsFromLine $incoming
    $counts = Read-ProcessCounters $pids
    Write-Output ($counts | ConvertTo-Json -Compress)
    [Console]::Out.Flush()
}
