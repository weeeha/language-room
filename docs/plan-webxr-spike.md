# WebXR spike on Quest 3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Tasks 1 to 5 run on the Mac without the headset. Task 6 needs Nick and the Quest 3.

**Goal:** A results note with fps per tier on Quest 3, a voice check and a go or no-go for the optional Quest view (plan task 27).

**Architecture:** A throwaway page in `spike/xr/`, built like the phase 0 page in `spike/viewer/`: plain ES modules, an import map to pinned CDN builds, no build step. Pure logic lives in small modules tested with Node's built-in runner. `spike/viewer/serve.py` gains flags to serve the page over HTTPS on the local network and to record results to a separate file.

**Tech stack:** three.js 0.180.0 and Spark 2.4.0 from the same URLs as `spike/viewer/index.html`, Node 26 `node --test`, Python 3 `unittest` and `ssl`, `openssl` for the certificate.

**Spec:** [docs/spec-webxr-spike.md](spec-webxr-spike.md)

**Branch:** one branch per task off `main`, for example `spike/xr-serve`, `spike/xr-stats`. No code from pull requests #5, #6 or #7 is needed. Never push to `main`; open a draft pull request per task.

## Global Constraints

- Budget is $0. No paid step, no new account. Developer mode on the headset needs a Meta developer account, so it is used only if Nick says so.
- Nothing in `src/` changes. "No product work before the note exists" (plan task 27).
- Media stays out of git: certificates go to `media/certs/`, results to `media/spike-xr-results.jsonl`. `media/` is already ignored.
- The sample splats are loaded by URL and never copied into the repo or `media/` (phase 0 README, license not stated).
- Pinned versions: three.js 0.180.0, Spark 2.4.0. A retry on a newer Spark is labelled as such in the note.
- Writing rules for all prose: no em dashes, no exclamation marks, plain short sentences. The repo is public: no names, addresses, keys or personal data in commits, records pasted into docs, or pull request text. Replace the Mac's LAN address with `<Mac LAN address>` in anything committed.
- Before saying the page works on the Mac, see it render in Google Chrome and in Safari. Anything that needs the headset is reported as "not verified" until task 6 ran.

## Review Focus

1. **`navigator.xr` missing (desktop Safari, Chrome without a headset).** The page loads the splat and shows "Immersive VR: not supported in this browser". Pinned by the desktop check in task 4 step 5.
2. **The splat fails to load (offline, wrong `?url=`).** The readout shows the error and an `xr-turn` record with `error` set is posted, so a failed headset run leaves a trace. Test in task 4 step 1 (`buildTurnRecord` with an error).
3. **The session ends early (headset taken off, browser menu opened).** A partial measurement is posted with its real `durationMs`, never stretched to 20 s. Test in task 2 (`summarizeFrames` with a short duration).
4. **Microphone denied or no recorder type supported.** The voice record says `micGranted: false` or `mimeType: null` and the page keeps running. Test in task 5 (`pickMimeType` returns `null`).
5. **`serve.py` started without flags.** It still binds `127.0.0.1` over HTTP and writes `spike-results.jsonl`, so the phase 0 instructions stay true. Test in task 1.

---

### Task 1: Serve a folder over HTTPS on the local network

