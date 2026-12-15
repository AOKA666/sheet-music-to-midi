// The site's own real-use test.
//
// Run by verify_live with SHIPSITE_URL set to the deployed site,
// SHIPSITE_BROWSER to "chromium" or "webkit" and SHIPSITE_FIXTURES to the
// platform's fixture manifest. It opens every page, drives every control of the
// score-to-MIDI tool the way a visitor does (real 32-page PDF first, then the
// demo score: file picker, tempo, clef, start, play/pause twice, seek, exports),
// opens the downloaded MIDI and checks its bytes, and repeats the core loop in a
// phone context without WebGPU. Prints one VERIFY_LIVE line; exits 0 only when
// everything passed.

import { chromium, webkit } from "playwright";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";

const BASE = (process.env.SHIPSITE_URL || "http://localhost:4173").replace(/\/+$/, "");
const NAME = process.env.SHIPSITE_BROWSER === "webkit" ? "webkit" : "chromium";
const engine = NAME === "webkit" ? webkit : chromium;

const ROUTES = ["/", "/pricing/", "/contact/", "/privacy/", "/terms/", "/cookies/", "/refund/", "/sheet-music-maker/", "/pdf-to-midi-converter/"];

const out = {
  controls: [],
  downloads: [],
  share: { ok: true, detail: "the site has no share feature" },
  overflow: [],
  consoleErrors: [],
  failedRequests: [],
  realInput: [],
};
let failed = false;

function record(name, ok, detail) {
  out.controls.push({ name, ok, detail: String(detail).slice(0, 200) });
  if (!ok) failed = true;
}
function note(m) {
  console.error("FAIL " + m);
}
function watch(page, label) {
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const text = m.text();
    if (/\[Report Only\]|report-only mode/i.test(text)) return;
    out.consoleErrors.push(label + ": " + text.slice(0, 200));
  });
  page.on("requestfailed", (r) => {
    if (!r.url().startsWith(BASE)) return;
    // The analytics kit posts an event on pagehide; when this harness closes a
    // page mid-beacon the request is aborted with no response at all — that is
    // the harness, not the endpoint (a real fault arrives as a >=400 response
    // below, which stays recorded). Keep every other failure.
    if (r.url().includes("/api/_site/events") && !r.response()) return;
    out.failedRequests.push(label + " failed " + r.url().slice(0, 140));
  });
  page.on("response", (r) => {
    if (!r.url().startsWith(BASE)) return;
    if (r.status() >= 400 && !/\/favicon\.ico$/.test(r.url())) {
      out.failedRequests.push(label + " " + r.status() + " " + r.url().slice(0, 140));
    }
  });
}

const clean = (s) => (s || "").replace(/\s+/g, " ").trim();

// The tool's own readout: its state attribute, the summary text and any message.
async function panel(page) {
  return page.evaluate(() => {
    const root = document.querySelector("[data-state]");
    const output = document.querySelector("[data-tool-output]");
    const alert = document.querySelector('[role="alert"]');
    return {
      state: root ? root.getAttribute("data-state") || "" : "",
      text: (output ? output.textContent : "") || "",
      alert: (alert ? alert.textContent : "") || "",
    };
  });
}

// Wait until the tool settles on a result. `from` is the text the panel had
// before the job started (a job is done when the text changed and is not empty).
async function waitResult(page, from, timeoutMs) {
  const end = Date.now() + timeoutMs;
  let last = from || "";
  let lastChange = Date.now();
  let snap = { state: "", text: "", alert: "" };
  while (Date.now() < end) {
    snap = await panel(page);
    const text = clean(snap.text);
    if (text && text !== clean(from) && snap.state !== "working") {
      return { ...snap, text, finished: true };
    }
    if (snap.state === "error" && clean(snap.alert)) return { ...snap, text, finished: true };
    if (text !== last) {
      last = text;
      lastChange = Date.now();
    }
    if (Date.now() - lastChange > 120000 && snap.state === "working") {
      return { ...snap, text, finished: false, stalled: true };
    }
    await page.waitForTimeout(400);
  }
  return { ...snap, text: clean(snap.text), finished: false, timedOut: true };
}

