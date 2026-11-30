import { describe, expect, it } from "vitest";
import { validScenario } from "./fixture";
import { validateScenario } from "./validate";

describe("validateScenario", () => {
  it("accepts a valid scenario", () => {
    const result = validateScenario(validScenario());
    expect(result.valid).toBe(true);
  });

  it("rejects a scenario with no level and names the field", () => {
    const input = validScenario();
    delete input.level;
    const result = validateScenario(input);
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.errors.join("\n")).toContain("level");
    }
  });

  it("rejects level C2", () => {
    const input = validScenario();
    input.level = "C2";
    const result = validateScenario(input);
    expect(result.valid).toBe(false);
  });

  it("accepts a scenario with no place.scene", () => {
    const input = validScenario();
    delete (input.place as Record<string, unknown>).scene;
    const result = validateScenario(input);
    expect(result.valid).toBe(true);
  });

  it("flags a scenario with no reviewed entry as unlisted", () => {
    const input = validScenario();
    delete input.reviewed;
    const result = validateScenario(input);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.listed).toBe(false);
      expect(result.warnings.join("\n")).toContain("unlisted");
    }
  });

  it("accepts English glosses for target phrases and keeps them optional", () => {
    const input = validScenario();
    const targets = input.targets as { phrases: string[]; glosses?: Record<string, string> };
    targets.glosses = { [targets.phrases[0] as string]: "good morning" };
    const result = validateScenario(input);
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.scenario.targets.glosses).toEqual({ [targets.phrases[0] as string]: "good morning" });
  });

  it("rejects a gloss for a phrase that is not a target phrase, naming the phrase", () => {
    const input = validScenario();
    (input.targets as Record<string, unknown>).glosses = { "Boa tarde": "good afternoon" };
    const result = validateScenario(input);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.errors.join("\n")).toContain('targets.glosses["Boa tarde"]');
  });

  it("rejects an empty gloss and a glosses value that is not an object", () => {
    const empty = validScenario();
    const targets = empty.targets as { phrases: string[]; glosses?: Record<string, string> };
    targets.glosses = { [targets.phrases[0] as string]: " " };
    expect(validateScenario(empty).valid).toBe(false);
    const list = validScenario();
    (list.targets as Record<string, unknown>).glosses = ["good morning"];
    const result = validateScenario(list);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.errors.join("\n")).toContain("targets.glosses");
  });

  it("accepts a character anchor and keeps it optional", () => {
    expect(validateScenario(validScenario()).valid).toBe(true);
    const input = validScenario();
    (input.character as Record<string, unknown>).anchor = [0, 1.5, -2];
    expect(validateScenario(input).valid).toBe(true);
  });

  it("rejects a character anchor that is not three numbers", () => {
    const input = validScenario();
    (input.character as Record<string, unknown>).anchor = [0, 1];
    const result = validateScenario(input);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.errors.join("\n")).toContain("character.anchor");
  });

  it("accepts optional scene tiers and rejects a bad one", () => {
    const input = validScenario();
    const scene = (input.place as Record<string, Record<string, unknown>>).scene as Record<string, unknown>;
    scene.tiers = { low: "media/lisbon-cafe/scene-100k.spz" };
    expect(validateScenario(input).valid).toBe(true);
    scene.tiers = { low: "" };
    const bad = validateScenario(input);
    expect(bad.valid).toBe(false);
    if (!bad.valid) expect(bad.errors.join("\n")).toContain("tiers.low");
  });

  it("accepts an optional place.prompt and rejects an empty one", () => {
    const input = validScenario();
    const place = input.place as Record<string, unknown>;
    place.prompt = "A bakery with a long wooden counter";
    expect(validateScenario(input).valid).toBe(true);
    place.prompt = " ";
    const bad = validateScenario(input);
    expect(bad.valid).toBe(false);
    if (!bad.valid) expect(bad.errors.join("\n")).toContain("place.prompt");
  });
});
