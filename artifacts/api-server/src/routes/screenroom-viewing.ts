import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db, pool, screeningLeases, screeningViewers } from "@workspace/db";
import {
  GetScreenroomViewingResponse, StartScreenroomPlaybackBody, StartScreenroomPlaybackResponse,
  HeartbeatScreenroomPlaybackBody, HeartbeatScreenroomPlaybackResponse,
} from "@workspace/api-zod";
import { identityOf } from "../middlewares/screenroom-auth";
import { audit, getEvent, withinWindow } from "../lib/screenroom-store";
import { playbackCredentials, ProviderError } from "../lib/vdocipher";

const router: IRouter = Router();
router.get("/viewing", async (req, res): Promise<void> => {
  const identity = identityOf(req);
  const [viewer] = await db.select().from(screeningViewers).where(eq(screeningViewers.email, identity.email));
  if (!viewer || !viewer.active) {
    res.json(GetScreenroomViewingResponse.parse({
      title: "Private screening", description: "", viewerName: identity.name,
      status: "no_access", canWatch: false, message: "This account has no active invitation. Contact the organizer.",
    })); return;
  }
  const event = await getEvent();
  const canWatch = withinWindow(event) && !!viewer.videoId && viewer.videoStatus === "ready";
  const message = event.status === "closed" ? "This screening is closed." :
    event.status === "draft" ? "The organizer has not opened sample access yet." :
    event.startsAt && event.startsAt.getTime() > Date.now() ? "Your viewing window has not started yet." :
    !event.endsAt || event.endsAt.getTime() <= Date.now() ? "Your viewing window has ended." :
    viewer.videoStatus !== "ready" ? "Your personalized sample copy is not ready yet." :
    "Your invitation is ready. This build uses experimental watermarking and is for harmless sample testing only.";
  res.json(GetScreenroomViewingResponse.parse({
    title: event.title, description: event.description, viewerName: viewer.name,
    status: canWatch ? "ready" : event.status, canWatch, message,
  }));
});
router.post("/playback", async (req, res): Promise<void> => {
  StartScreenroomPlaybackBody.parse(req.body);
  const identity = identityOf(req);
  const event = await getEvent();
  if (!withinWindow(event)) { res.status(403).json({ error: "The viewing window is not open." }); return; }
  const client = await pool.connect();
  let viewer: typeof screeningViewers.$inferSelect;
  const leaseId = randomUUID();
  const sessionEndsAt = new Date(Math.min(Date.now() + 10 * 60 * 1000, event.endsAt!.getTime()));
  try {
    await client.query("BEGIN");
    const row = await client.query("SELECT * FROM screening_viewers WHERE email=$1 FOR UPDATE", [identity.email]);
    const grant = row.rows[0];
    if (!grant || !grant.active || !grant.video_id || grant.video_status !== "ready") {
      await client.query("ROLLBACK"); res.status(403).json({ error: "No ready personalized copy is authorized for this account." }); return;
    }
    const current = await client.query(
      "SELECT id FROM screening_leases WHERE viewer_id=$1 AND heartbeat_at > now() - interval '45 seconds' AND expires_at > now()", [grant.id]);
    if (current.rowCount) {
      await client.query("ROLLBACK"); res.status(409).json({ error: "Another viewing session is active. Close it and wait up to 45 seconds before trying again." }); return;
    }
    await client.query("INSERT INTO screening_leases (viewer_id,id,user_id,heartbeat_at,expires_at) VALUES ($1,$2,$3,now(),$4) ON CONFLICT (viewer_id) DO UPDATE SET id=EXCLUDED.id,user_id=EXCLUDED.user_id,heartbeat_at=now(),expires_at=EXCLUDED.expires_at",
      [grant.id, leaseId, identity.userId, sessionEndsAt]);
    await client.query("COMMIT");
    // Use the Drizzle result only after locking has established ownership.
    [viewer] = await db.select().from(screeningViewers).where(eq(screeningViewers.id, grant.id)) as [typeof screeningViewers.$inferSelect];
  } catch (err) { await client.query("ROLLBACK"); throw err; }
  finally { client.release(); }
  try {
    const credentials = await playbackCredentials(viewer.videoId!, `Viewer ${viewer.watermarkId}`, event.visibleWatermark);
    // Check revocation again after the external request, before exposing credentials.
    const [stillActive] = await db.select().from(screeningViewers).where(and(eq(screeningViewers.id, viewer.id), eq(screeningViewers.active, true)));
    const [lease] = await db.select().from(screeningLeases).where(eq(screeningLeases.id, leaseId));
    if (!stillActive || !lease || !withinWindow(await getEvent())) {
      await db.delete(screeningLeases).where(eq(screeningLeases.id, leaseId));
      res.status(403).json({ error: "Access changed while playback was being authorized." }); return;
    }
    await pool.query("UPDATE screening_viewers SET views=views+1,last_viewed_at=now() WHERE id=$1", [viewer.id]);
    await audit(`${viewer.name} received playback authorization. This does not confirm that the video was watched.`);
    res.json(StartScreenroomPlaybackResponse.parse({ ...credentials, leaseId, sessionEndsAt: sessionEndsAt.toISOString() }));
  } catch (err) {
    await db.delete(screeningLeases).where(eq(screeningLeases.id, leaseId));
    if (err instanceof ProviderError) { res.status(err.status).json({ error: err.message }); return; }
    throw err;
  }
});
router.post("/heartbeat", async (req, res): Promise<void> => {
  const { leaseId } = HeartbeatScreenroomPlaybackBody.parse(req.body);
  const identity = identityOf(req);
  if (!withinWindow(await getEvent())) { res.status(403).json({ error: "This viewing window is closed." }); return; }
  const result = await pool.query(
    `UPDATE screening_leases l SET heartbeat_at=now() FROM screening_viewers v
     WHERE l.id=$1 AND l.user_id=$2 AND v.id=l.viewer_id AND v.email=$3 AND v.active=true
     AND l.expires_at > now() AND l.heartbeat_at > now() - interval '45 seconds' RETURNING l.id`,
    [leaseId, identity.userId, identity.email]);
  if (!result.rowCount) { res.status(403).json({ error: "Your session expired or access was revoked. Start again if your invitation is still active." }); return; }
  res.json(HeartbeatScreenroomPlaybackResponse.parse({ ok: true }));
});
export default router;
