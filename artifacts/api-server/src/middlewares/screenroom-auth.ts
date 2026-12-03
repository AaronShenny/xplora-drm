import { clerkClient, getAuth } from "@clerk/express";
import type { Request, RequestHandler } from "express";

export type ScreenroomIdentity = { userId: string; email: string; name: string; role: "admin" | "viewer" };
const identities = new WeakMap<Request, ScreenroomIdentity>();
export const identityOf = (req: Request) => {
  const value = identities.get(req);
  if (!value) throw new Error("Authentication required");
  return value;
};
export async function resolveIdentity(req: Request): Promise<ScreenroomIdentity | null> {
  const userId = getAuth(req).userId;
  if (!userId) return null;
  const user = await clerkClient.users.getUser(userId);
  const primary = user.emailAddresses.find((email) =>
    email.id === user.primaryEmailAddressId && email.verification?.status === "verified");
  // Never authorize against an unverified or caller-supplied email.
  const email = primary?.emailAddress.toLowerCase() ?? "";
  const owner = process.env.SCREENROOM_ADMIN_EMAIL?.trim().toLowerCase();
  const identity: ScreenroomIdentity = {
    userId, email, name: user.firstName || user.username || "Viewer",
    role: owner && email === owner ? "admin" : "viewer",
  };
  identities.set(req, identity);
  return identity;
}
export const screenroomAuth: RequestHandler = async (req, res, next) => {
  const identity = await resolveIdentity(req);
  if (!identity) { res.status(401).json({ error: "Sign in to continue." }); return; }
  if (!identity.email) { res.status(403).json({ error: "Verify your primary email before accessing this screening." }); return; }
  res.setHeader("Cache-Control", "no-store");
  next();
};
export const screenroomAdmin: RequestHandler = (req, res, next) => {
  if (identityOf(req).role !== "admin") { res.status(403).json({ error: "Organizer access only." }); return; }
  next();
};
export const sameOrigin: RequestHandler = (req, res, next) => {
  if (req.method === "GET" || req.method === "HEAD") { next(); return; }
  const origin = req.get("origin");
  const host = (req.get("x-forwarded-host") || req.get("host") || "").split(",")[0]?.trim();
  // Mutations originate in our browser app; absence is rejected too.
  if (!origin || !host || new URL(origin).host !== host) {
    res.status(403).json({ error: "This action must originate from the screening site." }); return;
  }
  next();
};