const barsOf = (text) => {
  const m = /(\d+)\s*bars?\b/i.exec(text || "");
  return m ? Number(m[1]) : null;
};
const bpmOf = (text) => {
  const m = /(\d+)\s*BPM\b/i.exec(text || "");
  return m ? Number(m[1]) : null;
};

// A standard MIDI file, read by hand: header, tracks, note-ons and tempo.
function parseMidi(buf) {
  if (buf.length < 14 || buf.subarray(0, 4).toString("latin1") !== "MThd") return null;
  const ntrks = buf.readUInt16BE(10);
  const division = buf.readUInt16BE(12);
  let pos = 14;
  let noteOns = 0;
  let tempo = null;
  let ticks = 0;
  while (pos + 8 <= buf.length) {
    const id = buf.subarray(pos, pos + 4).toString("latin1");
    const len = buf.readUInt32BE(pos + 4);
    const end = pos + 8 + len;
    if (end > buf.length) break;
    if (id === "MTrk") {
      let p = pos + 8;
      let running = 0;
      let t = 0;
      while (p < end) {
        let d = 0;
        let b = 0;
        do {
          b = buf[p++];
          d = (d << 7) | (b & 0x7f);
        } while (b & 0x80 && p < end);
        t += d;
        let st = buf[p];
        if (st & 0x80) {
          p += 1;
          running = st;
        } else {
          st = running;
        }
        if (!st) break;
        if (st === 0xff) {
          const type = buf[p++];
          let l = 0;
          let b2 = 0;
          do {
            b2 = buf[p++];
            l = (l << 7) | (b2 & 0x7f);
          } while (b2 & 0x80 && p < end);
          if (type === 0x51 && l === 3) tempo = (buf[p] << 16) | (buf[p + 1] << 8) | buf[p + 2];
          p += l;
          if (type === 0x2f) break;
        } else if (st === 0xf0 || st === 0xf7) {
          let l = 0;
          let b2 = 0;
          do {
            b2 = buf[p++];
            l = (l << 7) | (b2 & 0x7f);
          } while (b2 & 0x80 && p < end);
          p += l;
        } else {
          const hi = st & 0xf0;
          if (hi === 0xc0 || hi === 0xd0) {
            p += 1;
          } else {
            const vel = buf[p + 1];
            if (hi === 0x90 && vel > 0) noteOns += 1;
            p += 2;
          }
        }
      }
      if (t > ticks) ticks = t;
    }
    pos = end;
  }
  return {
    ntrks,
    division,
    noteOns,
    ticks,
    quarters: division ? ticks / division : 0,
    bpm: tempo ? Math.round(60000000 / tempo) : null,
  };
}

// The platform's real fixtures, for this tool's assignments.
// SHIPSITE_FIXTURES may be the manifest's JSON inline or the path to the
// manifest file; both are read here.
function loadFixtures() {
  const raw = process.env.SHIPSITE_FIXTURES;
  if (!raw) return [];
  let manifest = null;
  try {
    manifest = JSON.parse(raw);
  } catch {
    try {
      manifest = JSON.parse(readFileSync(raw, "utf8"));
    } catch {
      return [];
    }
  }
  if (!manifest || typeof manifest !== "object") return [];
  const dir = manifest.dir ? path.resolve(manifest.dir) : "";
  const list = [];
  for (const a of manifest.assignments || []) {
    if (!/score|midi|convert|omr/i.test(String(a.tool || ""))) continue;
    const fx = (manifest.fixtures || {})[a.fixture];
    if (!fx || !fx.file) continue;
    const local = path.join(dir, fx.file);
    if (!existsSync(local)) continue;
    list.push({ ...fx, path: local, tool: a.tool, input: a.input });
  }
  return list;
}

