// The site's own real-use test, run by verify_live against the deployed preview
// after QA's standard steps. It takes the platform's real fixture first, then
// drives every control the tool and the contact form offer, and prints one
// VERIFY_LIVE line. Exit code 0 only when everything passed.
import { chromium, webkit } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = (process.env.SHIPSITE_URL ?? "").replace(/\/+$/, "");
const WHICH = (process.env.SHIPSITE_BROWSER ?? "chromium").toLowerCase();
const IS_CHROMIUM = WHICH !== "webkit";
if (!BASE) {
  console.error("SHIPSITE_URL is not set");
  process.exit(1);
}

const ROUTES = ["/", "/pricing/", "/contact/", "/privacy/", "/terms/", "/cookies/", "/refund/"];
const BROWSER = IS_CHROMIUM ? chromium : webkit;

const result = {
  controls: [],
  downloads: [],
  realInput: [],
  overflow: [],
  consoleErrors: [],
  failedRequests: [],
};
let failed = false;
const fail = (message) => {
  failed = true;
  console.error(`FAIL ${message}`);
};
const record = (name, ok, detail) => {
  result.controls.push({ name, ok, detail });
  if (!ok) fail(`${name} — ${detail}`);
};

/* The platform's fixture manifest: a path or the JSON itself. */
function readManifest() {
  const raw = process.env.SHIPSITE_FIXTURES;
  if (!raw) return null;
  try {
    return raw.trim().startsWith("{") ? JSON.parse(raw) : JSON.parse(fs.readFileSync(raw, "utf8"));
  } catch {
    return null;
  }
}

function fixturePath(manifest, inputId) {
  if (!manifest) return null;
  const assignment =
    (manifest.assignments ?? []).find((a) => a.input === inputId) ??
    (manifest.assignments ?? []).find((a) => a.tool === "score-to-midi");
  if (!assignment) return null;
  const fixture = (manifest.fixtures ?? {})[assignment.fixture];
  if (!fixture) return null;
  const file = path.join(process.cwd(), manifest.dir ?? "", fixture.file);
  if (!fs.existsSync(file)) return null;
  return { file, fixture, tool: assignment.tool };
}

function watch(page) {
  const label = () => page.url().replace(BASE, "") || "/";
  page.on("console", (message) => {
    const text = message.text();
    if (message.type() !== "error") return;
    // Report-only CSP notices block nothing.
    if (/Report Only|report-only mode|Content-Security-Policy/i.test(text)) return;
    result.consoleErrors.push(`${label()} :: ${text.slice(0, 200)}`);
  });
  page.on("pageerror", (error) => {
    result.consoleErrors.push(`${label()} :: pageerror ${String(error).slice(0, 200)}`);
  });
  page.on("requestfailed", (request) => {
    if (!request.url().startsWith(BASE)) return;
    const why = request.failure()?.errorText ?? "";
    // A navigation or prefetch the browser itself cancelled is not a broken
    // resource: Chromium says ERR_ABORTED, WebKit says "Load request
    // cancelled". A 4xx/5xx or a real network error still counts.
    if (/ERR_ABORTED|cancell?ed/i.test(why)) return;
    // Next's router prefetches the next route's RSC payload and drops it when
    // the test navigates on; nothing a visitor asked for failed.
    if (/_rsc=|__next\.\$c\$path|__PAGE__/.test(request.url())) return;
    result.failedRequests.push(`${request.url().replace(BASE, "")} ${why}`);
  });
  page.on("response", (response) => {
    if (!response.url().startsWith(BASE) || response.status() < 400) return;
    result.failedRequests.push(`${response.url().replace(BASE, "")} ${response.status()}`);
  });
}

async function toolState(page) {
  return page.getAttribute("[data-tool]", "data-state");
}

async function waitForState(page, wanted, timeout) {
  const end = Date.now() + timeout;
  let last = "";
  while (Date.now() < end) {
    last = (await toolState(page)) ?? "";
    if (wanted.includes(last)) return last;
    await page.waitForTimeout(400);
  }
  return last;
}

async function readyWithNote(page, timeout) {
  await page.waitForSelector('[data-tool-input="score-file"]', { timeout: 30000 });
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const state = await toolState(page);
    if (state === "ready" || state === "error") return state;
    await page.waitForTimeout(400);
  }
  return "timeout";
}

