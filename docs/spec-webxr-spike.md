# WebXR spike on Quest 3 - Design Spec

- **Date:** 2026-11-29
- **Plan task:** 27 in [implementation-plan.md](implementation-plan.md) ("Optional - Quest 3 view"). Task plan: [plan-webxr-spike.md](plan-webxr-spike.md).
- **Parent spec:** [spec.md](spec.md), sections 5.2 and 5.12 ("Quest 3 testing: needs the headset").
- **Surface:** a throwaway page in `spike/xr/`, next to the phase 0 page in `spike/viewer/`. Nothing in `src/` changes.

## 1. Why this piece is next

Phases 0 to 5 have code on the open pull requests (#5, #6, #7). Every step left in those phases waits on a person (a fluent pt-PT speaker, a learner at a microphone) or a paid step (the Marble café export, the gold-set run on Claude). Task 27 is the only task in the plan with no code and no status, and decision 32 in `docs/decisions-2026-11-21.md` skipped it only because the headset was not at hand.

## 2. The problem

The README and spec promise an optional WebXR view on Quest 3. Three things behind that promise are unverified (spec 5.2, phase 0 results, "Not covered yet"):

1. Whether Spark renders a splat inside a WebXR session in the Quest browser.
2. The frame rate on Quest 3 with a 500k-splat file and with a 100k-splat file.
3. Whether the voice parts work in the headset browser: microphone recording, playback, and a pt-PT speech voice.

The plan forbids product work on the Quest view before a results note with fps per tier and a go or no-go exists.

## 3. What it does for Nick

One session of about 30 minutes in the headset gives a written go or no-go for the Quest view, with numbers. The page records its own measurements, so Nick only puts the headset on, presses Enter VR, looks around for 20 seconds per tier, presses the trigger to test the microphone, and rates comfort. A no-go closes the optional phase cheaply. A go gives the numbers a later product task needs (which tier, which frame rate, which reference space).

## 4. Scope

In scope:

- A page `spike/xr/index.html` that loads one splat, enters an immersive VR session through Spark's `SparkXr`, and measures 20 seconds of frames.
- Two tiers: `500k` (the painted bedroom sample from phase 0, 500,000 splats) and `100k` (the same file thinned in the page to 100,000 splats).
- Two reference spaces to compare spawn comfort: `local` (the origin is where the head starts, which matches Marble's spawn at the viewer's eye) and `local-floor`.
- A voice probe: microphone permission, a 3 second recording started by the controller trigger inside the session, playback, the list of pt-PT and pt speech voices, and whether speech recognition exists.
- `spike/viewer/serve.py` gains flags to serve another folder over HTTPS on the local network, because WebXR needs a secure context and the headset reaches the Mac over Wi-Fi.
- A results note `docs/spikes/webxr-quest3-results.md` with the numbers and the decision.

Non-goals:

- No change to the app in `src/`, no XR button in the product, no scenario loading in XR.
- No walking, teleporting or controller movement. Seated look-around only, like the desktop scene.
- No hand tracking (Spark's example turns it on; this spike leaves it off to measure the splat cost alone).
- No Marble export, no paid step, no new account. The Meta developer mode path needs a developer account, so it is only a fallback that Nick decides on (section 9).
- No conversation in the headset. The voice probe checks the parts the conversation needs, not the loop.

## 5. Facts this design rests on, checked 2026-11-29

- Spark 2.4.0 (`sparkjs.dev/releases/spark/2.4.0/spark.module.js`, the version pinned in phase 0) exports `SparkXr`. Its constructor reads `renderer`, `mode`, `onReady(supported)`, `onEnterXr`, `onExitXr`, `enableHands`, `controllers`, `button`, `element` and `elementId`. Read from the module source; not run in a headset.
- Spark's own example `examples/webxr/index.html` (repo `sparkjsdev/spark`, main branch) builds `new SparkXr({ renderer, mode: "vr", enableHands: true, sessionInit: { optionalFeatures: ["hand-tracking"] } })` and uses `new SparkRenderer({ renderer, maxStdDev: Math.sqrt(5) })` "for more performance".
- The 2.4.0 module has `PackedSplats` with `forEachSplat(callback)`, `pushSplat(center, scales, quaternion, opacity, color)` and `new PackedSplats({ maxSplats })`. Read from the source; the callback's argument order is checked in plan task 3 before use.
- Sample sizes: painted bedroom 7.8 MB and 500,000 splats (phase 0). Snow street 9.9 MB and butterfly 4.0 MB (HTTP `content-length`, 2026-11-29); their splat counts are not known, which is why the 100k tier is made by thinning.
- Unverified, to be read from the headset by the page itself: Quest 3 refresh rates, whether the Quest browser allows WebXR on a self-signed HTTPS page after the warning is accepted, and which speech voices it has.

## 6. Design

### 6.1 Files

| File | Responsibility |
|---|---|
| `spike/viewer/serve.py` (modify) | Add `--dir`, `--host`, `--cert`, `--key`, `--results-name`. Defaults keep today's behaviour (loopback, HTTP, `spike/viewer/`, `spike-results.jsonl`). |
| `spike/viewer/test_serve.py` (new) | Python `unittest` for the new flags. |
| `spike/xr/make-cert.sh` (new) | Makes a self-signed certificate for the Mac's LAN address into `media/certs/`, which git ignores. |
| `spike/xr/tiers.mjs` | `parseTierParams(search)`: tier, file URL, target splat count, reference space, duration. |
| `spike/xr/stats.mjs` | `summarizeFrames(timestamps, durationMs)`: average, minimum and 5th percentile fps. |
| `spike/xr/thin.mjs` | `strideFor(total, target)` and `thinSplats(source, target, dest)`: keep every n-th splat. |
| `spike/xr/voice.mjs` | `summarizeVoices(voices)` and `pickMimeType(isTypeSupported)`, plus the browser-only recorder. |
| `spike/xr/main.js` | Browser glue: load, thin, SparkXr, measure, POST records. |
| `spike/xr/index.html` | Import map (three.js 0.180.0, Spark 2.4.0), readout, buttons. |
| `spike/xr/*.test.mjs` | Tests for the four pure modules, run with Node's built-in runner. |
| `spike/xr/README.md` | How to run it on the Mac and in the headset. |
| `docs/spikes/webxr-quest3-results.md` | The results note and the decision. |

The pure modules are plain ES modules with no imports, so the browser loads them as they are and `node --test spike/xr/` tests them. `main` has no `package.json`, and this spike does not add one.

### 6.2 Records

The page POSTs JSON to `/results`. `serve.py` appends each record, with `receivedAt`, as one line to `media/<results-name>`, here `media/spike-xr-results.jsonl`.

```
{ "kind": "xr-turn", "tier": "500k" | "100k", "url": string, "splats": number, "loadMs": number,
  "refSpace": "local" | "local-floor", "framebufferScale": number, "sessionFrameRate": number | null,
  "supportedFrameRates": number[] | null, "frames": number, "avgFps": number, "minFps": number,
  "p5Fps": number, "durationMs": number, "userAgent": string, "error": string | null }

{ "kind": "voice", "inSession": boolean, "micGranted": boolean, "mimeType": string | null,
  "recordedBytes": number, "playedBack": boolean, "ttsPtPT": string[], "ttsPt": string[],
  "ttsTotal": number, "speechRecognition": boolean, "error": string | null }

{ "kind": "xr-error", "stage": "requestSession", "refSpace": string, "error": string, "userAgent": string }
```

`framebufferScale` and `xr-error` were added while building (2026-11-29): SparkXr renders at 0.5 scale by default, which fps depends on, and it only logs a refused session to the console, which cannot be read in the headset.

### 6.3 Measurement

- Frame timestamps come from the `time` argument of `renderer.setAnimationLoop` while an XR frame is present, for 20,000 ms after entering the session, starting 2,000 ms after entry so the first frames settle.
- `avgFps` is frames divided by seconds. `minFps` is 1000 over the longest interval. `p5Fps` is 1000 over the 95th percentile interval (sort intervals ascending, take index `ceil(0.95 * n) - 1`). All rounded to whole numbers.
- `sessionFrameRate` and `supportedFrameRates` come from `XRSession.frameRate` and `XRSession.supportedFrameRates` when the browser has them, otherwise `null`. The page does not change the frame rate.
- Thinning keeps splat indexes `0, s, 2s, ...` with `s = ceil(total / target)`, so 500,000 to 100,000 keeps every fifth splat. A thinned file costs the GPU like a 100k file, but looks sparser than a real 100k export from Marble. The note reports fps from it, never looks.

### 6.4 Getting the page into the headset

Recommended path: `serve.py --host 0.0.0.0 --port 5443 --cert ... --key ...` on the Mac, and the Quest browser opens `https://<Mac LAN address>:5443/?tier=500k`, with the certificate warning accepted once. If the browser then refuses WebXR on that page, the fallback is USB with `adb reverse tcp:5443 tcp:5443` and `https://localhost:5443`, which needs the headset in developer mode (Needs Nick). The server stops as soon as the session ends, because `0.0.0.0` exposes `spike/xr/` and `media/` to the local network while it runs.

### 6.5 Go or no-go

Proposed rule, for Nick to confirm: **go** when at least one tier holds `avgFps` at or above 90 percent of `sessionFrameRate` and `p5Fps` at or above 75 percent of it, in a 20 second look-around, and a recording made inside the session plays back. Otherwise **no-go**, with the reason. When `sessionFrameRate` is `null`, 72 is used and the note says so (72 Hz is the Quest default refresh rate as commonly reported; unverified).

## 7. How it is tested

- `node --test spike/xr/` runs the tests for `tiers.mjs`, `stats.mjs`, `thin.mjs` and `voice.mjs`.
- `python3 -m unittest discover -s spike/viewer -p "test_*.py"` runs the server tests, including one HTTPS request against a certificate the test makes with `openssl` (skipped when `openssl` is missing).
- Planted positives, so each check is shown to fail: one test feeds a frame list with a 100 ms gap and expects `minFps` 10; the server test that expects loopback by default fails if the default host is changed to `0.0.0.0`.
- On the Mac, in Google Chrome and in Safari: the page loads both tiers, shows the load time and splat count, and shows "Immersive VR: not supported in this browser" instead of failing. That is the desktop state; it proves nothing about the headset.
- In the headset: the session in plan task 6. Every result in the note is a record from `media/spike-xr-results.jsonl` or a comfort rating Nick gives, nothing else.

## 8. Risks

- **The Quest browser refuses WebXR on a self-signed page.** Then the LAN path fails and the USB path needs developer mode. Found in the first minute of task 6.
- **Spark's XR path changed or has bugs in 2.4.0.** The version is pinned. If `SparkXr` fails, the note records the error, and one retry with Spark's newest release is allowed and labelled as such.
- **Thinned splats are not a real low tier.** Reported as fps only, as above.
- **20 seconds hides heat throttling.** The note says so. A longer run is a follow-up if the result is close to the line.
- **Sample asset license is not stated** (phase 0 README). The samples are loaded by URL, never copied, as in phase 0.
- **LAN exposure** while `serve.py` binds `0.0.0.0`. The server is started only for the session and stopped after.

## 9. Open questions

1. The go rule in 6.5. Recommended: as written.
2. The access path. Recommended: self-signed HTTPS over Wi-Fi first, USB developer mode only if WebXR is refused.
3. Spawn height: is `local` (eye height where the head starts) comfortable when seated, or does `local-floor` feel better? Answered by Nick's comfort rating in task 6.
4. Does the Quest browser have a pt-PT speech voice? If it does not, the Quest view would need a server voice (spec 5.8, option 2) before any product work.
