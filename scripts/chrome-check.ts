// Browser check in real Google Chrome over the DevTools protocol, no extra dependency.
// 1. Library, brief and play page at 375 px (emulated device) and 1280 px, light and dark:
//    prints page width against viewport width and saves a screenshot of each.
// 2. Plays the café scenario by typing three lines and checks that it ends by goal and the recap opens.
// Needs the proxy, the dev server and the local model running (see README, "Run it locally").
// Usage: npm run check:chrome [-- --out <folder>]   (default folder: media/chrome-check, ignored by git)
// Exits 1 when a page scrolls sideways or the conversation does not end by goal.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = process.env.APP_URL ?? "http://localhost:5187";
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9333 + Math.floor(Math.random() * 500);
const outArg = process.argv.indexOf("--out");
const OUT = outArg > 0 ? (process.argv[outArg + 1] as string) : "media/chrome-check";
mkdirSync(OUT, { recursive: true });

const profile = mkdtempSync(join(tmpdir(), "lr-chrome-"));
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "--no-first-run", "about:blank"], {
  stdio: "ignore",
});
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function pageSocket(): Promise<WebSocket> {
  for (let i = 0; i < 50; i += 1) {
    try {
      const list = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
      const page = list.find((t) => t.type === "page");
      if (page) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((ok, fail) => {
          ws.onopen = ok;
          ws.onerror = fail;
        });
        return ws;
      }
    } catch {
      // Chrome is still starting.
    }
    await sleep(200);
  }
  throw new Error("Chrome did not open a DevTools page");
}

const ws = await pageSocket();
let nextId = 1;
const pending = new Map<number, (v: { result?: unknown; error?: { message: string } }) => void>();
ws.onmessage = (m) => {
  const msg = JSON.parse(String(m.data)) as { id?: number; result?: unknown; error?: { message: string } };
  if (msg.id !== undefined) pending.get(msg.id)?.(msg);
};
async function send<T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> {
  const id = nextId++;
  const reply = await new Promise<{ result?: unknown; error?: { message: string } }>((r) => {
    pending.set(id, r);
    ws.send(JSON.stringify({ id, method, params }));
  });
  pending.delete(id);
  if (reply.error) throw new Error(`${method}: ${reply.error.message}`);
  return reply.result as T;
}
async function evaluate<T>(expression: string): Promise<T> {
  const r = await send<{ result: { value: T }; exceptionDetails?: { text: string } }>("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
  return r.result.value;
}
async function open(path: string, settleMs: number): Promise<void> {
  await send("Page.navigate", { url: APP + path });
  await sleep(settleMs);
}

await send("Page.enable");
await send("Runtime.enable");
const version = await send<{ product: string }>("Browser.getVersion");
console.log(`browser: ${version.product}`);

let problems = 0;
const pages = [
  ["library", "/"],
  ["brief", "/s/lisbon-cafe-pt"],
  ["play", "/s/lisbon-cafe-pt/play"],
] as const;
for (const width of [375, 1280]) {
  await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 768 });
  for (const scheme of ["light", "dark"]) {
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
    for (const [name, path] of pages) {
      await open(path, name === "play" ? 6000 : 1500);
      const m = await evaluate<{ inner: number; scroll: number; bg: string; h1: string }>(
        `({ inner: innerWidth, scroll: document.documentElement.scrollWidth, bg: getComputedStyle(document.body).backgroundColor, h1: document.querySelector("h1")?.textContent ?? "" })`,
      );
      const shot = await send<{ data: string }>("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
      const file = join(OUT, `chrome-${name}-${width}-${scheme}.png`);
      writeFileSync(file, Buffer.from(shot.data, "base64"));
      const ok = m.inner === width && m.scroll <= m.inner;
      if (!ok) problems += 1;
      console.log(`${ok ? "ok  " : "FAIL"} ${name} ${width} ${scheme}: viewport ${m.inner}, page width ${m.scroll}, background ${m.bg}, h1 "${m.h1}"`);
    }
  }
}

// Play the café scenario by typing. Same three lines as the steps judge case "asks for the bill and thanks".
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
await open("/s/lisbon-cafe-pt/play", 8000);
const say = `async (text) => {
  const input = document.getElementById("typed-line");
  // Done when a new character line has text and the input is enabled again (it is disabled while a reply streams).
  const chars = () => [...document.querySelectorAll("li.line-char .say")];
  const n0 = chars().length; const t0 = performance.now();
  input.value = text; input.dispatchEvent(new Event("input", { bubbles: true })); input.closest("form").requestSubmit();
  while (performance.now() - t0 < 90000) {
    await new Promise((r) => setTimeout(r, 300));
    const all = chars();
    if (all.length > n0 && all[all.length - 1].textContent.trim() !== "" && !input.disabled) return Math.round(performance.now() - t0);
  }
  return -1;
}`;
for (const line of ["Bom dia.", "Queria um café e um pastel de nata, por favor.", "A conta, por favor. Obrigado."]) {
  const ms = await evaluate<number>(`(${say})(${JSON.stringify(line)})`);
  if (ms < 0) problems += 1;
  console.log(ms < 0 ? `FAIL typed "${line}", no character answer within 90 s` : `typed "${line}", character answered in ${ms} ms`);
  await sleep(1500);
}
let ended = false;
for (let i = 0; i < 40 && !ended; i += 1) {
  ended = await evaluate<boolean>(`document.querySelector("main").innerText.includes("You finished every goal step.")`);
  if (!ended) await sleep(500);
}
console.log(`${ended ? "ok  " : "FAIL"} conversation ended by goal`);
if (!ended) problems += 1;
if (ended) {
  // The recap waits for the correction checker, which takes about 25 s on the local model.
  await evaluate(`[...document.querySelectorAll("a")].find((a) => a.textContent.includes("Open recap")).click()`);
  let headings: string[] = [];
  for (let i = 0; i < 120; i += 1) {
    await sleep(1000);
    headings = await evaluate<string[]>(`[...document.querySelectorAll("main h2")].map((h) => h.textContent)`);
    if (headings.includes("Transcript")) break;
  }
  const recapOk = ["Phrases used", "Mistakes", "Phrases to practise", "Transcript"].every((h) => headings.includes(h));
  console.log(`${recapOk ? "ok  " : "FAIL"} recap headings: ${headings.join(", ")}`);
  if (!recapOk) problems += 1;
  const shot = await send<{ data: string }>("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(OUT, "chrome-recap-1280-light.png"), Buffer.from(shot.data, "base64"));
}

ws.close();
chrome.kill();
await sleep(300);
rmSync(profile, { recursive: true, force: true });
console.log(`screenshots in ${OUT}; ${problems === 0 ? "no problems" : `${problems} problem(s)`}`);
process.exit(problems === 0 ? 0 : 1);
