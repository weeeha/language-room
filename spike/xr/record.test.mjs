import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTurnRecord } from "./record.mjs";
import { parseTierParams } from "./tiers.mjs";

test("a loaded run gives the full xr-turn record", () => {
  const r = buildTurnRecord(
    parseTierParams("?tier=100k"),
    { url: "u", splats: 100000, loadMs: 2100, error: null },
    { refSpace: "local", framebufferScale: 0.5, frameRate: 72, supportedFrameRates: new Float32Array([72, 90]) },
    { frames: 1440, avgFps: 72, minFps: 50, p5Fps: 68, durationMs: 20000 },
    "UA",
  );
  assert.deepEqual(r, {
    kind: "xr-turn", tier: "100k", url: "u", splats: 100000, loadMs: 2100, refSpace: "local", framebufferScale: 0.5,
    sessionFrameRate: 72, supportedFrameRates: [72, 90], frames: 1440, avgFps: 72, minFps: 50, p5Fps: 68,
    durationMs: 20000, userAgent: "UA", error: null,
  });
});

test("a failed load still gives a record, with the error and no session values", () => {
  const r = buildTurnRecord(
    parseTierParams(""),
    { url: "/nope.spz", splats: 0, loadMs: null, error: "Failed to fetch" },
    { refSpace: "local", framebufferScale: 0.5, frameRate: undefined, supportedFrameRates: undefined },
    { frames: 0, avgFps: 0, minFps: 0, p5Fps: 0, durationMs: 0 },
    "UA",
  );
  assert.equal(r.error, "Failed to fetch");
  assert.equal(r.sessionFrameRate, null);
  assert.equal(r.supportedFrameRates, null);
  assert.equal(r.kind, "xr-turn");
});
