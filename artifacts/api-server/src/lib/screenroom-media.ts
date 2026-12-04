import { db, screeningEvents, screeningJobs, screeningUploads } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createWriteStream } from "node:fs";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { ObjectStorageService } from "./objectStorage";
import { probeVideo } from "./watermark";
import { uploadVideo } from "./vdocipher";
import { audit } from "./screenroom-store";
import { logger } from "./logger";

export const storage = new ObjectStorageService();
export async function downloadPrivateUpload(id: string, ownerId: string, target: string, options: {
  purpose?: "video" | "screenshot"; maxBytes?: number;
} = {}) {
  const [upload] = await db.select().from(screeningUploads).where(and(
    eq(screeningUploads.id, id), eq(screeningUploads.ownerId, ownerId),
  ));
  if (!upload || upload.purpose !== (options.purpose ?? "video") || Date.now() - upload.createdAt.getTime() > 86400000) {
    throw new Error("Upload not found, expired, or reserved for a different purpose.");
  }
  const response = await fetch(await storage.getObjectEntitySignedURL(upload.objectPath, "GET"), {
    signal: AbortSignal.timeout(180000), redirect: "error",
  });
  if (!response.ok || !response.body) throw new Error("Private source could not be downloaded.");
  const size = Number(response.headers.get("content-length"));
  if (!Number.isFinite(size) || size > (options.maxBytes ?? 104857600) || size !== upload.size) {
    await response.body.cancel();
    throw new Error("Uploaded file size does not match its declaration or exceeds the allowed limit.");
  }
  let received = 0;
  const bounded = new Transform({
    transform(chunk, _encoding, callback) {
      received += chunk.length;
      callback(received > upload.size ? new Error("Private source exceeded its declared size.") : null, chunk);
    },
  });
  await pipeline(Readable.fromWeb(response.body as import("node:stream/web").ReadableStream), bounded, createWriteStream(target));
  if (received !== upload.size) throw new Error("Private source download was incomplete.");
  return upload;
}
export async function removeUpload(id: string, ownerId: string) {
  const [upload] = await db.select().from(screeningUploads).where(and(
    eq(screeningUploads.id, id), eq(screeningUploads.ownerId, ownerId),
  ));
  if (!upload) return;
  const response = await fetch(await storage.getObjectEntitySignedURL(upload.objectPath, "DELETE"), {
    method: "DELETE", signal: AbortSignal.timeout(30000), redirect: "error",
  });
  if (!response.ok && response.status !== 404) throw new Error("Private source cleanup could not finish.");
  await db.delete(screeningUploads).where(eq(screeningUploads.id, id));
}
export async function prepareSharedVideo(jobId: string, uploadId: string, ownerId: string) {
  const directory = await mkdtemp(join(tmpdir(), "screenroom-"));
  const heartbeat = setInterval(() => {
    void db.update(screeningJobs).set({ heartbeatAt: new Date() }).where(eq(screeningJobs.id, jobId))
      .catch(() => logger.warn("Preparation heartbeat could not be saved."));
  }, 15000);
  try {
    const input = join(directory, "source");
    await db.update(screeningJobs).set({ status: "processing", message: "Validating the shared video." }).where(eq(screeningJobs.id, jobId));
    await downloadPrivateUpload(uploadId, ownerId, input);
    await probeVideo(input);
    await db.update(screeningJobs).set({ message: "Uploading one shared video to VdoCipher." }).where(eq(screeningJobs.id, jobId));
    await uploadVideo(input, "Screenroom private screening", async (videoId) => {
      await db.update(screeningEvents).set({ videoId, videoStatus: "uploading", visibleWatermark: true }).where(eq(screeningEvents.id, "event"));
    });
    await db.update(screeningEvents).set({ videoStatus: "processing" }).where(eq(screeningEvents.id, "event"));
    await db.update(screeningJobs).set({
      status: "completed", completed: 1, message: "Shared video uploaded. Sync VdoCipher to check encoding readiness. Active viewers can play when ready.",
    }).where(eq(screeningJobs.id, jobId));
    await audit("One shared video was uploaded for all authorized viewers. Visible viewer watermarks are applied at playback.");
  } catch (err) {
    logger.warn({ errorType: err instanceof Error ? err.name : "Error" }, "Shared video upload failed");
    // Never expose FFmpeg diagnostics: uploaded media can contain private metadata.
    await db.update(screeningJobs).set({
      status: "failed", message: "Upload failed. Check file requirements and VdoCipher capacity before retrying. Reserved provider videos were retained.",
    }).where(eq(screeningJobs.id, jobId));
    await db.update(screeningEvents).set({ videoStatus: "upload_failed", status: "draft" }).where(eq(screeningEvents.id, "event"));
    await audit("The shared video upload failed. Playback is unavailable until a ready video is selected.");
  } finally {
    clearInterval(heartbeat);
    await rm(directory, { recursive: true, force: true });
    await removeUpload(uploadId, ownerId).catch(() => logger.warn("Private source cleanup needs retry."));
  }
}
