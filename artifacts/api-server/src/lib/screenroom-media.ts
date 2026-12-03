import { db, screeningJobs, screeningUploads, screeningViewers } from "@workspace/db";
import { and, eq, inArray } from "drizzle-orm";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ObjectStorageService } from "./objectStorage";
import { embedWatermark, probeVideo } from "./watermark";
import { uploadPersonalizedCopy } from "./vdocipher";
import { audit } from "./screenroom-store";
import { logger } from "./logger";

export const storage = new ObjectStorageService();
export async function downloadPrivateUpload(id: string, ownerId: string, target: string) {
  const [upload] = await db.select().from(screeningUploads).where(and(
    eq(screeningUploads.id, id), eq(screeningUploads.ownerId, ownerId),
  ));
  if (!upload || Date.now() - upload.createdAt.getTime() > 86400000) throw new Error("Upload not found or expired. Upload the sample again.");
  const file = await storage.getObjectEntityFile(upload.objectPath);
  const [metadata] = await file.getMetadata();
  const size = Number(metadata.size);
  if (!Number.isFinite(size) || size > 104857600 || size !== upload.size) throw new Error("Uploaded file size does not match the declared size or exceeds 100 MB.");
  await file.download({ destination: target });
  return upload;
}
export async function removeUpload(id: string, ownerId: string) {
  const [upload] = await db.select().from(screeningUploads).where(and(
    eq(screeningUploads.id, id), eq(screeningUploads.ownerId, ownerId),
  ));
  if (!upload) return;
  const file = await storage.getObjectEntityFile(upload.objectPath);
  await file.delete({ ignoreNotFound: true });
  await db.delete(screeningUploads).where(eq(screeningUploads.id, id));
}
export async function prepareCopies(jobId: string, uploadId: string, viewerIds: string[], ownerId: string) {
  const directory = await mkdtemp(join(tmpdir(), "screenroom-"));
  const heartbeat = setInterval(() => {
    void db.update(screeningJobs).set({ heartbeatAt: new Date() }).where(eq(screeningJobs.id, jobId))
      .catch(() => logger.warn("Preparation heartbeat could not be saved."));
  }, 15000);
  try {
    const input = join(directory, "source");
    await db.update(screeningJobs).set({ status: "processing", message: "Validating sample video." }).where(eq(screeningJobs.id, jobId));
    await downloadPrivateUpload(uploadId, ownerId, input);
    await probeVideo(input);
    for (let i = 0; i < viewerIds.length; i++) {
      const [viewer] = await db.select().from(screeningViewers).where(eq(screeningViewers.id, viewerIds[i]!));
      if (!viewer || viewer.videoId) throw new Error("A selected viewer no longer exists or already has a copy.");
      await db.update(screeningJobs).set({ message: `Embedding experimental watermark in copy ${i + 1} of ${viewerIds.length}.` }).where(eq(screeningJobs.id, jobId));
      const output = join(directory, `copy-${i}.mp4`);
      await embedWatermark(input, output, viewer.watermarkId);
      await db.update(screeningJobs).set({ message: `Uploading personalized copy ${i + 1} to VdoCipher.` }).where(eq(screeningJobs.id, jobId));
      await uploadPersonalizedCopy(output, `Screenroom sample ${viewer.watermarkId}`, async (videoId) => {
        await db.update(screeningViewers).set({ videoId, videoStatus: "uploading" }).where(eq(screeningViewers.id, viewer.id));
      });
      await db.update(screeningViewers).set({ videoStatus: "processing" }).where(eq(screeningViewers.id, viewer.id));
      await db.update(screeningJobs).set({ completed: i + 1 }).where(eq(screeningJobs.id, jobId));
      await rm(output, { force: true });
      await audit(`A personalized sample copy was uploaded for ${viewer.name}.`);
    }
    await db.update(screeningJobs).set({
      status: "completed", message: "Sample copies uploaded. Use Check connection to refresh encoding status. Watermark recovery after provider encoding is still unverified.",
    }).where(eq(screeningJobs.id, jobId));
  } catch (err) {
    logger.warn({ errorType: err instanceof Error ? err.name : "Error" }, "Sample preparation failed");
    // Never expose FFmpeg diagnostics: uploaded media can contain private metadata.
    await db.update(screeningJobs).set({
      status: "failed", message: "Preparation failed. Check file requirements, provider allowance, and reserved provider copies before retrying. Successfully uploaded copies were retained.",
    }).where(eq(screeningJobs.id, jobId));
    await audit("Sample preparation stopped before all copies were completed.");
  } finally {
    clearInterval(heartbeat);
    await db.update(screeningViewers).set({ videoStatus: "not_prepared" })
      .where(and(inArray(screeningViewers.id, viewerIds), eq(screeningViewers.videoStatus, "preparing")));
    await rm(directory, { recursive: true, force: true });
    await removeUpload(uploadId, ownerId).catch(() => logger.warn("Private source cleanup needs retry."));
  }
}
