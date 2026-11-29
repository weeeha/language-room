// Scoring for `npm run steps:live`. A judge error fails the case even when the steps match: with the
// model down, judgeSteps returns the steps it was given, so an empty or preset expectation would pass.
export type CaseOutcome = "ok" | "miss" | "fail";

export function scoreCase(c: { expected: string[]; actual: string[]; errors: string[]; knownMiss?: boolean }): CaseOutcome {
  if (c.errors.length > 0) return "fail";
  if (JSON.stringify(c.actual) === JSON.stringify(c.expected)) return "ok";
  return c.knownMiss ? "miss" : "fail";
}

export function summarize(outcomes: CaseOutcome[]): { ok: number; miss: number; fail: number; exitCode: 0 | 1 } {
  const count = (o: CaseOutcome) => outcomes.filter((x) => x === o).length;
  const fail = count("fail");
  return { ok: count("ok"), miss: count("miss"), fail, exitCode: fail === 0 ? 0 : 1 };
}
