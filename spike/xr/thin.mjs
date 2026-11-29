// Thins a splat set to a target count by keeping every n-th splat (spec section 6.3).
// Checked 2026-11-29 in the Spark 2.4.0 module source: PackedSplats.forEachSplat calls
// callback(index, center, scales, quaternion, opacity, color) with objects that unpackSplat
// may reuse, and pushSplat(center, scales, quaternion, opacity, color) copies the numbers
// into its own array, so passing them straight through is safe. SplatMesh takes the result
// as new SplatMesh({ packedSplats }).

export function strideFor(total, target) {
  return target >= total ? 1 : Math.ceil(total / target);
}

export function thinSplats(source, target, dest) {
  const stride = strideFor(source.numSplats, target);
  let kept = 0;
  source.forEachSplat((index, center, scales, quaternion, opacity, color) => {
    if (index % stride !== 0) return;
    dest.pushSplat(center, scales, quaternion, opacity, color);
    kept++;
  });
  return kept;
}