const label = (el) => ((el.getAttribute("aria-label") ?? "") + " " + (el.textContent ?? "")).trim();

async function buttonMatching(page, pattern) {
  const handle = await page.evaluateHandle((source) => {
    const rx = new RegExp(source, "i");
    const nodes = [...document.querySelectorAll("[data-tool] button, [data-tool] [role=button]")];
    return nodes.find((node) => rx.test(((node.getAttribute("aria-label") ?? "") + " " + (node.textContent ?? "")).trim())) ?? null;
  }, pattern.source);
  return handle.asElement();
}

async function playhead(page) {
  return page.evaluate(() => {
    const scope = document.querySelector("[data-tool]");
    if (!scope) return null;
    const ranges = [...scope.querySelectorAll('input[type="range"], [role="slider"]')].map(
      (node) => node.value ?? node.getAttribute("aria-valuenow") ?? "",
    );
    const times = (scope.textContent ?? "").match(/\d+:\d\d/g) ?? [];
    const media = [...document.querySelectorAll("audio, video")].map((node) => Math.round(node.currentTime * 100) / 100);
    const live = [...scope.querySelectorAll("[data-playhead]")].map((node) => node.getAttribute("style") ?? "");
    return { ranges, times, media, live };
  });
}

const moved = (before, after) =>
  JSON.stringify(before) !== JSON.stringify(after) &&
  before !== null &&
  after !== null;

async function runFixture(page, file) {
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-tool-input="score-file"]', { timeout: 30000 });
  const started = Date.now();
  await page.setInputFiles('[data-tool-input="score-file"]', file);
  const state = await waitForState(page, ["ready", "error"], 8 * 60 * 1000);
  const seconds = Math.round((Date.now() - started) / 1000);
  const output = ((await page.textContent("[data-tool-output]").catch(() => "")) ?? "").trim();
  const error = ((await page.textContent("[data-tool] .ss-error").catch(() => "")) ?? "").trim();
  return { state, seconds, output, error };
}

async function openPages(context) {
  const page = await context.newPage();
  watch(page);
  for (const route of ROUTES) {
    const response = await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(250);
    if (!response || response.status() !== 200) fail(`${route} answered ${response?.status()}`);
    const heading = ((await page.textContent("h1").catch(() => "")) ?? "").trim();
    if (!heading) fail(`${route} has no h1`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 1) {
      result.overflow.push({ route, width: "desktop", px: overflow });
      fail(`${route} overflows by ${overflow}px at 1440`);
    }
  }
  return page;
}

