// Reads the page's query string into the settings for one measured run.
// ?tier=500k | 100k, ?ref=floor for local-floor, ?url=<splat> to replace the sample.

/** The phase 0 "painted" sample: a Marble room, 500,000 splats, 7.8 MB. Loaded by URL, never copied. */
export const SAMPLE_URL = "https://storage.googleapis.com/forge-dev-public/painted_bedroom.spz";

const TARGETS = { "500k": null, "100k": 100000 };

export function parseTierParams(search) {
  const q = new URLSearchParams(search);
  const tier = q.get("tier") ?? "500k";
  if (!(tier in TARGETS)) return { error: `Unknown tier "${tier}". Use 500k or 100k.` };
  return {
    tier,
    url: q.get("url") ?? SAMPLE_URL,
    targetSplats: TARGETS[tier],
    refSpace: q.get("ref") === "floor" ? "local-floor" : "local",
    durationMs: 20000,
    settleMs: 2000,
  };
}
