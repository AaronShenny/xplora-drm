/** Allow only ordinary HTTPS Google Drive/Docs sharing links, or an empty value to clear. */
export function normalizeRulebookUrl(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    const url = new URL(trimmed);
    if (url.protocol === "https:" && ["drive.google.com", "docs.google.com"].includes(url.hostname)
      && !url.username && !url.password && !url.port) {
      return url.href;
    }
  } catch { /* Report the same validation message for malformed links. */ }
  throw new Error("Use an HTTPS Google Drive or Google Docs sharing link, or leave the field blank.");
}
