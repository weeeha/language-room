import { test } from "node:test";
import assert from "node:assert/strict";
import { GO_RULE, meetsGoRule } from "./gorule.mjs";

const turn = (avgFps, p5Fps, sessionFrameRate, durationMs = 20000) => ({ kind: "xr-turn", avgFps, p5Fps, sessionFrameRate, durationMs, error: null });

test("the working rule is 90 percent average, 75 percent 5th percentile, 72 Hz when unknown, 18 s or more", () => {
  assert.deepEqual(GO_RULE, { avgShare: 0.9, p5Share: 0.75, fallbackHz: 72, minDurationMs: 18000 });
});

test("a tier at the line passes and one frame below fails", () => {
  assert.deepEqual(meetsGoRule(turn(65, 54, 72)), { ok: true, hz: 72, needAvg: 65, needP5: 54, assumedHz: false, tooShort: false });
  assert.equal(meetsGoRule(turn(64, 54, 72)).ok, false);
  assert.equal(meetsGoRule(turn(65, 53, 72)).ok, false);
});

test("an unknown frame rate uses 72 Hz and says so", () => {
  const r = meetsGoRule(turn(81, 68, null));
  assert.equal(r.hz, 72);
  assert.equal(r.assumedHz, true);
  assert.equal(r.ok, true);
});

test("a run with an error never passes", () => {
  assert.equal(meetsGoRule({ ...turn(90, 90, 72), error: "x" }).ok, false);
});

test("the numbers can be changed in one place", () => {
  assert.equal(meetsGoRule(turn(60, 40, 72), { avgShare: 0.8, p5Share: 0.5, fallbackHz: 72, minDurationMs: 18000 }).ok, true);
});

test("a run cut short is too short to judge, however fast it was", () => {
  const r = meetsGoRule(turn(72, 72, 72, 3000));
  assert.equal(r.ok, false);
  assert.equal(r.tooShort, true);
  assert.equal(meetsGoRule(turn(0, 0, 72, 0)).tooShort, true);
});
