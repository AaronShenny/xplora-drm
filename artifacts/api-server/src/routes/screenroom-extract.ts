import { Router, type IRouter } from "express";
import { db, screeningMarks } from "@workspace/db";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { ExtractScreenroomWatermarkBody, ExtractScreenroomWatermarkResponse } from "@workspace/api-zod";
import { identityOf, screenroomAdmin } from "../middlewares/screenroom-auth";
import { downloadPrivateUpload, removeUpload } from "../lib/screenroom-media";
import { extractWatermark, watermarkBits } from "../lib/watermark";
import { audit } from "../lib/screenroom-store";

const router: IRouter = Router();
let extracting = false;
router.post("/extract", screenroomAdmin, async (req, res): Promise<void> => {
  const input = ExtractScreenroomWatermarkBody.parse(req.body);
  if (input.candidateUploadId === input.referenceUploadId) { res.status(400).json({ error: "Choose separate original and candidate uploads." }); return; }
  if (extracting) { res.status(409).json({ error: "Another extraction is already running." }); return; }
  const identity = identityOf(req);
  const directory = await mkdtemp(join(tmpdir(), "screenroom-lab-"));
  extracting = true;
  try {
    const reference = join(directory, "reference");
    const candidate = join(directory, "candidate");
    await downloadPrivateUpload(input.referenceUploadId, identity.userId, reference);
    await downloadPrivateUpload(input.candidateUploadId, identity.userId, candidate);
    const result = await extractWatermark(reference, candidate);
    const viewers = await db.select().from(screeningMarks);
    const ranked = viewers.map((viewer) => ({
      viewer, score: watermarkBits(viewer.watermarkId).filter((bit, index) => bit === result.bits[index]).length / 64,
    })).sort((a, b) => b.score - a.score);
    const best = ranked[0];
    const match = best && result.meanSignal > 0.4 && best.score >= 0.94 &&
      best.score - (ranked[1]?.score ?? 0) >= 0.12 ? best : null;
    await audit("Ran an experimental reference-assisted sample watermark comparison.");
    res.json(ExtractScreenroomWatermarkResponse.parse({
      candidateId: result.id, matchedViewerName: match?.viewer.viewerName ?? null,
      confidence: best?.score ?? 0,
      warning: "Experimental bit agreement, not statistical confidence or forensic proof. Requires the exact original and aligned footage. Encoding, recording, crop, color changes or overlays can destroy the signal or cause false matches. Never accuse a person based on this result.",
    }));
  } catch (_err) {
    res.status(422).json({ error: "Could not compare these samples. Use valid, aligned videos between two seconds and five minutes, at most 1080p and 100 MB each." });
  } finally {
    extracting = false;
    await rm(directory, { recursive: true, force: true });
    await Promise.allSettled([
      removeUpload(input.referenceUploadId, identity.userId), removeUpload(input.candidateUploadId, identity.userId),
    ]);
  }
});
export default router;
