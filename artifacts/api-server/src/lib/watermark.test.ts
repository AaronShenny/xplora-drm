import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { embedWatermark, extractWatermark, watermarkBits } from "./watermark";

const exec = promisify(execFile);
test("experimental watermark recovers its ID from an aligned synthetic sample", async () => {
  const directory = await mkdtemp(join(tmpdir(), "screenroom-check-"));
  try {
    const source = join(directory, "source.mp4");
    const marked = join(directory, "marked.mp4");
    const id = "6af390c58e124db7";
    await exec("ffmpeg", ["-nostdin", "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=720x480:rate=12", "-t", "4", "-c:v", "libx264", "-pix_fmt", "yuv420p", source], { timeout: 30000 });
    await embedWatermark(source, marked, id);
    const result = await extractWatermark(source, marked);
    const agreement = result.bits.filter((bit, i) => bit === watermarkBits(id)[i]).length / 64;
    assert.ok(agreement >= 0.94, `Aligned synthetic bit agreement was ${agreement}`);
    assert.ok(result.meanSignal > 0.4);
    assert.equal(watermarkBits(id).length, 64);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
