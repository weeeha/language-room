import { describe, expect, it } from "vitest";
import { scoreCase, summarize } from "./steps-score";

describe("scoreCase", () => {
  it("is ok when the steps match and the judge raised no error", () => {
    expect(scoreCase({ expected: ["greet"], actual: ["greet"], errors: [] })).toBe("ok");
  });

  it("fails on a mismatch", () => {
    expect(scoreCase({ expected: ["greet", "order"], actual: ["greet"], errors: [] })).toBe("fail");
  });

  it("is a known miss on a mismatch the case expects", () => {
    expect(scoreCase({ expected: ["greet", "order"], actual: ["greet"], errors: [], knownMiss: true })).toBe("miss");
  });

  it("fails when the judge raised an error, even if the steps happen to match", () => {
    // With the model down the judge returns the steps it was given, so an empty or preset
    // expectation matches. That match proves nothing.
    expect(scoreCase({ expected: [], actual: [], errors: ["fetch failed"] })).toBe("fail");
    expect(scoreCase({ expected: ["greet", "order"], actual: ["greet", "order"], errors: ["fetch failed"] })).toBe("fail");
  });

  it("fails on a judge error in a known-miss case, because the model never answered", () => {
    expect(scoreCase({ expected: ["greet"], actual: [], errors: ["fetch failed"], knownMiss: true })).toBe("fail");
  });
});

describe("summarize", () => {
  it("counts each outcome and exits 1 on any failure", () => {
    expect(summarize(["ok", "ok", "miss"])).toEqual({ ok: 2, miss: 1, fail: 0, exitCode: 0 });
    expect(summarize(["ok", "fail"])).toEqual({ ok: 1, miss: 0, fail: 1, exitCode: 1 });
  });
});
