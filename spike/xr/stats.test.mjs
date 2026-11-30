import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeFrames } from "./stats.mjs";

const even = Array.from({ length: 61 }, (_, i) => (i * 1000) / 60);

test("61 frames at 60 Hz over one second", () => {
  assert.deepEqual(summarizeFrames(even, 1000), { frames: 61, avgFps: 61, minFps: 60, p5Fps: 60, durationMs: 1000 });
});

test("one late frame sets the minimum", () => {
  const late = even.map((t, i) => (i >= 30 ? t + 100 : t));
  assert.equal(summarizeFrames(late, 1100).minFps, 9);
});

test("planted gap: 100 ms between two frames is 10 fps", () => {
  assert.equal(summarizeFrames([0, 100], 100).minFps, 10);
});

test("a session that ends early keeps its real duration", () => {
  const short = Array.from({ length: 31 }, (_, i) => (i * 500) / 30);
  const s = summarizeFrames(short, 500);
  assert.equal(s.durationMs, 500);
  assert.equal(s.avgFps, 62);
});

test("no frames gives zeros", () => {
  assert.deepEqual(summarizeFrames([], 0), { frames: 0, avgFps: 0, minFps: 0, p5Fps: 0, durationMs: 0 });
});

test("the 5th percentile reads the slow tail, not the minimum", () => {
  // 100 intervals: 94 at 10 ms, 6 at 20 ms. Index ceil(0.95 * 100) - 1 = 94 is a 20 ms interval.
  const ts = [0];
  for (let i = 0; i < 100; i++) ts.push(ts[i] + (i < 94 ? 10 : 20));
  assert.equal(summarizeFrames(ts, ts.at(-1)).p5Fps, 50);
});