**Files:**
- Modify: `spike/viewer/serve.py` (replace `main()`, keep `Handler`'s behaviour)
- Create: `spike/viewer/test_serve.py`
- Create: `spike/xr/make-cert.sh`

**Interfaces:**
- Produces: `parse_args(argv: list[str]) -> argparse.Namespace` with `port` (default 5173), `host` (default `"127.0.0.1"`), `dir` (default `HERE`), `media` (default as today), `cert`, `key` (default `None`), `results_name` (default `"spike-results.jsonl"`).
- Produces: `build_server(args) -> ThreadingHTTPServer`, which wraps the socket with `ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)` when both `cert` and `key` are given. Passing only one of them is an error: `parser.error("--cert and --key go together")`.
- Produces: `make-cert.sh [ip]` writes `media/certs/spike.crt` and `media/certs/spike.key`, valid 30 days, subject `CN=language-room-spike`, SAN `IP:<ip>,DNS:localhost`. `ip` defaults to `$(ipconfig getifaddr en0)`.

- [ ] **Step 1: Write the failing tests** in `spike/viewer/test_serve.py`:
  - `test_defaults_keep_phase_0_behaviour`: `parse_args([])` has `host == "127.0.0.1"`, `cert is None`, `results_name == "spike-results.jsonl"`, `port == 5173`.
  - `test_cert_without_key_is_an_error`: `parse_args(["--cert", "a.crt"])` raises `SystemExit`.
  - `test_results_post_appends_one_line`: start `build_server(parse_args(["--port", "0", "--media", tmp, "--results-name", "x.jsonl"]))` in a thread, POST `{"kind": "xr-turn"}` to `/results`, expect status 204, and `tmp/x.jsonl` holds one JSON line with `kind == "xr-turn"` and a `receivedAt` key.
  - `test_https_serves_the_dir`: skip unless `shutil.which("openssl")`; make a cert in a temp dir with the same `openssl req` line as `make-cert.sh` and SAN `DNS:localhost`; serve a temp dir holding `index.html` with text `ok`; GET `https://localhost:<port>/index.html` with an `ssl` context that loads that cert; expect body `ok`.

- [ ] **Step 2: Run the tests and see them fail**

Run: `python3 -m unittest discover -s spike/viewer -p "test_*.py" -v`
Expected: errors, `parse_args` and `build_server` do not exist.

- [ ] **Step 3: Implement `parse_args`, `build_server` and a short `main()` in `spike/viewer/serve.py`.** Set `Handler.media_dir` and `Handler.results_path` per server by making a subclass inside `build_server`, so two servers in one test run do not share them. Write `make-cert.sh` (`set -euo pipefail`, `mkdir -p media/certs`, `openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=language-room-spike" -addext "subjectAltName=IP:$ip,DNS:localhost"`), `chmod +x`.

- [ ] **Step 4: Run the tests and see them pass**

Run: `python3 -m unittest discover -s spike/viewer -p "test_*.py" -v`
Expected: 4 tests, OK (or 3 OK and 1 skipped without `openssl`).

- [ ] **Step 5: Prove the default test can fail.** Change the `host` default to `"0.0.0.0"`, rerun, see `test_defaults_keep_phase_0_behaviour` fail, change it back, rerun, see OK.

- [ ] **Step 6: Check phase 0 still runs.** `python3 spike/viewer/serve.py` and open `http://localhost:5173/?sample=painted` in Chrome: the readout shows a load time and 500,000 splats. Stop the server.

- [ ] **Step 7: Commit**

```bash
git add spike/viewer/serve.py spike/viewer/test_serve.py spike/xr/make-cert.sh
git commit -m "Let the spike server serve a folder over HTTPS on the local network"
```

---

### Task 2: Tier parameters and frame statistics

**Files:**
- Create: `spike/xr/tiers.mjs`, `spike/xr/tiers.test.mjs`
- Create: `spike/xr/stats.mjs`, `spike/xr/stats.test.mjs`

**Interfaces:**
- Produces: `SAMPLE_URL = "https://storage.googleapis.com/forge-dev-public/painted_bedroom.spz"` (the phase 0 `painted` sample).
- Produces: `parseTierParams(search: string) -> { tier: "500k" | "100k", url: string, targetSplats: number | null, refSpace: "local" | "local-floor", durationMs: number, settleMs: number } | { error: string }`. Defaults: tier `500k`, `targetSplats` `null` for `500k` and `100000` for `100k`, `refSpace` `local`, `durationMs` 20000, `settleMs` 2000. `?url=` replaces the sample URL. `?ref=floor` gives `local-floor`. An unknown `?tier=` gives `{ error: "Unknown tier \"<value>\". Use 500k or 100k." }`.
- Produces: `summarizeFrames(timestamps: number[], durationMs: number) -> { frames: number, avgFps: number, minFps: number, p5Fps: number, durationMs: number }`, using the definitions in spec 6.3. Fewer than two timestamps gives zeros for the three fps values.

- [ ] **Step 1: Write the failing tests** (`node:test` and `node:assert/strict`):
  - `parseTierParams("")` deep-equals `{ tier: "500k", url: SAMPLE_URL, targetSplats: null, refSpace: "local", durationMs: 20000, settleMs: 2000 }`.
  - `parseTierParams("?tier=100k&ref=floor").targetSplats === 100000` and `.refSpace === "local-floor"`.
  - `parseTierParams("?url=/media/a.spz").url === "/media/a.spz"`.
  - `parseTierParams("?tier=2m")` deep-equals `{ error: "Unknown tier \"2m\". Use 500k or 100k." }`.
  - 61 timestamps `i * 1000 / 60` for `i` in 0..60 with `durationMs` 1000 give `{ frames: 61, avgFps: 61, minFps: 60, p5Fps: 60, durationMs: 1000 }`.
  - The same list with timestamp 30 moved 100 ms later and every later one shifted too, `durationMs` 1100: `minFps === 9` (the longest interval is about 116.7 ms).
  - Planted gap: `[0, 100]` with `durationMs` 100 gives `minFps === 10`.
  - Short session: 31 timestamps over 500 ms with `durationMs` 500 gives `durationMs === 500` and `avgFps === 62`.
  - `summarizeFrames([], 0)` gives `{ frames: 0, avgFps: 0, minFps: 0, p5Fps: 0, durationMs: 0 }`.

- [ ] **Step 2: Run and see them fail**

Run: `node --test spike/xr/`
Expected: FAIL, the modules do not exist.

- [ ] **Step 3: Implement `tiers.mjs` and `stats.mjs`** with the signatures above. Use `URLSearchParams`. Round with `Math.round`.

- [ ] **Step 4: Run and see them pass**

Run: `node --test spike/xr/`
Expected: all tests pass, `fail 0`.

- [ ] **Step 5: Commit**

```bash
git add spike/xr/tiers.mjs spike/xr/tiers.test.mjs spike/xr/stats.mjs spike/xr/stats.test.mjs
git commit -m "Add tier parameters and frame statistics for the XR spike"
```

---

### Task 3: Thin a splat file to a target count

**Files:**
- Create: `spike/xr/thin.mjs`, `spike/xr/thin.test.mjs`

**Interfaces:**
- Produces: `strideFor(total: number, target: number) -> number`, `1` when `target >= total`, else `Math.ceil(total / target)`.
- Produces: `thinSplats(source, target: number, dest) -> number`. `source.numSplats` and `source.forEachSplat(callback)` are read; `dest.pushSplat(center, scales, quaternion, opacity, color)` is called for every index where `index % stride === 0`; the return value is the number pushed.

- [ ] **Step 1: Check the Spark callback order.** Download `https://sparkjs.dev/releases/spark/2.4.0/spark.module.js` to the scratchpad (not the repo) and read `forEachSplat` on `PackedSplats`. Write the argument order in a comment at the top of `thin.mjs`, with the date. If it is not `(index, center, scales, quaternion, opacity, color)`, use the real order in the code and in the fake below. Also confirm that `new SplatMesh({ packedSplats })` is accepted; if the option has another name, note it in the comment for task 4.

- [ ] **Step 2: Write the failing tests** with a fake source of 1,000 splats whose `center.x` is the index, and a fake dest that collects pushes:
  - `strideFor(500000, 100000) === 5`, `strideFor(100, 100) === 1`, `strideFor(100, 500) === 1`, `strideFor(1001, 100) === 11`.
  - `thinSplats(fake1000, 200, dest)` returns 200, and the pushed `center.x` values are `0, 5, 10, ..., 995`.
  - `thinSplats(fake1000, 5000, dest)` returns 1000.
  - Copies, not references: when the fake reuses one `center` object for every callback (as Spark may), the collected values are still `0, 5, 10, ...`. If Spark's `pushSplat` copies values (check in step 1), the fake dest copies too, and the comment says so.

- [ ] **Step 3: Run and see them fail**

Run: `node --test spike/xr/`
Expected: FAIL in `thin.test.mjs` only.

- [ ] **Step 4: Implement `strideFor` and `thinSplats`.**

- [ ] **Step 5: Run and see them pass**

Run: `node --test spike/xr/`
Expected: `fail 0`.

- [ ] **Step 6: Commit**

```bash
git add spike/xr/thin.mjs spike/xr/thin.test.mjs
git commit -m "Thin a splat file to a target count for the 100k tier"
```

---

### Task 4: The XR page

**Files:**
- Create: `spike/xr/index.html`, `spike/xr/main.js`, `spike/xr/record.mjs`, `spike/xr/record.test.mjs`, `spike/xr/README.md`

**Interfaces:**
- Consumes: `parseTierParams`, `summarizeFrames` (task 2), `thinSplats` (task 3), `serve.py` flags (task 1).
- Produces: `buildTurnRecord(params, load: { url, splats, loadMs, error }, session: { refSpace, frameRate, supportedFrameRates }, summary, userAgent) -> object`, the `xr-turn` shape in spec 6.2. `frameRate` and `supportedFrameRates` become `null` when undefined. `supportedFrameRates` is copied to a plain array.
- Produces on the page: `window.spikeXr` holding the latest records, and the readout text "Immersive VR: not supported in this browser" when `SparkXr`'s `onReady` gets `false`.

- [ ] **Step 1: Write the failing tests** in `record.test.mjs`:
  - A loaded run: `buildTurnRecord(parseTierParams("?tier=100k"), { url: "u", splats: 100000, loadMs: 2100, error: null }, { refSpace: "local", frameRate: 72, supportedFrameRates: new Float32Array([72, 90]) }, { frames: 1440, avgFps: 72, minFps: 50, p5Fps: 68, durationMs: 20000 }, "UA")` deep-equals `{ kind: "xr-turn", tier: "100k", url: "u", splats: 100000, loadMs: 2100, refSpace: "local", sessionFrameRate: 72, supportedFrameRates: [72, 90], frames: 1440, avgFps: 72, minFps: 50, p5Fps: 68, durationMs: 20000, userAgent: "UA", error: null }`.
  - A failed load: `load.error = "Failed to fetch"`, `splats: 0`, summary of zeros, session values `undefined`: the record has `error: "Failed to fetch"`, `sessionFrameRate: null`, `supportedFrameRates: null`.

- [ ] **Step 2: Run and see them fail**

Run: `node --test spike/xr/`
Expected: FAIL in `record.test.mjs` only.

- [ ] **Step 3: Implement `record.mjs`, then the page.** `index.html` copies the import map from `spike/viewer/index.html` and adds a readout, an "Enter VR" element for `SparkXr` (`elementId`), and a "Test the microphone" button for task 5. `main.js`:
  - `parseTierParams(location.search)`; on `error`, show it and stop.
  - `SparkRenderer({ renderer, maxStdDev: Math.sqrt(5) })` inside a `localFrame` group with the camera, as in Spark's example; splat `quaternion.set(1, 0, 0, 0)` as in phase 0.
  - For `100k`: after the full mesh's `initialized`, thin into `new PackedSplats({ maxSplats: target })`, build the mesh from it with the option name from task 3, remove the full mesh.
  - `renderer.xr.setReferenceSpaceType(params.refSpace)` before the session; `new SparkXr({ renderer, mode: "vr", enableHands: false, elementId, onReady, onEnterXr, onExitXr })`.
  - `onEnterXr`: after `settleMs`, collect animation-loop `time` values for frames that have an `xrFrame`, for `durationMs`. On the end or on `onExitXr`, whichever comes first, call `summarizeFrames` with the real elapsed time, build the record (session values from `renderer.xr.getSession()`), POST it to `/results`, keep it on `window.spikeXr`.
  - On a load error, show it and POST a record with `error` set.
  - Write `README.md`: what the page measures, the commands from task 6, and that `0.0.0.0` exposes the folder to the network while the server runs.

- [ ] **Step 4: Run the tests and see them pass**

Run: `node --test spike/xr/`
Expected: `fail 0`.

- [ ] **Step 5: Desktop check in Google Chrome and Safari.** Run `./spike/xr/make-cert.sh 127.0.0.1` then `python3 spike/viewer/serve.py --dir spike/xr --port 5443 --cert media/certs/spike.crt --key media/certs/spike.key --results-name spike-xr-results.jsonl`. Open `https://localhost:5443/?tier=500k` and `?tier=100k` in each browser (accept the warning). Expected per page: the readout shows a load time, `500,000` or `100,000` splats, and "Immersive VR: not supported in this browser"; no console error other than the certificate warning. `?tier=2m` shows the unknown tier message. `?url=/nope.spz` shows a load error and adds a line with `error` set to `media/spike-xr-results.jsonl`. Stop the server. Write in the pull request what each browser showed; Safari is checked by eye if it cannot be scripted.

- [ ] **Step 6: Commit**

```bash
git add spike/xr/index.html spike/xr/main.js spike/xr/record.mjs spike/xr/record.test.mjs spike/xr/README.md
git commit -m "Add the WebXR spike page with a 20 second look-around measurement"
```

---

### Task 5: Voice probe

**Files:**
- Create: `spike/xr/voice.mjs`, `spike/xr/voice.test.mjs`
- Modify: `spike/xr/main.js` (wire the button and the controller trigger)

**Interfaces:**
- Produces: `summarizeVoices(voices: { lang: string, name: string }[]) -> { ttsPtPT: string[], ttsPt: string[], ttsTotal: number }`. `ttsPtPT` holds names whose `lang`, lower-cased with `_` read as `-`, is `pt-pt`. `ttsPt` holds names whose `lang` starts with `pt` and is not `pt-pt`. Names sorted.
- Produces: `pickMimeType(isTypeSupported: (t: string) => boolean) -> string | null`, trying in order `"audio/webm;codecs=opus"`, `"audio/webm"`, `"audio/mp4"`, `"audio/ogg;codecs=opus"`.
- Produces: `probeVoice({ inSession: boolean }) -> Promise<object>`, the browser-only function that builds the `voice` record in spec 6.2: `getUserMedia({ audio: true })`, record 3,000 ms with the picked type, play the blob back through an `Audio` element, read `speechSynthesis.getVoices()` (wait for `voiceschanged` up to 2,000 ms when the list is empty), and set `speechRecognition` to whether `SpeechRecognition` or `webkitSpeechRecognition` exists. Any failure sets `error` and returns the record.

- [ ] **Step 1: Write the failing tests:**
  - `summarizeVoices([{ lang: "pt-PT", name: "Joana" }, { lang: "pt_BR", name: "Luciana" }, { lang: "en-US", name: "Sam" }, { lang: "PT-pt", name: "Catarina" }])` deep-equals `{ ttsPtPT: ["Catarina", "Joana"], ttsPt: ["Luciana"], ttsTotal: 4 }`.
  - `summarizeVoices([])` deep-equals `{ ttsPtPT: [], ttsPt: [], ttsTotal: 0 }`.
  - `pickMimeType((t) => t === "audio/mp4") === "audio/mp4"`; `pickMimeType(() => true) === "audio/webm;codecs=opus"`; `pickMimeType(() => false) === null`.

- [ ] **Step 2: Run and see them fail**

Run: `node --test spike/xr/`
Expected: FAIL in `voice.test.mjs` only.

- [ ] **Step 3: Implement `voice.mjs`** and wire it: the "Test the microphone" button runs `probeVoice({ inSession: false })`; inside a session, the first controller `select` event (`renderer.xr.getController(0)` and `(1)`) runs `probeVoice({ inSession: true })` once. Both POST the record and show it in the readout.

- [ ] **Step 4: Run and see them pass**

Run: `node --test spike/xr/`
Expected: `fail 0`.

- [ ] **Step 5: Desktop check.** With the server from task 4 step 5, press "Test the microphone" in Chrome and in Safari, allow the microphone, speak. Expected: playback is heard, a `voice` line with `micGranted: true` lands in `media/spike-xr-results.jsonl`. Deny the microphone once: the line has `micGranted: false` and the page keeps running. Stop the server.

- [ ] **Step 6: Commit**

```bash
git add spike/xr/voice.mjs spike/xr/voice.test.mjs spike/xr/main.js
git commit -m "Add a voice probe to the XR spike, started by button or controller trigger"
```

---

### Task 6: Headset session and results note [NEEDS NICK, HEADSET]

**Files:**
- Create: `docs/spikes/webxr-quest3-results.md`
- Modify: `docs/implementation-plan.md` (Task 27: add a "Status" line with the date and the decision)

Steps 1 and 2 run without the headset. Steps 3 to 7 need Nick wearing the Quest 3; the executor prepares the server and reads the results file.

- [ ] **Step 1: Write the note template** with these sections: Decision (empty), Setup (Quest 3 browser version from the record's `userAgent`, Mac as server, Wi-Fi, path used), Frame rate table (columns: tier, reference space, splats, load s, session Hz, avg fps, min fps, p5 fps, duration s, go rule met), Voice table (in session, mic, recorder type, played back, pt-PT voices, pt voices, speech recognition), Comfort (rating 1 to 5 per reference space, Nick's words), Not covered, Raw records (`media/spike-xr-results.jsonl`, ignored).

- [ ] **Step 2: Start the server for the headset.** Run `./spike/xr/make-cert.sh` (Mac LAN address) and `python3 spike/viewer/serve.py --dir spike/xr --host 0.0.0.0 --port 5443 --cert media/certs/spike.crt --key media/certs/spike.key --results-name spike-xr-results.jsonl` in the background. Tell Nick the URL `https://<Mac LAN address>:5443/?tier=500k` in chat only, not in a file.

- [ ] **Step 3 (Nick): Open the page in the Quest browser** and accept the certificate warning. Expected: the readout shows load time and splat count, and "Enter VR" is offered. If the page says VR is not supported, stop: record it, and ask Nick whether to use the USB fallback (spec 6.4).

- [ ] **Step 4 (Nick): Test the microphone on the page first,** before entering VR, so the permission prompt never appears inside a session: press "Test the microphone", allow it, say a short sentence in Portuguese, listen to the playback.

- [ ] **Step 5 (Nick): Measure each tier and test voice in VR.** For `?tier=500k`, `?tier=100k`, `?tier=500k&ref=floor`: wait for the splat count, Enter VR, sit still, and after the first buzz on the controllers look slowly left, right, up and down until the second buzz (about 20 seconds; if the controllers do not buzz, count 25 seconds). Then press the trigger once, say a short sentence, listen to the playback, and leave VR. Rate comfort from 1 to 5 for `local` and for `local-floor`. A run that ends early reads "too short to judge" and is run again.

- [ ] **Step 6: Stop the server** and read `media/spike-xr-results.jsonl`. Expected: three `xr-turn` lines and four `voice` lines (one page, three in VR) from the headset user agent, and no `xr-error` line.

- [ ] **Step 7: Fill the note from the records only.** Apply the go rule from spec 6.5 as Nick confirmed it. Write the decision on the first line: go (with the tier and reference space to use) or no-go (with the reason). Paste no IP address. Add the status line to Task 27 in `docs/implementation-plan.md`.

- [ ] **Step 8: Commit**

```bash
git add docs/spikes/webxr-quest3-results.md docs/implementation-plan.md
git commit -m "Record the Quest 3 WebXR spike results and decision"
```

**Check (from plan task 27):** a short results note with fps per tier and a go or no-go. No product work before the note exists.
