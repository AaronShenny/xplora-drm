import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { visibleIdsFromText, matchVisibleIds, readScreenshotIds } from "./screenshot-verification";

const id = "a2b3c4d5e6f78902";
const secondId = "ffeeddccbbaa9988";
const marks = [{ watermarkId: id, viewerName: "Synthetic viewer" }, { watermarkId: secondId, viewerName: "Removed synthetic viewer" }];

test("reads only complete IDs, normalizes case, and accepts labeled spaced hex", () => {
  assert.deepEqual(visibleIdsFromText(`Viewer ${id.toUpperCase()}`), [id]);
  assert.deepEqual(visibleIdsFromText("Viewer a2b3 c4d5 e6f7 8902"), [id]);
  assert.deepEqual(visibleIdsFromText("Viewer a2b3c4d5e6f7890"), []);
});

test("matches retained IDs without naming an unknown or unmarked image", () => {
  const active = [{ watermarkId: id, active: true }];
  assert.equal(matchVisibleIds([id], marks, active).status, "matched");
  assert.equal(matchVisibleIds([secondId], marks, active).matches[0]?.active, false);
  assert.equal(matchVisibleIds([id, secondId], marks, active).status, "multiple");
  assert.equal(matchVisibleIds(["0123456789abcdef"], marks, active).status, "no_match");
  assert.equal(matchVisibleIds([], marks, active).status, "no_id");
  assert.match(matchVisibleIds([id], marks, active).warning, /not who captured it/);
});

test("local OCR produces candidates without guessing a viewer when characters are misread", { timeout: 50000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), "screenroom-ocr-test-"));
  try {
    const input = join(directory, "sample.png");
    const svg = `<svg width="1300" height="240"><rect width="100%" height="100%" fill="black"/><text x="40" y="145" fill="white" font-family="monospace" font-size="64">Viewer ${id}</text></svg>`;
    await sharp(Buffer.from(svg)).png().toFile(input);
    const ids = await readScreenshotIds(input, directory);
    assert.ok(ids.length > 0, "OCR must find an ID candidate in this clear synthetic sample");
    assert.ok(ids.every((candidate) => /^[a-f0-9]{16}$/.test(candidate)));
    const result = matchVisibleIds(ids, marks, []);
    assert.equal(result.matches.some((match) => match.watermarkId === id), ids.includes(id),
      "A misread hex character must never be silently corrected to name a viewer");
    const invalid = join(directory, "invalid");
    await writeFile(invalid, "Not a screenshot");
    await assert.rejects(() => readScreenshotIds(invalid, directory));
  } finally { await rm(directory, { recursive: true, force: true }); }
});
