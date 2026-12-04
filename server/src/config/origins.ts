/**
 * Parse `CLIENT_ORIGIN` into a strict allow-list for CORS and Socket.IO.
 *
 * Supports a comma-separated list so one backend can serve both localhost and LAN
 * browsers, e.g. `http://localhost:5173,http://192.168.1.50:5173`.
 * Entries are trimmed, trailing slashes removed and duplicates dropped. A `"*"` entry
 * throws, so CORS stays an explicit allow-list (no global wildcard).
 */
export function parseOrigins(value: string): string[] {
  const origins = value
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter((origin) => origin.length > 0);
  if (origins.includes("*"))
    throw new Error('CLIENT_ORIGIN must be an explicit allow-list; "*" would disable CORS protection');
  return [...new Set(origins)];
}
