import { test } from "node:test";
import assert from "node:assert/strict";
import { SAMPLE_URL, parseTierParams } from "./tiers.mjs";

test("defaults to the 500k tier, local space, 20 s after a 2 s settle", () => {
  assert.deepEqual(parseTierParams(""), {
    tier: "500k", url: SAMPLE_URL, targetSplats: null, refSpace: "local", durationMs: 20000, settleMs: 2000,
  });
});

test("the 100k tier targets 100,000 splats and ref=floor picks local-floor", () => {
  const p = parseTierParams("?tier=100k&ref=floor");
  assert.equal(p.targetSplats, 100000);
  assert.equal(p.refSpace, "local-floor");
});

test("url replaces the sample", () => {
  assert.equal(parseTierParams("?url=/media/a.spz").url, "/media/a.spz");
});

test("an unknown tier is an error with the tier named", () => {
  assert.deepEqual(parseTierParams("?tier=2m"), { error: 'Unknown tier "2m". Use 500k or 100k.' });
});
