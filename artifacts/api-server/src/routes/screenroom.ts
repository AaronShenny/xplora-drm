import { Router, type IRouter } from "express";
import { ZodError } from "zod";
import { GetScreenroomIdentityResponse } from "@workspace/api-zod";
import { resolveIdentity, sameOrigin, screenroomAuth } from "../middlewares/screenroom-auth";
import admin from "./screenroom-admin";
import viewing from "./screenroom-viewing";
import extract from "./screenroom-extract";
import video from "./screenroom-video";
import verification from "./screenroom-verification";

const router: IRouter = Router();
router.use((_req, res, next) => { res.setHeader("Cache-Control", "no-store"); res.setHeader("Referrer-Policy", "no-referrer"); next(); });
router.get("/me", async (req, res): Promise<void> => {
  const identity = await resolveIdentity(req);
  res.json(GetScreenroomIdentityResponse.parse({
    signedIn: !!identity, role: identity?.role ?? "guest", name: identity?.name ?? "",
    adminConfigured: !!process.env.SCREENROOM_ADMIN_EMAIL,
  }));
});
router.use(screenroomAuth, sameOrigin);
router.use(admin);
router.use(video);
router.use(verification);
router.use(viewing);
router.use(extract);
router.use((err: unknown, _req: import("express").Request, res: import("express").Response, next: import("express").NextFunction) => {
  if (err instanceof ZodError || (err instanceof Error && err.name === "ZodError")) {
    res.status(400).json({ error: "Please check the submitted fields and try again." }); return;
  }
  next(err);
});
export default router;
