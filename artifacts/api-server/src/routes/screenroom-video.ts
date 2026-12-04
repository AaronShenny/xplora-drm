import { Router, type IRouter } from "express";
import { randomUUID } from "node:crypto";
import { db, pool, screeningEvents } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  SelectScreenroomVideoBody, SelectScreenroomVideoResponse,
  UploadScreenroomVideoBody, UploadScreenroomVideoResponse,
} from "@workspace/api-zod";
import { identityOf, screenroomAdmin } from "../middlewares/screenroom-auth";
import { audit, getEvent, recoverInterruptedJobs } from "../lib/screenroom-store";
import { findProviderVideo, ProviderError, refreshProvider } from "../lib/vdocipher";
import { prepareSharedVideo } from "../lib/screenroom-media";

const router: IRouter = Router();
router.use("/video", screenroomAdmin);

router.put("/video", async (req, res): Promise<void> => {
  const { videoId } = SelectScreenroomVideoBody.parse(req.body);
  let video;
  try { video = await findProviderVideo(videoId); }
  catch (err) {
    if (err instanceof ProviderError) { res.status(err.status).json({ error: err.message }); return; }
    throw err;
  }
  await getEvent();
  await recoverInterruptedJobs();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT id FROM screening_events WHERE id='event' FOR UPDATE");
    const running = await client.query("SELECT id FROM screening_jobs WHERE status IN ('queued','processing')");
    if (running.rowCount) {
      await client.query("ROLLBACK"); res.status(409).json({ error: "Wait for the current upload to finish before selecting a video." }); return;
    }
    await client.query("UPDATE screening_events SET video_id=$1,video_status=$2,status='draft',visible_watermark=true WHERE id='event'", [video.id, video.status]);
    await client.query("DELETE FROM screening_leases");
    await client.query("COMMIT");
  } catch (err) { await client.query("ROLLBACK"); throw err; }
  finally { client.release(); }
  const [event] = await db.select().from(screeningEvents).where(eq(screeningEvents.id, "event"));
  await audit("Selected an existing VdoCipher video for active viewers. Current sessions were reset; no additional provider copy was created.");
  res.json(SelectScreenroomVideoResponse.parse(JSON.parse(JSON.stringify(event))));
});

router.post("/video", async (req, res): Promise<void> => {
  const { uploadId } = UploadScreenroomVideoBody.parse(req.body);
  const identity = identityOf(req);
  await getEvent();
  await recoverInterruptedJobs();
  const provider = await refreshProvider(true);
  if (!provider.connected) { res.status(503).json({ error: provider.message }); return; }
  const client = await pool.connect();
  const jobId = randomUUID();
  let job;
  try {
    await client.query("BEGIN");
    await client.query("SELECT id FROM screening_events WHERE id='event' FOR UPDATE");
    const running = await client.query("SELECT id FROM screening_jobs WHERE status IN ('queued','processing')");
    if (running.rowCount) {
      await client.query("ROLLBACK"); res.status(409).json({ error: "Wait for the current upload to finish." }); return;
    }
    const assigned = await client.query(`SELECT count(DISTINCT video_id)::int AS count FROM (
      SELECT video_id FROM screening_events UNION ALL SELECT video_id FROM screening_viewers
    ) videos WHERE video_id IS NOT NULL`);
    if (Math.max(provider.videoCount, assigned.rows[0].count) >= 4) {
      await client.query("ROLLBACK"); res.status(409).json({ error: "The four-video trial safety limit is reached. Select an existing video instead. This is a video limit, not a viewer limit." }); return;
    }
    const claimed = await client.query(
      "UPDATE screening_uploads SET status='processing' WHERE id=$1 AND owner_id=$2 AND purpose='video' AND status='reserved' AND created_at > now() - interval '24 hours' RETURNING id",
      [uploadId, identity.userId],
    );
    if (!claimed.rowCount) {
      await client.query("ROLLBACK"); res.status(409).json({ error: "Source upload is unavailable, expired, or already being processed." }); return;
    }
    const result = await client.query(
      "INSERT INTO screening_jobs (id,status,completed,total,message,viewer_ids) VALUES ($1,'queued',0,1,'Uploading one shared video.','[]'::jsonb) RETURNING *", [jobId],
    );
    await client.query("UPDATE screening_events SET status='draft',video_status='uploading',visible_watermark=true WHERE id='event'");
    await client.query("DELETE FROM screening_leases");
    await client.query("COMMIT");
    const row = result.rows[0];
    job = { id: row.id, status: row.status, completed: row.completed, total: row.total, message: row.message, createdAt: row.created_at.toISOString() };
  } catch (err) { await client.query("ROLLBACK"); throw err; }
  finally { client.release(); }
  res.status(202).json(UploadScreenroomVideoResponse.parse(job));
  void prepareSharedVideo(jobId, uploadId, identity.userId).catch(() => {
    req.log.error("Shared video processing could not finish cleanup. Inspect upload status.");
  });
});
export default router;
