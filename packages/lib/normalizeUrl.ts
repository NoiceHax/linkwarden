/**
 * Normalizes a URL so links that only differ by the casing of the scheme or
 * host, by a "www." prefix, or by a trailing slash count as the same link.
 * `new URL()` already lowercases the scheme and the host, and the path, query
 * and hash are left untouched because those are case sensitive on most servers.
 *
 * Anything that isn't a parsable URL falls back to the trimmed input with its
 * trailing slashes removed.
 */
export function normalizeUrlForDuplicateCheck(url: string): string {
  const trimmed = url.trim();

  try {
    const parsed = new URL(trimmed);
    parsed.hostname = parsed.hostname.replace(/^www\./, "");

    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return trimmed.replace(/\/+$/, "");
  }
}
