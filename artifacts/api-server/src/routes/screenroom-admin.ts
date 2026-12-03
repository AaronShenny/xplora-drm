import { Router, type IRouter } from "express";
import { randomBytes, randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { db, pool, screeningEvents, screeningJobs, screeningUploads, screeningViewers, screeningLeases, screeningMarks } from "@workspace/db";
import {
  GetScreenroomAdminResponse, UpdateScreenroomEventBody, UpdateScreenroomEventResponse,
  CreateScreenroomViewerBody, CreateScreenroomViewerResponse, UpdateScreenroomViewerBody,
  UpdateScreenroomViewerResponse, RequestScreenroomUploadBody, RequestScreenroomUploadResponse,
  PrepareScreenroomCopiesBody, PrepareScreenroomCopiesResponse, CheckScreenroomProviderResponse,
  UpdateScreenroomViewerParams, DeleteScreenroomViewerParams,
} from "@workspace/api-zod";
import { identityOf, screenroomAdmin } from "../middlewares/screenroom-auth";
import { audit, dashboardData, recoverInterruptedJobs } from "../lib/screenroom-store";
import { providerStatus, refreshProvider } from "../lib/vdocipher";
import { prepareCopies, storage, removeUpload } from "../lib/screenroom-media";

const router: IRouter = Router();
router.use(["/admin", "/event", "/viewers", "/provider", "/uploads", "/prepare"], screenroomAdmin);
const normalized = (value: unknown) => JSON.parse(JSON.stringify(value));
router.get("/admin", async (_req, res): Promise<void> => {
  const data = await dashboardData();
  res.json(GetScreenroomAdminResponse.parse(normalized({
    ...data, provider: providerStatus, trialCopyLimit: 4,
    watermarkStatus: "Experimental — reference-assisted extraction only. Not validated against VdoCipher transcoding, screen recordings, cropping or collusion. Use harmless samples only.",
  })));
});
router.patch("/event", async (req, res): Promise<void> => {
  const input = UpdateScreenroomEventBody.parse(req.body);
  const startsAt = input.startsAt ? new Date(input.startsAt) : null;
  const endsAt = input.endsAt ? new Date(input.endsAt) : null;
  if ((startsAt && endsAt && startsAt >= endsAt) || (input.status === "open" && (!endsAt || endsAt.getTime() <= Date.now()))) {
    res.status(400).json({ error: "Set a future closing time and a valid viewing window before opening sample access." }); return;
  }
  if (input.status === "open") {
    const ready = await db.select().from(screeningViewers).where(and(eq(screeningViewers.active, true), eq(screeningViewers.videoStatus, "ready"))).limit(1);
    if (!ready.length) { res.status(409).json({ error: "Prepare at least one sample copy and confirm VdoCipher reports it ready before opening access." }); return; }
  }
  const [event] = await db.update(screeningEvents).set({ ...input, startsAt, endsAt }).where(eq(screeningEvents.id, "event")).returning();
  if (input.status !== "open") await db.delete(screeningLeases);
  await audit(`Screening settings updated. Sample access is ${input.status}.`);
  res.json(UpdateScreenroomEventResponse.parse(normalized(event)));
});
router.post("/viewers", async (req, res): Promise<void> => {
  const input = CreateScreenroomViewerBody.parse(req.body);
  const viewers = await db.select({ id: screeningViewers.id }).from(screeningViewers);
  if (viewers.length >= 10) { res.status(409).json({ error: "This event is limited to ten viewer records." }); return; }
  try {
    const viewer = await db.transaction(async (tx) => {
      const [record] = await tx.insert(screeningViewers).values({
        id: randomUUID(), name: input.name.trim(), email: input.email.trim().toLowerCase(), watermarkId: randomBytes(8).toString("hex"),
      }).returning();
      await tx.insert(screeningMarks).values({ watermarkId: record!.watermarkId, viewerName: record!.name });
      return record!;
    });
    await audit(`Viewer access added for ${viewer!.name}. Share the viewing link manually; no invitation email was sent.`);
    res.status(201).json(CreateScreenroomViewerResponse.parse(normalized(viewer)));
  } catch (err) {
    if ((err as { cause?: { code?: string } }).cause?.code === "23505") {
      res.status(409).json({ error: "A viewer with that email already exists." }); return;
    }
    throw err;
  }
});
router.patch("/viewers/:id", async (req, res): Promise<void> => {
  const { id } = UpdateScreenroomViewerParams.parse(req.params);
  const input = UpdateScreenroomViewerBody.parse(req.body);
  const [viewer] = await db.update(screeningViewers).set(input).where(eq(screeningViewers.id, id)).returning();
  if (!viewer) { res.status(404).json({ error: "Viewer not found." }); return; }
  if (!input.active) await db.delete(screeningLeases).where(eq(screeningLeases.viewerId, id));
  await audit(`${viewer.name}'s access was ${input.active ? "restored" : "revoked"}. Existing provider licenses may remain valid.`);
  res.json(UpdateScreenroomViewerResponse.parse(normalized(viewer)));
});
router.delete("/viewers/:id", async (req, res): Promise<void> => {
  const { id } = DeleteScreenroomViewerParams.parse(req.params);
  const running = await db.select().from(screeningJobs).where(inArray(screeningJobs.status, ["queued", "processing"]));
  if (running.some((job) => job.viewerIds.includes(id))) { res.status(409).json({ error: "Wait for this viewer's preparation job to finish before removing access." }); return; }
  const [viewer] = await db.delete(screeningViewers).where(eq(screeningViewers.id, id)).returning();
  if (!viewer) { res.status(404).json({ error: "Viewer not found." }); return; }
  await db.delete(screeningLeases).where(eq(screeningLeases.viewerId, id));
  await audit(`Removed ${viewer.name}'s access. ${viewer.videoId ? `Provider copy ${viewer.videoId} was retained; delete it in VdoCipher if needed.` : "No provider copy was assigned."}`);
  res.status(204).end();
});
router.post("/provider", async (_req, res): Promise<void> => {
  res.json(CheckScreenroomProviderResponse.parse(await refreshProvider(true)));
});
router.post("/uploads", async (req, res): Promise<void> => {
  const input = RequestScreenroomUploadBody.parse(req.body);
  const identity = identityOf(req);
  // Bound unused tickets as well as media size.
  const pending = await db.select().from(screeningUploads).where(eq(screeningUploads.ownerId, identity.userId));
  const recent = pending.filter((upload) => Date.now() - upload.createdAt.getTime() < 86400000);
  for (const old of pending.filter((upload) => Date.now() - upload.createdAt.getTime() >= 86400000)) {
    await removeUpload(old.id, identity.userId).catch(() => req.log.warn("Expired private upload cleanup needs retry."));
  }
  if (recent.length >= 6) { res.status(429).json({ error: "Six private upload slots are already reserved. Finish processing or allow unused slots to expire after 24 hours." }); return; }
  const uploadURL = await storage.getObjectEntityUploadURL();
  const objectPath = storage.normalizeObjectEntityPath(uploadURL);
  const id = randomUUID();
  await db.insert(screeningUploads).values({ id, objectPath, ownerId: identity.userId, size: input.size, status: "reserved" });
  // Object bytes stay private: no download/serving route is exposed.
  res.json(RequestScreenroomUploadResponse.parse({ id, uploadURL }));
});
router.post("/prepare", async (req, res): Promise<void> => {
  const input = PrepareScreenroomCopiesBody.parse(req.body);
  const ids = [...new Set(input.viewerIds)];
  if (ids.length !== input.viewerIds.length) { res.status(400).json({ error: "Choose each viewer only once." }); return; }
  const identity = identityOf(req);
  await recoverInterruptedJobs();
  const [upload] = await db.select().from(screeningUploads).where(and(
    eq(screeningUploads.id, input.uploadId), eq(screeningUploads.ownerId, identity.userId),
  ));
  if (!upload || upload.status !== "reserved") { res.status(404).json({ error: "Available source upload not found." }); return; }
  const status = await refreshProvider();
  if (!status.connected) { res.status(503).json({ error: status.message }); return; }
  const client = await pool.connect();
  let job;
  try {
    await client.query("BEGIN");
    // Serializes reservation checks across workers; never bypass the four-copy budget.
    await client.query("SELECT id FROM screening_events WHERE id = 'event' FOR UPDATE");
    const running = await client.query("SELECT id FROM screening_jobs WHERE status IN ('queued','processing')");
    if (running.rows.length) { await client.query("ROLLBACK"); res.status(409).json({ error: "Wait for the current preparation job to finish." }); return; }
    const selected = await client.query("SELECT id,video_id,active FROM screening_viewers WHERE id = ANY($1::text[])", [ids]);
    if (selected.rows.length !== ids.length || selected.rows.some((viewer) => viewer.video_id || !viewer.active)) {
      await client.query("ROLLBACK"); res.status(409).json({ error: "Choose active viewers without an existing personalized copy." }); return;
    }
    const assigned = await client.query("SELECT count(*)::int AS count FROM screening_viewers WHERE video_id IS NOT NULL");
    if (Math.max(status.videoCount, Number(assigned.rows[0].count)) + ids.length > 4) {
      await client.query("ROLLBACK"); res.status(409).json({ error: "This would exceed the four-video free-trial safety limit. No paid plan or larger trial has been approved." }); return;
    }
    const claimed = await client.query("UPDATE screening_uploads SET status='processing' WHERE id=$1 AND owner_id=$2 AND status='reserved' RETURNING id", [input.uploadId, identity.userId]);
    if (!claimed.rowCount) { await client.query("ROLLBACK"); res.status(409).json({ error: "This source is already being processed." }); return; }
    const id = randomUUID();
    const result = await client.query("INSERT INTO screening_jobs (id,status,completed,total,message,viewer_ids) VALUES ($1,'queued',0,$2,'Preparing harmless sample copies.',$3) RETURNING *", [id, ids.length, JSON.stringify(ids)]);
    await client.query("UPDATE screening_viewers SET video_status='preparing' WHERE id = ANY($1::text[])", [ids]);
    await client.query("COMMIT");
    const row = result.rows[0];
    job = { id: row.id, status: row.status, completed: row.completed, total: row.total, message: row.message, createdAt: row.created_at.toISOString() };
  } catch (err) { await client.query("ROLLBACK"); throw err; }
  finally { client.release(); }
  res.status(202).json(PrepareScreenroomCopiesResponse.parse(job));
  void prepareCopies(job.id, input.uploadId, ids, identity.userId).catch(() => {
    req.log.error("Background preparation could not finish cleanup. Inspect preparation status.");
  });
});
export default router;
