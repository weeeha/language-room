// Builds the "xr-turn" record the page POSTs to /results (spec section 6.2).
// framebufferScale is added to the spec's shape: SparkXr renders at 0.5 of full
// resolution by default, and fps depends on it.

export function buildTurnRecord(params, load, session, summary, userAgent) {
  return {
    kind: "xr-turn",
    tier: params.tier,
    url: load.url,
    splats: load.splats,
    loadMs: load.loadMs,
    refSpace: session.refSpace,
    framebufferScale: session.framebufferScale,
    sessionFrameRate: session.frameRate ?? null,
    supportedFrameRates: session.supportedFrameRates ? Array.from(session.supportedFrameRates) : null,
    frames: summary.frames,
    avgFps: summary.avgFps,
    minFps: summary.minFps,
    p5Fps: summary.p5Fps,
    durationMs: summary.durationMs,
    userAgent,
    error: load.error ?? null,
  };
}
