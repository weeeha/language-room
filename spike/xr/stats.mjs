// Frame statistics for one measured run (spec section 6.3).
// avgFps: frames per second of measured time. minFps: from the longest interval.
// p5Fps: from the 95th percentile interval, ascending, index ceil(0.95 * n) - 1.

export function summarizeFrames(timestamps, durationMs) {
  const frames = timestamps.length;
  if (frames < 2) return { frames, avgFps: 0, minFps: 0, p5Fps: 0, durationMs };
  const intervals = [];
  for (let i = 1; i < frames; i++) intervals.push(timestamps[i] - timestamps[i - 1]);
  intervals.sort((a, b) => a - b);
  const p95 = intervals[Math.ceil(0.95 * intervals.length) - 1];
  return {
    frames,
    avgFps: durationMs > 0 ? Math.round(frames / (durationMs / 1000)) : 0,
    minFps: Math.round(1000 / intervals[intervals.length - 1]),
    p5Fps: Math.round(1000 / p95),
    durationMs,
  };
}
