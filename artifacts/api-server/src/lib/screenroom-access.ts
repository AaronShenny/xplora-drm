type SharedEvent = {
  videoId: string | null; videoStatus: string;
};

/** Viewer eligibility is independent of video-slot count and legacy copy assignments. */
export function sharedVideoAccess(event: SharedEvent, viewer: { active: boolean } | null) {
  let message: string;
  if (!viewer?.active) message = "This account has no active invitation. Contact the organizer.";
  else if (!event.videoId || event.videoStatus !== "ready") message = "The video is not ready yet.";
  else return { canWatch: true, videoId: event.videoId, message: "Ready to play." };
  return { canWatch: false, videoId: null, message };
}

export const visibleViewerLabel = (viewer: { name: string; watermarkId: string }) =>
  `${viewer.name} | Viewer ${viewer.watermarkId}`;
