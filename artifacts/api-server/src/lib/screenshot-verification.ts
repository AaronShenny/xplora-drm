import sharp from "sharp";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";

const exec = promisify(execFile);
export const verificationWarning =
  "A match identifies the viewer ID visible in this image, not who captured it. Text recognition can misread characters; compare the detected ID with the image. Images and visible IDs can be edited or spoofed. An absent, cropped or unreadable watermark cannot be traced. Do not accuse anyone based on this result alone.";

export function visibleIdsFromText(text: string) {
  const ids = new Set<string>();
  for (const match of text.matchAll(/\b[a-f0-9]{16}\b/gi)) ids.add(match[0].toLowerCase());
  for (const match of text.matchAll(/\bviewer\s*[:#-]?\s*((?:[a-f0-9][\s:-]*){16})(?![a-f0-9])/gi)) {
    const id = match[1]!.replace(/[^a-f0-9]/gi, "").toLowerCase();
    if (id.length === 16) ids.add(id);
  }
  return [...ids].slice(0, 20);
}

export function matchVisibleIds(
  ids: string[],
  marks: { watermarkId: string; viewerName: string }[],
  viewers: { watermarkId: string; active: boolean }[],
) {
  const detectedIds = [...new Set(ids.map((id) => id.toLowerCase()))].filter((id) => /^[a-f0-9]{16}$/.test(id)).slice(0, 20);
  const matches = marks.filter((mark) => detectedIds.includes(mark.watermarkId)).map((mark) => ({
    watermarkId: mark.watermarkId, viewerName: mark.viewerName,
    active: viewers.some((viewer) => viewer.watermarkId === mark.watermarkId && viewer.active),
  }));
  return {
    status: matches.length > 1 ? "multiple" as const : matches.length === 1 ? "matched" as const :
      detectedIds.length ? "no_match" as const : "no_id" as const,
    detectedIds, matches, warning: verificationWarning,
  };
}

export async function readScreenshotIds(input: string, directory: string) {
  const image = sharp(input, { limitInputPixels: 20_000_000, sequentialRead: true });
  const metadata = await image.metadata();
  if (!["png", "jpeg", "webp"].includes(metadata.format ?? "") || (metadata.pages ?? 1) !== 1 ||
    !metadata.width || !metadata.height || metadata.width * metadata.height > 20_000_000) {
    throw new Error("Use a static PNG, JPEG or WebP screenshot up to 20 megapixels.");
  }
  const resized = image.rotate().resize({
    width: Math.min(3000, Math.max(1200, metadata.width)), height: 3000, fit: "inside",
  }).grayscale().normalise();
  const ids = new Set<string>();
  for (const invert of [false, true]) {
    const path = join(directory, invert ? "ocr-inverted.png" : "ocr.png");
    const processed = resized.clone();
    if (invert) processed.negate();
    await processed.png().toFile(path);
    const { stdout } = await exec("tesseract", [path, "stdout", "-l", "eng", "--psm", "11", "--dpi", "150"], {
      timeout: 20000, maxBuffer: 256 * 1024,
      env: { ...process.env, OMP_THREAD_LIMIT: "2" },
    });
    // Do not return/log OCR text; it can contain private material beyond the watermark.
    for (const id of visibleIdsFromText(stdout)) ids.add(id);
    if (ids.size) break;
  }
  return [...ids].slice(0, 20);
}