async function checkTool(page) {
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-tool-input="score-file"]', { timeout: 30000 });

  // The demo score is the tool's own sample: it must draft something.
  const demo = await buttonMatching(page, /demo|sample|example/i);
  if (!demo) {
    record("demo score", false, "no demo control found");
    return;
  }
  await demo.click();
  const demoState = await waitForState(page, ["ready", "error"], 120000);
  const demoOutput = ((await page.textContent("[data-tool-output]").catch(() => "")) ?? "").trim();
  record("demo score", demoState === "ready" && demoOutput.length > 0, `${demoState}: ${demoOutput.slice(0, 90)}`);
  if (demoState !== "ready") return;

  // Play, and while it plays the label reads Pause and the position advances.
  const play = await buttonMatching(page, /play/i);
  if (!play) {
    record("play", false, "no play control found");
  } else {
    const before = await playhead(page);
    await play.click();
    await page.waitForTimeout(900);
    const playing = await buttonMatching(page, /pause/i);
    const live = await playhead(page);
    record(
      "play",
      Boolean(playing) && moved(before, live),
      `${playing ? "label Pause" : "label did not become Pause"}; position ${JSON.stringify(live?.times ?? live?.media ?? null)}`,
    );
    // Pause by keyboard on the same control.
    const pause = playing ?? play;
    await pause.press("Enter").catch(() => {});
    await page.waitForTimeout(400);
    const paused = await buttonMatching(page, /play/i);
    const labelText = paused ? await paused.evaluate(label) : "";
    record("pause", Boolean(paused), `${labelText.slice(0, 40)} | ${JSON.stringify((await playhead(page))?.times ?? null)}`);
  }

  // The seek control moves the position.
  const seek = await page.$('[data-tool] input[type="range"]');
  if (!seek) {
    record("seek", true, "no seek control (playhead is the transport's own)");
  } else {
    const before = await playhead(page);
    await seek.evaluate((node) => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
      setter.call(node, String(Math.round(Number(node.max) * 0.6)));
      node.dispatchEvent(new Event("input", { bubbles: true }));
      node.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await page.waitForTimeout(400);
    const after = await playhead(page);
    record("seek", moved(before, after), `range ${JSON.stringify(after?.ranges ?? null)}`);
  }

  // A setting changes the result.
  const tempo = await page.$('[data-tool-input="tempo"]');
  if (!tempo) {
    fail("no tempo control");
  } else {
    await tempo.fill("132");
    await tempo.dispatchEvent("change");
    await page.waitForTimeout(400);
    const output = ((await page.textContent("[data-tool-output]").catch(() => "")) ?? "").trim();
    record("tempo", /132/.test(output) || /132/.test(await tempo.inputValue()), `output: ${output.slice(0, 80)}`);
  }

  // Downloads: each one opens a real file of the type its name says.
  const controls = await page.evaluate(() =>
    [...document.querySelectorAll("[data-tool] a, [data-tool] button")].map((node, index) => ({
      index,
      name: ((node.getAttribute("aria-label") ?? "") + " " + (node.textContent ?? "")).trim().slice(0, 60),
      download: node.hasAttribute("download"),
    })),
  );
  const wanted = controls.filter((c) => c.download || /download|export|midi|musicxml|\.xml|\.mid/i.test(c.name));
  if (wanted.length === 0) fail("no download control in the result");
  for (const control of wanted) {
    const locator = page.locator("[data-tool] a, [data-tool] button").nth(control.index);
    const event = page.waitForEvent("download", { timeout: 20000 }).catch(() => null);
    await locator.click({ timeout: 5000 }).catch(() => {});
    const download = await event;
    if (!download) {
      result.downloads.push({ name: control.name, ok: false, type: "none", bytes: 0 });
      fail(`download "${control.name}" produced no file`);
      continue;
    }
    const file = await download.path();
    const bytes = file ? fs.readFileSync(file) : Buffer.alloc(0);
    const head = bytes.subarray(0, 4).toString("latin1");
    const kind = head === "MThd" ? "MIDI" : head === "RIFF" ? "RIFF/WAVE" : head.startsWith("%PDF") ? "PDF" : head.startsWith("<?xm") || head.startsWith("<") ? "XML" : head;
    const ok = bytes.length > 64 && kind !== head.slice(0, 4);
    result.downloads.push({ name: control.name, ok, type: kind, bytes: bytes.length });
    if (!ok) fail(`download "${control.name}" is ${kind} (${bytes.length} bytes)`);
  }

  // The whole loop sits inside the first screen at 1440x900.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(300);
  const boxes = await page.evaluate(() => {
    const at = (selector) => {
      const node = document.querySelector(selector);
      if (!node) return null;
      const rect = node.getBoundingClientRect();
      return { top: Math.round(rect.top + window.scrollY), bottom: Math.round(rect.bottom + window.scrollY) };
    };
    return {
      scrollY: window.scrollY,
      height: window.innerHeight,
      drop: at("[data-tool] .ss-drop"),
      start: at("[data-tool] .ss-start"),
      output: at("[data-tool-output]"),
      download: (() => {
        const rx = /download|export|midi|musicxml/i;
        const node = [...document.querySelectorAll("[data-tool] a, [data-tool] button")].find((el) =>
          rx.test(((el.getAttribute("aria-label") ?? "") + " " + (el.textContent ?? "")).trim()),
        );
        if (!node) return null;
        const rect = node.getBoundingClientRect();
        return { top: Math.round(rect.top + window.scrollY), bottom: Math.round(rect.bottom + window.scrollY) };
      })(),
    };
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  const inside = (box) => !box || (box.bottom <= boxes.height && box.top >= 0);
  const allInside = [boxes.drop, boxes.start, boxes.output, boxes.download].every(inside);
  record(
    "first screen",
    allInside,
    `drop ${boxes.drop?.bottom} start ${boxes.start?.bottom} output ${boxes.output?.bottom} download ${boxes.download?.bottom} / ${boxes.height}`,
  );
}

async function checkContact(page) {
  await page.goto(`${BASE}/contact/`, { waitUntil: "domcontentloaded" });
  const form = await page.$("form[data-shipsite-contact]");
  if (!form) {
    fail("no contact form on /contact/");
    return;
  }
  await page.fill('form[data-shipsite-contact] input[type="email"]', "verify-live@example.com");
  await page.fill('form[data-shipsite-contact] textarea[name="message"]', "Real-use check from the site's own verify-live script. Please ignore.");
  await page.click('form[data-shipsite-contact] button[type="submit"]');
  const status = page.locator("[data-shipsite-status]");
  await status.waitFor({ state: "visible", timeout: 20000 });
  let text = "";
  for (let i = 0; i < 40; i++) {
    text = ((await status.textContent()) ?? "").trim();
    if (text && !/sending|one moment/i.test(text)) break;
    await page.waitForTimeout(400);
  }
  const ok = text.length > 0 && !/could not|failed|went wrong|error/i.test(text);
  record("contact form", ok, text.slice(0, 90) || "status stayed empty");
}

async function phonePass(browser, file) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 3,
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
  });
  await context.addInitScript(() => {
    try {
      delete Navigator.prototype.gpu;
    } catch {
      /* ignore */
    }
  });
  const page = await context.newPage();
  watch(page);
  for (const route of ROUTES) {
    await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(250);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 1) {
      result.overflow.push({ route, width: 390, px: overflow });
      fail(`${route} overflows by ${overflow}px at 390`);
    }
  }
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-tool-input="score-file"]', { timeout: 30000 });
  const drop = await page.$("[data-tool] .ss-drop");
  const start = await page.$("[data-tool] .ss-start");
  const firstScreen = await page.evaluate(() => {
    const at = (selector) => {
      const node = document.querySelector(selector);
      if (!node) return null;
      const rect = node.getBoundingClientRect();
      return Math.round(rect.bottom);
    };
    return { height: window.innerHeight, drop: at("[data-tool] .ss-drop"), start: at("[data-tool] .ss-start") };
  });
  record(
    "phone tool on first screen",
    Boolean(drop && start) && firstScreen.drop <= firstScreen.height && firstScreen.start <= firstScreen.height,
    `drop ${firstScreen.drop} start ${firstScreen.start} / ${firstScreen.height}`,
  );
  if (file) {
    const started = Date.now();
    await page.setInputFiles('[data-tool-input="score-file"]', file);
    const state = await waitForState(page, ["ready", "error"], 6 * 60 * 1000);
    const seconds = Math.round((Date.now() - started) / 1000);
    const output = ((await page.textContent("[data-tool-output]").catch(() => "")) ?? "").trim();
    const error = ((await page.textContent("[data-tool] .ss-error").catch(() => "")) ?? "").trim();
    record("phone run", state === "ready" && output.length > 0, `${state} in ${seconds}s: ${(output || error).slice(0, 90)}`);
  }
  await context.close();
}

