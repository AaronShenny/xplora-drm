type SharedEvent = {
  status: string; startsAt: Date | null; endsAt: Date | null;
  videoId: string | null; videoStatus: string;
};

/** Viewer eligibility is independent of video-slot count and legacy copy assignments. */
export function sharedVideoAccess(event: SharedEvent, viewer: { active: boolean } | null, now = Date.now()) {
  let message: string;
  if (!viewer?.active) message = "This account has no active invitation. Contact the organizer.";
  else if (event.status !== "open") message = event.status === "closed" ? "This screening is closed." : "The organizer has not opened access yet.";
  else if (event.startsAt && event.startsAt.getTime() > now) message = "Your viewing window has not started yet.";
  else if (!event.endsAt || event.endsAt.getTime() <= now) message = "Your viewing window has ended.";
  else if (!event.videoId || event.videoStatus !== "ready") message = "The video is not ready yet.";
  else return { canWatch: true, videoId: event.videoId, message: "Ready to play." };
  return { canWatch: false, videoId: null, message };
}

export const visibleViewerLabel = (viewer: { name: string; watermarkId: string }) =>
  `${viewer.name} | Viewer ${viewer.watermarkId}`;
