// The go or no-go rule for the Quest view (spec section 6.5).
// ASSUMED, NICK TO CONFIRM: change the three numbers below and nothing else.
// A tier passes when its average fps is at least avgShare of the headset frame rate and
// its 5th percentile fps is at least p5Share of it. When the browser does not report a
// frame rate, fallbackHz is used and the result says so. A run shorter than minDurationMs
// (headset taken off, session left early) is too short to judge and never passes. The voice half of the rule
// (a recording made inside the session plays back) is read from the voice record.
export const GO_RULE = { avgShare: 0.9, p5Share: 0.75, fallbackHz: 72, minDurationMs: 18000 };

export function meetsGoRule(turn, rule = GO_RULE) {
  const assumedHz = turn.sessionFrameRate == null;
  const hz = assumedHz ? rule.fallbackHz : turn.sessionFrameRate;
  const needAvg = Math.ceil(rule.avgShare * hz - 1e-9);
  const needP5 = Math.ceil(rule.p5Share * hz - 1e-9);
  const tooShort = turn.durationMs < rule.minDurationMs;
  const ok = !turn.error && !tooShort && turn.avgFps >= needAvg && turn.p5Fps >= needP5;
  return { ok, hz, needAvg, needP5, assumedHz, tooShort };
}
