import test from "node:test";
import assert from "node:assert/strict";
import { sharedVideoAccess, visibleViewerLabel } from "./screenroom-access";

const now = new Date("2026-12-04T10:00:00Z").getTime();
const event = {
  status: "open", startsAt: new Date(now - 1000), endsAt: new Date(now + 60000),
  videoId: "one-shared-video", videoStatus: "ready",
};

test("all ten active viewers share one video without individual copies", () => {
  const labels = new Set<string>();
  for (let i = 0; i < 10; i++) {
    const viewer = { active: true, name: `Guest ${i}`, watermarkId: `id-${i}`, videoId: null, videoStatus: "not_prepared" };
    assert.deepEqual(sharedVideoAccess(event, viewer), {
      canWatch: true, videoId: "one-shared-video", message: "Ready to play.",
    });
    labels.add(visibleViewerLabel(viewer));
  }
  assert.equal(labels.size, 10, "every guest must have a different visible watermark");
});

test("unlisted and revoked accounts cannot access the shared video", () => {
  for (const viewer of [null, { active: false }]) {
    assert.equal(sharedVideoAccess(event, viewer).canWatch, false);
    assert.equal(sharedVideoAccess(event, viewer).videoId, null);
  }
});

test("active viewers can watch regardless of old scheduling fields", () => {
  for (const changed of [
    { status: "draft" }, { status: "closed" }, { startsAt: new Date(now + 86400000) },
    { endsAt: new Date(now - 86400000) }, { endsAt: null },
  ]) {
    assert.equal(sharedVideoAccess({ ...event, ...changed }, { active: true }).canWatch, true);
    assert.equal(sharedVideoAccess({ ...event, ...changed }, { active: false }).canWatch, false);
  }
});

test("missing or not-ready videos still fail closed", () => {
  for (const changed of [
    { videoId: null },
    { videoStatus: "uploading" }, { videoStatus: "processing" }, { videoStatus: "unavailable" },
  ]) {
    assert.equal(sharedVideoAccess({ ...event, ...changed }, { active: true }).canWatch, false, JSON.stringify(changed));
  }
});
