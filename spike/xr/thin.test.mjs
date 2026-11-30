import { test } from "node:test";
import assert from "node:assert/strict";
import { strideFor, thinSplats } from "./thin.mjs";

// Like Spark's unpackSplat, the fake hands the callback the same objects every time.
function fakeSource(n) {
  const center = { x: 0, y: 0, z: 0 }, scales = {}, quaternion = {}, color = {};
  return {
    numSplats: n,
    forEachSplat(cb) {
      for (let i = 0; i < n; i++) { center.x = i; cb(i, center, scales, quaternion, 1, color); }
    },
  };
}
// Like Spark's pushSplat, the fake dest copies the values it is given.
function fakeDest() {
  const xs = [];
  return { xs, pushSplat(center) { xs.push(center.x); } };
}

test("stride", () => {
  assert.equal(strideFor(500000, 100000), 5);
  assert.equal(strideFor(100, 100), 1);
  assert.equal(strideFor(100, 500), 1);
  assert.equal(strideFor(1001, 100), 11);
});

test("keeps every fifth splat of 1,000 for a target of 200", () => {
  const dest = fakeDest();
  assert.equal(thinSplats(fakeSource(1000), 200, dest), 200);
  assert.deepEqual(dest.xs, Array.from({ length: 200 }, (_, i) => i * 5));
});

test("keeps everything when the target is above the count", () => {
  const dest = fakeDest();
  assert.equal(thinSplats(fakeSource(1000), 5000, dest), 1000);
});
