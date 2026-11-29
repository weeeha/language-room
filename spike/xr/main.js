// Quest 3 WebXR spike (docs/spec-webxr-spike.md, plan task 27).
// Loads one splat, enters VR through Spark's SparkXr, measures 20 s of frames, POSTs
// records to /results. Usage: ?tier=500k | 100k, &ref=floor, &url=<splat>.
// Records are mirrored on window.spikeXr so they can be read from the console.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { PackedSplats, SparkRenderer, SparkXr, SplatMesh } from "@sparkjsdev/spark";
import { parseTierParams } from "./tiers.mjs";
import { summarizeFrames } from "./stats.mjs";
import { thinSplats } from "./thin.mjs";
import { buildTurnRecord } from "./record.mjs";
import { meetsGoRule } from "./gorule.mjs";
import { describeVoice, probeVoice } from "./voice.mjs";

// SparkXr's own default. Recorded with each run because fps depends on it.
const FRAMEBUFFER_SCALE = 0.5;


const readout = document.getElementById("readout");
const micButton = document.getElementById("mic");
const params = parseTierParams(location.search);
const state = (window.spikeXr = { params, vr: "checking", load: null, measuring: null, turns: [], voices: [] });

function show() {
  if (params.error) { readout.textContent = params.error; return; }
  const l = state.load;
  const lines = [
    `tier      ${params.tier}${params.targetSplats ? ` (thinned to ${params.targetSplats.toLocaleString("en-US")})` : ""}`,
    `space     ${params.refSpace}`,
    `file      ${params.url.split("/").pop()}`,
    `load      ${l?.loadMs != null ? (l.loadMs / 1000).toFixed(2) + " s" : l?.error ? "failed" : "loading..."}`,
    `splats    ${l?.splats ? l.splats.toLocaleString("en-US") : "?"}`,
    `VR        ${state.vr}`,
  ];
  if (l?.error) lines.push(`error     ${l.error}`);
  if (state.measuring) lines.push(`measuring ${state.measuring}`);
  for (const t of state.turns.filter((x) => !x.error)) {
    const g = meetsGoRule(t);
    lines.push(`result    avg ${t.avgFps} / p5 ${t.p5Fps} / min ${t.minFps} fps over ${(t.durationMs / 1000).toFixed(1)} s at ${g.hz} Hz${g.assumedHz ? " (assumed)" : ""}: ${g.ok ? "meets" : "misses"} the go rule (avg ${g.needAvg}, p5 ${g.needP5})`);
  }
  for (const v of state.voices) lines.push(`voice     ${v.summary}`);
  readout.textContent = lines.join("\n");
}

function post(record) {
  fetch("/results", { method: "POST", body: JSON.stringify(record) }).catch(() => {});
}

async function runVoiceProbe(inSession) {
  micButton.disabled = true;
  const record = await probeVoice({ inSession });
  state.voices.push({ ...record, summary: describeVoice(record) });
  post(record);
  micButton.disabled = false;
  show();
}

micButton.addEventListener("click", () => runVoiceProbe(false));
micButton.disabled = false;

// Inside a session the page's buttons are out of reach, so the first trigger press runs the probe once.
let voiceInThisSession = false;
let triggersWired = false;
function onSessionStart(renderer) {
  voiceInThisSession = false;
  if (triggersWired) return;
  triggersWired = true;
  for (const i of [0, 1]) {
    renderer.xr.getController(i).addEventListener("select", () => {
      if (voiceInThisSession) return;
      voiceInThisSession = true;
      runVoiceProbe(true);
    });
  }
}

if (params.error) {
  show();
} else {
  start();
}

function start() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.01, 1000);
  const renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  document.body.prepend(renderer.domElement);

  // As in Spark's WebXR example: the camera and renderer sit in a frame that XR moves.
  const localFrame = new THREE.Group();
  scene.add(localFrame);
  localFrame.add(new SparkRenderer({ renderer, maxStdDev: Math.sqrt(5) }));
  localFrame.add(camera);

  // Desktop look-around, as in the phase 0 page.
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0, -0.1);
  controls.update();
  addEventListener("resize", () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  state.load = { url: params.url, splats: 0, loadMs: null, error: null };
  const started = performance.now();
  const full = new SplatMesh({ url: params.url });
  // Marble uses OpenCV axes (y down, z forward). A half turn about x converts to three.js axes.
  full.quaternion.set(1, 0, 0, 0);
  scene.add(full);
  full.initialized
    .then(async () => {
      let mesh = full;
      let splats = full.numSplats;
      if (params.targetSplats) {
        const packed = new PackedSplats({ maxSplats: params.targetSplats });
        // SplatMesh does not fill numSplats when built from packedSplats, so count the kept splats here.
        splats = thinSplats(full, params.targetSplats, packed);
        mesh = new SplatMesh({ packedSplats: packed });
        mesh.quaternion.set(1, 0, 0, 0);
        await mesh.initialized;
        scene.remove(full);
        full.dispose();
        scene.add(mesh);
      }
      state.load.loadMs = Math.round(performance.now() - started);
      state.load.splats = splats;
      show();
    })
    .catch((err) => {
      state.load.error = String(err?.message ?? err);
      const record = buildTurnRecord(params, state.load, { refSpace: params.refSpace, framebufferScale: FRAMEBUFFER_SCALE }, summarizeFrames([], 0), navigator.userAgent);
      state.turns.push(record);
      post(record);
      show();
    });

  let run = null;
  function finish() {
    if (!run) return;
    const session = renderer.xr.getSession();
    const elapsed = run.times.length ? Math.round(run.times.at(-1) - run.times[0]) : 0;
    const summary = summarizeFrames(run.times, elapsed);
    const record = buildTurnRecord(params, state.load, {
      refSpace: params.refSpace,
      framebufferScale: FRAMEBUFFER_SCALE,
      frameRate: session?.frameRate ?? run.frameRate,
      supportedFrameRates: session?.supportedFrameRates ?? run.supportedFrameRates,
    }, summary, navigator.userAgent);
    run = null;
    state.measuring = null;
    state.turns.push(record);
    post(record);
    show();
  }

  new SparkXr({
    renderer,
    mode: "vr",
    enableHands: false,
    elementId: "enter-vr",
    referenceSpaceType: params.refSpace,
    frameBufferScaleFactor: FRAMEBUFFER_SCALE,
    onReady(supported) {
      state.vr = supported ? "ready, press Enter VR" : "Immersive VR: not supported in this browser";
      show();
    },
    onEnterXr() {
      const session = renderer.xr.getSession();
      state.vr = "in session";
      run = { begin: performance.now() + params.settleMs, times: [], frameRate: session?.frameRate, supportedFrameRates: session?.supportedFrameRates };
      state.measuring = "sit still for 2 s, then look slowly left, right, up and down";
      onSessionStart(renderer);
      show();
    },
    onExitXr() {
      state.vr = "ready, press Enter VR";
      finish();
    },
  });

  renderer.setAnimationLoop((time, xrFrame) => {
    if (run && xrFrame && time >= run.begin) {
      run.times.push(time);
      if (time - run.times[0] >= params.durationMs) finish();
    }
    if (!renderer.xr.isPresenting) controls.update();
    renderer.render(scene, camera);
  });
}
