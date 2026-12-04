import { Router, type IRouter } from "express";
import { db, pool, screeningMarks, screeningViewers } from "@workspace/db";
import { VerifyScreenroomScreenshotBody, VerifyScreenroomScreenshotResponse } from "@workspace/api-zod";
import { identityOf, screenroomAdmin } from "../middlewares/screenroom-auth";
import { downloadPrivateUpload, removeUpload } from "../lib/screenroom-media";
import { matchVisibleIds, readScreenshotIds } from "../lib/screenshot-verification";
import { audit } from "../lib/screenroom-store";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const router: IRouter = Router();
let processing = false;
router.post("/verification", screenroomAdmin, async (req, res): Promise<void> => {
  const input = VerifyScreenroomScreenshotBody.parse(req.body);
  if (!!input.uploadId === !!input.watermarkId) {
    res.status(400).json({ error: "Provide either one screenshot upload or one visible viewer ID." }); return;
  }
  const identity = identityOf(req);
  let directory: string | undefined;
  let claimed = false;
  let acquired = false;
  try {
    let ids: string[];
    if (input.watermarkId) {
      ids = [input.watermarkId.toLowerCase()];
    } else {
      if (processing) { res.status(409).json({ error: "Another screenshot is being processed. Try again shortly." }); return; }
      processing = true;
      acquired = true;
      const result = await pool.query(
        `UPDATE screening_uploads SET status='processing'
         WHERE id=$1 AND owner_id=$2 AND purpose='screenshot' AND status='reserved'
         AND size <= 10485760 AND created_at > now() - interval '24 hours' RETURNING id`,
        [input.uploadId, identity.userId],
      );
      if (!result.rowCount) {
        res.status(409).json({ error: "Screenshot upload is unavailable, expired, already processed, or belongs to another account." }); return;
      }
      claimed = true;
      directory = await mkdtemp(join(tmpdir(), "screenroom-verify-"));
      const path = join(directory, "screenshot");
      await downloadPrivateUpload(input.uploadId!, identity.userId, path, { purpose: "screenshot", maxBytes: 10485760 });
      ids = await readScreenshotIds(path, directory);
    }
    const [marks, viewers] = await Promise.all([
      db.select().from(screeningMarks),
      db.select({ watermarkId: screeningViewers.watermarkId, active: screeningViewers.active }).from(screeningViewers),
    ]);
    const result = matchVisibleIds(ids, marks, viewers);
    await audit(`Visible viewer ID verification returned ${result.status}. This is not proof of who captured an image.`);
    res.json(VerifyScreenroomScreenshotResponse.parse(result));
  } catch (_err) {
    res.status(422).json({ error: "Could not read this screenshot. Use a static PNG, JPEG or WebP under 10 MB and 20 megapixels, or enter the visible 16-character viewer ID manually." });
  } finally {
    if (directory) await rm(directory, { recursive: true, force: true }).catch(() => req.log.warn("Screenshot temporary-file cleanup needs retry."));
    if (claimed) await removeUpload(input.uploadId!, identity.userId).catch(() => req.log.warn("Private screenshot cleanup needs retry."));
    if (acquired) processing = false;
  }
});
export default router;
