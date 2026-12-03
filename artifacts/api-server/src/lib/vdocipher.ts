import { z } from "zod";
import { db, screeningEvents, screeningViewers } from "@workspace/db";
import { eq } from "drizzle-orm";
import { openAsBlob } from "node:fs";

const apiRoot = "https://dev.vdocipher.com/api";
export class ProviderError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export async function vdoRequest(path: string, method = "GET", body?: unknown) {
  const secret = process.env.VDOCIPHER_API_SECRET;
  if (!secret) throw new ProviderError(503, "VdoCipher is not configured.");
  const response = await fetch(`${apiRoot}${path}`, {
    method,
    headers: { Authorization: `Apisecret ${secret}`, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(25000),
    redirect: "error",
  });
  if (!response.ok) {
    throw new ProviderError(502, response.status === 401 || response.status === 403
      ? "VdoCipher rejected the connection. Check API permissions and the saved API secret."
      : response.status === 429 ? "VdoCipher rate limit reached. Wait before retrying."
        : "VdoCipher could not complete this request. Check your trial allowance and provider dashboard.");
  }
  return response.json() as Promise<unknown>;
}
const listingSchema = z.object({ count: z.number().int().nonnegative(), rows: z.array(z.object({ id: z.string(), status: z.string() })) });
export let providerStatus = {
  configured: !!process.env.VDOCIPHER_API_SECRET, connected: false, videoCount: 0,
  message: "Connection has not been checked. The published free trial allows four videos and excludes FairPlay DRM.",
};
let checkedAt = 0;
export async function refreshProvider(force = false) {
  if (!force && checkedAt && Date.now() - checkedAt < 20 * 60 * 1000) return providerStatus;
  if (force && Date.now() - checkedAt < 30000) return providerStatus;
  checkedAt = Date.now();
  try {
    const data = listingSchema.parse(await vdoRequest("/videos?limit=40&page=1"));
    for (const video of data.rows) {
      await db.update(screeningViewers).set({ videoStatus: video.status }).where(eq(screeningViewers.videoId, video.id));
      await db.update(screeningEvents).set({ videoStatus: video.status }).where(eq(screeningEvents.videoId, video.id));
    }
    const [event] = await db.select().from(screeningEvents).where(eq(screeningEvents.id, "event"));
    if (event?.videoId && data.count <= data.rows.length && !data.rows.some((v) => v.id === event.videoId)) {
      await db.update(screeningEvents).set({ videoStatus: "unavailable" }).where(eq(screeningEvents.videoId, event.videoId));
    }
    providerStatus = { configured: true, connected: true, videoCount: data.count, message: `Connected to VdoCipher. ${data.count} video(s) in the account. Trial limit: four total; FairPlay is excluded from the published trial.` };
  } catch (err) {
    providerStatus = { ...providerStatus, configured: !!process.env.VDOCIPHER_API_SECRET, connected: false,
      message: err instanceof ProviderError ? err.message : "Connection check failed. Retry later or check your provider dashboard." };
  }
  return providerStatus;
}
const uploadPolicySchema = z.object({
  videoId: z.string().min(1),
  clientPayload: z.object({
    uploadLink: z.string().url(), policy: z.string(), key: z.string(),
    "x-amz-signature": z.string(), "x-amz-algorithm": z.string(),
    "x-amz-date": z.string(), "x-amz-credential": z.string(),
  }),
});
export async function findProviderVideo(videoId: string) {
  const data = listingSchema.parse(await vdoRequest("/videos?limit=40&page=1"));
  const video = data.rows.find((row) => row.id === videoId);
  if (!video) throw new ProviderError(404, "This video was not found in the connected VdoCipher account.");
  return video;
}
export async function uploadVideo(path: string, title: string, onReserved: (id: string) => Promise<void>) {
  const policy = uploadPolicySchema.parse(await vdoRequest(`/videos?title=${encodeURIComponent(title)}`, "PUT"));
  // Persist the reservation before transfer; failed transfers still consume provider capacity.
  await onReserved(policy.videoId);
  providerStatus = { ...providerStatus, videoCount: providerStatus.videoCount + 1 };
  const url = new URL(policy.clientPayload.uploadLink);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".amazonaws.com")) throw new Error("Unexpected provider upload destination");
  const form = new FormData();
  for (const [key, value] of Object.entries(policy.clientPayload)) {
    if (key !== "uploadLink") form.append(key, value);
  }
  form.append("success_action_status", "201");
  form.append("success_action_redirect", "");
  form.append("file", await openAsBlob(path, { type: "application/octet-stream" }), "screening-video");
  const response = await fetch(url, { method: "POST", body: form, signal: AbortSignal.timeout(180000), redirect: "error" });
  if (!response.ok) throw new ProviderError(502, "Upload to VdoCipher failed; reserved provider copy was retained for inspection.");
  return policy.videoId;
}
export async function playbackCredentials(videoId: string, label: string) {
  const body: Record<string, unknown> = { ttl: 60, annotate: JSON.stringify([{
    type: "rtext", text: label, alpha: "0.6", color: "0xFFFFFF", size: "14",
    interval: "3000", skip: "1000",
  }]) };
  return z.object({ otp: z.string(), playbackInfo: z.string() })
    .parse(await vdoRequest(`/videos/${encodeURIComponent(videoId)}/otp`, "POST", body));
}
