// Voice probe for the headset browser (spec section 6.2, "voice" record).
// summarizeVoices and pickMimeType are pure and tested in Node; probeVoice runs in the browser.

const RECORDER_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
const RECORD_MS = 3000;

export function summarizeVoices(voices) {
  const ttsPtPT = [], ttsPt = [];
  for (const v of voices) {
    const lang = v.lang.toLowerCase().replace(/_/g, "-");
    if (lang === "pt-pt") ttsPtPT.push(v.name);
    else if (lang.startsWith("pt")) ttsPt.push(v.name);
  }
  return { ttsPtPT: ttsPtPT.sort(), ttsPt: ttsPt.sort(), ttsTotal: voices.length };
}

export function pickMimeType(isTypeSupported) {
  return RECORDER_TYPES.find((t) => isTypeSupported(t)) ?? null;
}

function listVoices() {
  const synth = globalThis.speechSynthesis;
  if (!synth) return Promise.resolve([]);
  const now = synth.getVoices();
  if (now.length) return Promise.resolve(now);
  // Some browsers fill the list a moment after the page loads.
  return new Promise((resolve) => {
    const done = () => resolve(synth.getVoices());
    synth.addEventListener("voiceschanged", done, { once: true });
    setTimeout(done, 2000);
  });
}

function recordFor(stream, mimeType, ms) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const recorder = new MediaRecorder(stream, { mimeType });
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.onerror = (e) => reject(e.error ?? new Error("recorder error"));
    recorder.start();
    setTimeout(() => recorder.stop(), ms);
  });
}

// True when the clip played to the end. A browser that blocks playback after the
// 3 second wait (no user gesture left) rejects play(), which the caller records as the error.
async function playBack(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const audio = new Audio(url);
    const ended = new Promise((resolve) => {
      audio.addEventListener("ended", () => resolve(true), { once: true });
      setTimeout(() => resolve(false), RECORD_MS + 3000);
    });
    await audio.play();
    return await ended;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function probeVoice({ inSession }) {
  const record = {
    kind: "voice",
    inSession,
    micGranted: false,
    mimeType: null,
    recordedBytes: 0,
    playedBack: false,
    ttsPtPT: [],
    ttsPt: [],
    ttsTotal: 0,
    speechRecognition: Boolean(globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition),
    error: null,
  };
  Object.assign(record, summarizeVoices(await listVoices()));
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    record.micGranted = true;
    record.mimeType = pickMimeType((t) => MediaRecorder.isTypeSupported(t));
    if (!record.mimeType) {
      record.error = "No supported recorder type";
      return record;
    }
    const blob = await recordFor(stream, record.mimeType, RECORD_MS);
    record.recordedBytes = blob.size;
    record.playedBack = await playBack(blob);
  } catch (err) {
    record.error = `${err?.name ?? "Error"}: ${err?.message ?? err}`;
  } finally {
    stream?.getTracks().forEach((t) => t.stop());
  }
  return record;
}

export function describeVoice(r) {
  return [
    r.inSession ? "in VR" : "page",
    `mic ${r.micGranted ? "yes" : "no"}`,
    r.mimeType ?? "no recorder type",
    `${r.recordedBytes} bytes`,
    `played back ${r.playedBack ? "yes" : "no"}`,
    `pt-PT voices ${r.ttsPtPT.join(", ") || "none"}`,
    `other pt voices ${r.ttsPt.length}`,
    `speech recognition ${r.speechRecognition ? "yes" : "no"}`,
    ...(r.error ? [`error ${r.error}`] : []),
  ].join(", ");
}