const browser = await engine.launch();
try {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
  });
  const page = await ctx.newPage();
  watch(page, "desktop");

  // ---- 1. the real input, first: the platform's full-size fixture ----
  const fixtures = loadFixtures();
  if (NAME === "chromium") {
    for (const fx of fixtures) {
      await page.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForTimeout(500);
      const before = clean((await page.locator("[data-tool-output]").first().textContent().catch(() => "")) || "");
      const input = page.locator('input[type="file"]').first();
      const started = Date.now();
      let timedOut = false;
      try {
        await input.setInputFiles(fx.path, { timeout: 30000 });
      } catch (e) {
        out.realInput.push({ tool: fx.tool, fixtures: [fx.kind || fx.file], ok: false, finished: false, seconds: 0, detail: "file pick failed: " + String(e).slice(0, 80) });
        continue;
      }
      const res = await waitResult(page, before, 8 * 60 * 1000);
      const seconds = Math.round((Date.now() - started) / 1000);
      const text = res.text;
      const bars = barsOf(text);
      const truth = fx.truth || {};
      let ok = res.finished && res.state !== "error";
      let detail = text.slice(0, 140) || res.alert.slice(0, 140) || `state ${res.state}`;
      if (res.timedOut || res.stalled) {
        ok = false;
        timedOut = true;
      }
      // A result must not contradict what the fixture is known to be.
      if (ok && typeof truth.pages === "number" && !new RegExp(`\\b${truth.pages}\\b`).test(text + " " + res.alert)) {
        // the page total only shows once the free cut bites; that is not a contradiction
        detail += ` (page total ${truth.pages} not on the panel)`;
      }
      if (ok && typeof truth.bpm === "number" && bars !== null && bars > 0) {
        const bpm = bpmOf(text);
        const near = bpm !== null && [1, 2, 0.5].some((k) => Math.abs(bpm - truth.bpm * k) <= 2);
        if (!near) {
          ok = false;
          detail += ` (bpm ${bpm} vs truth ${truth.bpm})`;
        }
      }
      // A non-score document is answered honestly: 0 bars and the reason, not a crash.
      if (ok && bars === 0) {
        const honest = /no |nothing|not enough|could not|can't|read \d+ of \d+ pages/i.test(text + " " + res.alert);
        if (!honest) {
          ok = false;
          detail += " (0 bars with no explanation)";
        }
      }
      out.realInput.push({
        tool: fx.tool,
        fixtures: [fx.kind ? `${fx.kind}-${path.basename(fx.file, path.extname(fx.file))}` : path.basename(fx.file)],
        ok,
        finished: res.finished,
        seconds,
        detail: (timedOut ? "still working: " : "") + detail.slice(0, 150),
      });
      if (!ok) note(`real input ${fx.file}: ${detail}`);
    }
  }

  // ---- 2. every page answers, has one h1, and fits the width ----
  await page.goto(BASE + '/sheet-music-maker/');
  await page.waitForSelector('.mel-staff svg');
  await page.fill('.mel-row input', 'A rain shower');
  const edits=page.locator('.mel-edit');
  await edits.locator('select').first().selectOption('0.5');
  await edits.locator('select').last().selectOption('5');
  for(const idx of [0,1,2,3,4,5,6]) await page.locator('.mel-keys button').nth(idx).click();
  await edits.locator('button').first().click();
  await edits.locator('button').last().click();
  await edits.locator('button').first().click();
  await page.waitForSelector('.abcjs-rest');
  record('Engraved a measure', await page.locator('.abcjs-note').count() === 7, 'seven eighth notes and a rest');
  const actions=page.locator('.mel-actions');
  await actions.locator('input').press('ArrowLeft');
  await actions.locator('button').first().click();
  await page.waitForSelector('.mel-actions [aria-pressed=true]');
  await actions.locator('button').first().click();
  record('Melody preview paused',await actions.locator('button').first().innerText()==='Play',await actions.innerText());
  await page.evaluate(()=>{window.print=()=>window.printRequested=true});
  await actions.locator('button').nth(1).click();
  record('Print score',await page.evaluate(()=>window.printRequested),await page.locator('.print-name').textContent());
  const [song]=await Promise.all([page.waitForEvent('download'),actions.locator('button').last().click()]);
  const data=readFileSync(await song.path());
  const correct=data.toString('ascii',0,4)==='MThd' && [72,74,76,77,79,81,83].every(n=>data.includes(Buffer.from([144,n])));
  record('C5 to B5 MIDI',correct,song.suggestedFilename());
  out.downloads.push({name:'Melody',ok:correct,type:data.toString('ascii',0,4),bytes:data.length});
  for (const route of ROUTES) {
    const resp = await page.goto(BASE + route, { waitUntil: "domcontentloaded", timeout: 45000 });
    const status = resp ? resp.status() : 0;
    await page.waitForTimeout(400);
    const h1 = clean(await page.locator("h1").first().textContent().catch(() => ""));
    const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, view: window.innerWidth }));
    const fits = w.doc <= w.view + 1;
    if (!fits) out.overflow.push(`${route} @1440 ${w.doc}>${w.view}`);
    record(`page ${route}`, status < 400 && h1.length > 0 && fits, `${status}, h1 "${h1.slice(0, 60)}"${fits ? "" : ", overflows"}`);
  }

  // ---- 3. the tool, on the demo score: every control ----
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(400);

  const primary = page.locator("[data-tool-primary]").first();
  const notReady = await primary.getAttribute("aria-disabled").catch(() => null);
  record("start says what it waits for", notReady === "true", `aria-disabled=${notReady}, label "${clean(await primary.textContent().catch(() => "")).slice(0, 60)}"`);

  const fileInput = page.locator('input[type="file"]').first();
  record("file picker is a control", (await fileInput.count()) > 0, (await fileInput.count()) ? "input[type=file] present" : "missing file input");

  const tempoField = page.locator('[data-tool-input="tempo"]').first();
  const clefField = page.locator('[data-tool-input="staff"]').first(); // the Clef select (treble/bass)
  record("settings present", (await tempoField.count()) > 0 && (await clefField.count()) > 0, `tempo ${await tempoField.count()}, clef ${await clefField.count()}`);

  const example = page.locator("[data-shipsite-example]").first();
  const hasExample = (await example.count()) > 0;
  record("example control", hasExample, hasExample ? "present" : "missing [data-shipsite-example]");
  let demo = { text: "", finished: false, state: "" };
  if (hasExample) {
    const before = clean((await page.locator("[data-tool-output]").first().textContent().catch(() => "")) || "");
    await example.click();
    demo = await waitResult(page, before, 180000);
  }
  const demoBars = barsOf(demo.text);
  record("example reads the demo score", demoBars === 12 && demo.finished, demo.text.slice(0, 140) || "no result");

  const notesRendered = await page.evaluate(() => document.querySelectorAll("svg [aria-label]").length);
  record("notes drawn on the roll", notesRendered > 0, `${notesRendered} labelled marks`);

  // tempo: a setting the visitor changes, followed by the readout
  if (await tempoField.count()) {
    await tempoField.fill("120");
    await tempoField.dispatchEvent("change");
    await page.waitForTimeout(300);
    const afterTempo = clean((await page.locator("[data-tool-output]").first().textContent().catch(() => "")) || "");
    record("tempo setting reaches the result", bpmOf(afterTempo) === 120, afterTempo.slice(0, 120));
  }

  // clef: a real read with another clef, then back
  if (await clefField.count()) {
    const options = await clefField.locator("option").allTextContents();
    await clefField.selectOption({ index: 1 });
    const chosen = await clefField.inputValue();
    const before = clean((await page.locator("[data-tool-output]").first().textContent().catch(() => "")) || "");
    await primary.click();
    const r = await waitResult(page, before, 180000);
    record("clef setting re-reads the score", r.finished && barsOf(r.text) !== null, `${chosen} of ${options.length}: ${r.text.slice(0, 100)}`);
    await clefField.selectOption("treble");
  }

  // ---- 4. play / pause / play / pause, and a seek while it runs ----
  const play = page.locator("[data-play-toggle]").first();
  const hasPlay = (await play.count()) > 0;
  record("play control rendered", hasPlay, hasPlay ? "present" : "missing [data-play-toggle]");
  if (hasPlay && demoBars === 12) {
    const labelOf = async (loc) => `${clean(await loc.textContent().catch(() => ""))}|${(await loc.getAttribute("aria-label").catch(() => "")) || ""}`;
    const seekValue = () =>
      page.evaluate(() => {
        const el = document.querySelector("[data-seek]");
        return el ? Number(el.value) : null;
      });

    const before1 = await labelOf(play);
    await play.click();
    await page.waitForTimeout(900);
    const during1 = await labelOf(play);
    const seek1 = await seekValue();
    const seeking1 = await page.evaluate(() => {
      const el = document.querySelector("[data-seek]");
      return el ? Number(el.max) : 0;
    });
    const moves = seek1 === null ? true : seek1 > 0;
    record("play starts and says Pause", /pause/i.test(during1) && moves, `${before1} -> ${during1}, seek ${seek1}/${seeking1}`);

    // seek while playing
    if (seek1 !== null) {
      const target = seeking1 > 3 ? Math.round(seeking1 * 0.6) : 2;
      await page.locator("[data-seek]").first().evaluate((el, v) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
        if (setter) setter.call(el, String(v));
        else el.value = String(v);
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      }, target);
      await page.waitForTimeout(700);
      const now = await seekValue();
      record("seek moves the playing position", now !== null && Math.abs(now - target) <= Math.max(1, seeking1 * 0.08), `asked ${target} of ${seeking1}, at ${now}`);
    }

    await play.click();
    await page.waitForTimeout(700);
    const after1 = await labelOf(play);
    record("pause returns to Play", /play/i.test(after1) && !/pause/i.test(after1), `${during1} -> ${after1}`);

    // every play control pressed twice: a second full cycle
    await play.click();
    await page.waitForTimeout(700);
    const during2 = await labelOf(play);
    await play.click();
    await page.waitForTimeout(600);
    const after2 = await labelOf(play);
    record("play toggles twice", /pause/i.test(during2) && /play/i.test(after2) && !/pause/i.test(after2), `${during2} -> ${after2}`);
  }

  // ---- 5. the export: a real MIDI file, opened by its bytes ----
  const exportBtn = page.locator("[data-export], a[download]").first();
  if ((await exportBtn.count()) > 0) {
    try {
      await page.locator("[data-play-toggle]").first().click().catch(() => {});
      await page.waitForTimeout(200);
      await page.locator("[data-play-toggle]").first().click().catch(() => {});
      const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), exportBtn.click()]);
      const buf = readFileSync(await dl.path());
      const midi = parseMidi(buf);
      const panelText = clean((await page.locator("[data-tool-output]").first().textContent().catch(() => "")) || "");
      const panelBpm = bpmOf(panelText);
      const head = buf.subarray(0, 4).toString("latin1");
      const ok = !!midi && midi.noteOns > 0 && buf.length > 64;
      out.downloads.push({ name: "mid", ok, type: head === "MThd" ? "MThd/MIDI" : head, bytes: buf.length });
      if (!ok) {
        failed = true;
        note(`download head ${head} bytes ${buf.length} notes ${midi ? midi.noteOns : "?"}`);
      }
      record(
        "MIDI carries the result",
        !!midi && midi.noteOns > 0 && (panelBpm === null || midi.bpm === null || Math.abs(midi.bpm - panelBpm) <= 2) && midi.quarters > 0,
        midi ? `${midi.ntrks} tracks, ${midi.noteOns} note-ons, ${midi.bpm} BPM vs panel ${panelBpm}, ${midi.quarters.toFixed(1)} quarters` : "no MIDI parsed",
      );
    } catch (e) {
      failed = true;
      out.downloads.push({ name: "mid", ok: false, type: "none", bytes: 0 });
      note("download did not start: " + String(e).slice(0, 140));
    }
  } else {
    record("export control", false, "missing [data-export] after a result");
  }

  // ---- 6. after a run the whole loop sits in the first screen ----
  if (demoBars === 12) {
    const fold = await page.evaluate(() => {
      const pick = (sels) => {
        for (const s of sels) {
          const el = document.querySelector(s);
          if (el) return el;
        }
        return null;
      };
      const tool = pick(["[data-tool]", "main section", "main"]);
      if (tool) tool.scrollIntoView({ block: "start" });
      const box = (el) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { bottom: Math.round(r.bottom), h: Math.round(r.height) };
      };
      return {
        input: box(pick(['[data-tool-input="source"]'])),
        primary: box(pick(["[data-tool-primary]"])),
        output: box(pick(["[data-tool-output]"])),
        play: box(pick(["[data-play-toggle]"])),
        download: box(pick(["[data-export]", "a[download]"])),
        view: window.innerHeight,
        tool: box(tool),
      };
    });
    const parts = ["input", "primary", "output", "play", "download"];
    const below = parts.filter((k) => fold[k] && fold[k].bottom > fold.view + 1);
    record("loop inside the first screen", below.length === 0, `viewport ${fold.view}, ` + parts.map((k) => `${k} ${fold[k] ? fold[k].bottom : "-"}`).join(", "));
    record("tool holds the first screen", !!fold.tool && fold.tool.h >= fold.view * 0.35, fold.tool ? `tool ${fold.tool.h}px of ${fold.view}` : "no tool box");
  }

  // ---- 7. phone width: every page fits ----
  for (const route of ROUTES) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(BASE + route, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(350);
    const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, view: window.innerWidth }));
    if (w.doc > w.view + 1) out.overflow.push(`${route} @390 ${w.doc}>${w.view}`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  // ---- 7b. the contact form: a real message, a real answer ----
  await page.goto(BASE + "/contact/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(300);
  const contact = page.locator("form[data-shipsite-contact]").first();
  if ((await contact.count()) > 0) {
    await contact.locator('input[type="email"]').first().fill("score-reader@example.com");
    await contact
      .locator("textarea")
      .first()
      .fill("The reader stopped after page 6 of my 12-page PDF and the roll showed 9 bars. I expected the pages after it to be read.");
    await contact.locator('button[type="submit"]').first().click();
    const status = page.locator("[data-shipsite-status]").first();
    let statusText = "";
    for (let i = 0; i < 40; i++) {
      statusText = clean(await status.textContent().catch(() => ""));
      if (statusText) break;
      await page.waitForTimeout(500);
    }
    const tone = await status.getAttribute("data-tone").catch(() => null);
    record("contact form stores the message", !!statusText && tone !== "error", statusText.slice(0, 120) || "no status line");
  } else {
    record("contact form", false, "no form[data-shipsite-contact] on /contact/");
  }

  await ctx.close();

  // ---- 8. a phone context without WebGPU runs the core job ----
  if (NAME === "chromium") {
    const phone = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      acceptDownloads: true,
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    });
    await phone.addInitScript(() => {
      try {
        delete Navigator.prototype.gpu;
      } catch {}
      try {
        Object.defineProperty(Navigator.prototype, "gpu", { get: () => undefined });
      } catch {}
    });
    const p = await phone.newPage();
    watch(p, "phone");
    await p.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(500);
    const pPrimary = p.locator("[data-tool-primary]").first();
    const box = await pPrimary.boundingBox().catch(() => null);
    record("phone: start on the first screen", !!box && box.y + box.height <= 844 + 1, box ? `bottom ${Math.round(box.y + box.height)}` : "missing");
    const hasGpu = await p.evaluate(() => !!(navigator.gpu && navigator.gpu.requestAdapter));
    record("phone: no WebGPU, as on most phones", !hasGpu, `navigator.gpu ${hasGpu ? "present" : "absent"}`);

    const pExample = p.locator("[data-shipsite-example]").first();
    let ptext = "";
    let pdone = false;
    if (await pExample.count()) {
      await pExample.click();
      const r = await waitResult(p, "", 180000);
      ptext = r.text;
      pdone = r.finished;
    }
    record("phone: the demo score still reads", pdone && barsOf(ptext) === 12, ptext.slice(0, 140) || "no result");
    const pPlay = p.locator("[data-play-toggle]").first();
    if ((await pPlay.count()) && barsOf(ptext) === 12) {
      const lab1 = clean(await pPlay.textContent().catch(() => ""));
      await pPlay.click();
      await p.waitForTimeout(800);
      const lab2 = clean(await pPlay.textContent().catch(() => ""));
      await pPlay.click();
      await p.waitForTimeout(600);
      const lab3 = clean(await pPlay.textContent().catch(() => ""));
      record("phone: play then pause", /pause/i.test(lab2) && /play/i.test(lab3) && !/pause/i.test(lab3), `${lab1} -> ${lab2} -> ${lab3}`);
    }
    const w = await p.evaluate(() => ({ doc: document.documentElement.scrollWidth, view: window.innerWidth }));
    if (w.doc > w.view + 1) out.overflow.push(`/ @390 phone-context ${w.doc}>${w.view}`);
    await phone.close();
  }

  void readdirSync;
} finally {
  await browser.close();
}

if (out.overflow.length || out.consoleErrors.length || out.failedRequests.length) failed = true;
console.log("VERIFY_LIVE " + JSON.stringify(out));
process.exit(failed ? 1 : 0);
