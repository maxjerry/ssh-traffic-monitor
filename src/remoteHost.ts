/**
 * Decode vscode-remote URI authorities such as:
 *   ssh-remote+myhost
 *   ssh-remote+user@myhost
 *   ssh-remote+<hex-encoded JSON used by some Cursor builds>
 */
export function parseSshRemoteHost(remoteAuthority: string | undefined): string | undefined {
  if (!remoteAuthority) {
    return undefined;
  }

  const prefix = "ssh-remote+";
  const encoded = remoteAuthority.startsWith(prefix)
    ? remoteAuthority.slice(prefix.length)
    : remoteAuthority;

  const fromHex = tryDecodeHexJsonHost(encoded);
  if (fromHex) {
    return fromHex;
  }

  try {
    return stripUser(decodeURIComponent(encoded));
  } catch {
    return stripUser(encoded);
  }
}

function tryDecodeHexJsonHost(value: string): string | undefined {
  if (!/^[0-9a-fA-F]+$/.test(value) || value.length % 2 !== 0 || value.length < 8) {
    return undefined;
  }

  try {
    const decoded = Buffer.from(value, "hex").toString("utf8");
    const parsed = JSON.parse(decoded) as Record<string, unknown>;
    const host =
      pickString(parsed, "hostName") ||
      pickString(parsed, "hostname") ||
      pickString(parsed, "host");
    return host ? stripUser(host) : undefined;
  } catch {
    return undefined;
  }
}

function pickString(obj: Record<string, unknown>, key: string): string | undefined {
  const value = obj[key];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function stripUser(value: string): string {
  const at = value.lastIndexOf("@");
  return at >= 0 ? value.slice(at + 1) : value;
}