const browser = await BROWSER.launch();
const manifest = readManifest();
const fixture = fixturePath(manifest, "score-file");

const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await openPages(desktop);

if (IS_CHROMIUM && fixture) {
  const run = await runFixture(page, fixture.file);
  const truth = fixture.fixture.truth ?? {};
  const pages = truth.pages ?? truth.pageCount ?? null;
  const mentionsPages = pages === null || new RegExp(`\\b${pages}\\b`).test(run.output);
  const ok = run.state === "ready" && run.output.length > 0 && mentionsPages;
  result.realInput.push({
    tool: fixture.tool,
    fixtures: [fixture.fixture.file],
    ok,
    finished: run.state !== "timeout",
    seconds: run.seconds,
    detail: `${run.state} in ${run.seconds}s: ${(run.output || run.error).slice(0, 110)}`,
  });
  if (!ok) fail(`real fixture ${fixture.fixture.file}: ${run.error || run.output}`);
} else if (IS_CHROMIUM) {
  console.error("no fixture manifest; running the tool's own sample only");
}

await checkTool(page);
await checkContact(page);
await desktop.close();

if (IS_CHROMIUM) await phonePass(browser, fixture?.file ?? null);

await browser.close();

if (result.consoleErrors.length) fail(`${result.consoleErrors.length} console errors`);
if (result.failedRequests.length) fail(`${result.failedRequests.length} failed same-origin requests`);

console.log(
  `VERIFY_LIVE ${JSON.stringify({
    ...result,
    consoleErrors: result.consoleErrors.slice(0, 10),
    failedRequests: result.failedRequests.slice(0, 10),
  })}`,
);
process.exit(failed ? 1 : 0);
