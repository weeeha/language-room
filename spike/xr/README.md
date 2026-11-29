# Quest 3 WebXR spike (plan task 27)

A throwaway page that loads one Gaussian splat, enters VR through Spark's `SparkXr`, and measures 20 seconds of frames inside the headset. It also checks the microphone and speech voices in the headset browser. Spec: [docs/spec-webxr-spike.md](../../docs/spec-webxr-spike.md). Plan: [docs/plan-webxr-spike.md](../../docs/plan-webxr-spike.md). Results go to `docs/spikes/webxr-quest3-results.md` (task 6).

Nothing here is used by the app in `src/`.

## What it records

Each run POSTs a JSON record to `/results`, and `spike/viewer/serve.py` appends it to `media/spike-xr-results.jsonl` (ignored by git).

- `xr-turn`: tier, splat count, load time, reference space, framebuffer scale, the headset's frame rate when the browser reports it, and average, minimum and 5th percentile fps over the measured time. A run that ends early (headset off, system menu opened) keeps its real duration.
- `voice`: microphone permission, recorder type, whether the recording played back, pt-PT and other pt speech voices, and whether speech recognition exists.

The readout says whether each run meets the go rule. The rule's numbers live in [gorule.mjs](gorule.mjs) and nowhere else: 90 percent of the headset frame rate on average, 75 percent at the 5th percentile, 72 Hz when the browser does not say. These are assumed until Nick confirms them.

## Page options

- `?tier=500k` (default): the phase 0 painted bedroom sample, 500,000 splats, loaded by URL.
- `?tier=100k`: the same file with every fifth splat kept. It costs the GPU like a 100k file but looks much noisier than a real 100k export, so read fps from it, never looks.
- `&ref=floor`: `local-floor` reference space instead of `local` (the origin at the head's starting point, like Marble's spawn).
- `&url=<splat>`: another file, for example one in `media/` served at `/media/`.

SparkXr renders at half the framebuffer resolution by default (`frameBufferScaleFactor` 0.5). The page keeps that and records it.

## Run it on the Mac

```bash
./spike/xr/make-cert.sh 127.0.0.1
```

```bash
python3 spike/viewer/serve.py --dir spike/xr --port 5443 --cert media/certs/spike.crt --key media/certs/spike.key --results-name spike-xr-results.jsonl
```

Open `https://127.0.0.1:5443/?tier=500k` and accept the certificate warning. A desktop browser shows "Immersive VR: not supported in this browser". That is expected and says nothing about the headset.

## Run it for the headset

The Quest reaches the Mac over Wi-Fi, so the server has to listen on the local network and serve HTTPS (WebXR needs a secure context).

```bash
./spike/xr/make-cert.sh
```

```bash
python3 spike/viewer/serve.py --dir spike/xr --host 0.0.0.0 --port 5443 --cert media/certs/spike.crt --key media/certs/spike.key --results-name spike-xr-results.jsonl
```

In the Quest browser open `https://<Mac LAN address>:5443/?tier=500k` (the address `make-cert.sh` printed) and accept the warning once.

While it runs with `--host 0.0.0.0`, anyone on the same network can read `spike/xr/` and `media/`, and post to `/results`. Start it only for the session and stop it with Ctrl-C right after.

The certificate and key are written to `media/certs/`, which git ignores. Nothing goes into the system keychain.

## Tests

```bash
node --test spike/xr/
```

```bash
python3 -m unittest discover -s spike/viewer -p "test_*.py"
```

## Pinned versions

three.js 0.180.0 and Spark 2.4.0, the same URLs as `spike/viewer/index.html`. Spark 2.4.0 exports `SparkXr`, checked in the module source on 2026-11-29.
