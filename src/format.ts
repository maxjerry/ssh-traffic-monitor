const UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

export function formatBytes(bytes: number, decimals = 2): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 B";
  }

  const precision = decimals < 0 ? 0 : decimals;
  const unitIndex = Math.min(
    Math.max(Math.floor(Math.log(bytes) / Math.log(1024)), 0),
    UNITS.length - 1
  );
  const value = bytes / Math.pow(1024, unitIndex);
  return `${parseFloat(value.toFixed(precision))} ${UNITS[unitIndex]}`;
}

export function formatBps(bytesPerSecond: number): string {
  return `${formatBytes(bytesPerSecond)}/s`;
}

export function formatStatusBar(upBps: number, downBps: number): string {
  return `SSH: ${formatBps(upBps)} ↑ ${formatBps(downBps)} ↓`;
}
