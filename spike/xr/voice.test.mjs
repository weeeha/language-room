import { test } from "node:test";
import assert from "node:assert/strict";
import { pickMimeType, summarizeVoices } from "./voice.mjs";

test("sorts pt-PT voices apart from other pt voices", () => {
  assert.deepEqual(
    summarizeVoices([
      { lang: "pt-PT", name: "Joana" },
      { lang: "pt_BR", name: "Luciana" },
      { lang: "en-US", name: "Sam" },
      { lang: "PT-pt", name: "Catarina" },
    ]),
    { ttsPtPT: ["Catarina", "Joana"], ttsPt: ["Luciana"], ttsTotal: 4 },
  );
});

test("no voices", () => {
  assert.deepEqual(summarizeVoices([]), { ttsPtPT: [], ttsPt: [], ttsTotal: 0 });
});

test("picks the first recorder type the browser supports, or none", () => {
  assert.equal(pickMimeType((t) => t === "audio/mp4"), "audio/mp4");
  assert.equal(pickMimeType(() => true), "audio/webm;codecs=opus");
  assert.equal(pickMimeType(() => false), null);
});
