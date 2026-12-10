// What a visitor cannot see for themselves: the file the tool hands them.
// Renders the demo score in a real browser, exports MIDI, and parses the bytes
// the way a sequencer would. Prints one MEASURE line per check.
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = (process.env.SHIPSITE_URL ?? "https://sheet-music-to-midi-dev.yanweijie2781.workers.dev").replace(/\/$/, "");
const results = [];
const print = (name, ok, value, unit, detail) => {
  results.push({ name, ok });
  console.log(`MEASURE ${JSON.stringify({ name, ok, value, unit, detail })}`);
};

// --- a small Standard MIDI File reader (no dependency, throws on bad bytes) ---
function readVarint(buf, at) {
  let value = 0;
  for (let i = 0; i < 4; i += 1) {
    const byte = buf[at + i];
    if (byte === undefined) throw new Error("truncated varint");
    value = (value << 7) | (byte & 0x7f);
    if (!(byte & 0x80)) return [value, at + i + 1];
  }
  throw new Error("varint too long");
}

function parseMidi(buf) {
  if (buf.subarray(0, 4).toString("latin1") !== "MThd") throw new Error("no MThd chunk");
  const headerLength = buf.readUInt32BE(4);
  const format = buf.readUInt16BE(8);
  const tracks = buf.readUInt16BE(10);
  const division = buf.readUInt16BE(12);
  if (division & 0x8000) throw new Error("SMPTE timing, expected ticks per quarter");
  let at = 8 + headerLength;
  const parsed = { format, tracks, division, trackCount: 0, notes: [], tempos: [], programs: [], names: [] };
  for (let t = 0; t < tracks; t += 1) {
    if (buf.subarray(at, at + 4).toString("latin1") !== "MTrk") break;
    const length = buf.readUInt32BE(at + 4);
    let p = at + 8;
    const end = p + length;
    let tick = 0;
    let running = 0;
    const open = new Map();
    while (p < end) {
      const [delta, next] = readVarint(buf, p);
      tick += delta;
      p = next;
      let status = buf[p];
      if (status < 0x80) {
        status = running;
      } else {
        p += 1;
        if (status < 0xf0) running = status;
      }
      const kind = status & 0xf0;
      if (status === 0xff) {
        const metaType = buf[p];
        const [len, after] = readVarint(buf, p + 1);
        const body = buf.subarray(after, after + len);
        if (metaType === 0x51 && len === 3) {
          const micros = (body[0] << 16) | (body[1] << 8) | body[2];
          parsed.tempos.push({ tick, bpm: Math.round(60000000 / micros) });
        }
        if (metaType === 0x03) parsed.names.push(body.toString("latin1"));
        p = after + len;
        continue;
      }
      if (status === 0xf0 || status === 0xf7) {
        const [len, after] = readVarint(buf, p);
        p = after + len;
        continue;
      }
      if (kind === 0x90 || kind === 0x80) {
        const note = buf[p];
        const velocity = buf[p + 1];
        p += 2;
        const key = `${t}:${note}`;
        if (kind === 0x90 && velocity > 0) {
          open.set(key, { tick, velocity });
        } else if (open.has(key)) {
          const on = open.get(key);
          open.delete(key);
          parsed.notes.push({ note, velocity: on.velocity, start: on.tick, length: tick - on.tick, track: t });
        }
        continue;
      }
      if (kind === 0xc0) {
        parsed.programs.push(buf[p]);
        p += 1;
        continue;
      }
      p += kind === 0xd0 ? 1 : 2;
    }
    parsed.trackCount += 1;
    at = end;
  }
  return parsed;
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(180000);
await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
await page.waitForSelector("[data-tool]");

// The demo control only answers once the page has hydrated: press it and look
// at the tool's state, pressing again if it is still idle, rather than waiting
// on a result that will never come.
for (let attempt = 0; attempt < 20; attempt += 1) {
  const state = await page.getAttribute("[data-tool]", "data-state");
  if (state && state !== "idle") break;
  const demo = page.getByRole("button", { name: /demo/i }).first();
  if (await demo.count()) await demo.click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(1500);
}
// The tool prints its result summary into [data-tool-output]; wait for it to
// carry text rather than guessing at a state attribute the markup never had.
await page.waitForFunction(
  () => {
    const el = document.querySelector("[data-tool-output]");
    return Boolean(el && (el.textContent ?? "").trim().length > 0);
  },
  undefined,
  { timeout: 180000 },
);

const summary = (await page.locator("[data-tool-output]").first().textContent())?.trim() ?? "";
const shownBpm = Number((summary.match(/(\d+)\s*BPM/i) ?? [])[1] ?? 0);
print("result summary names bars and tempo", /\d+\s*bars/i.test(summary) && shownBpm > 0, shownBpm, "BPM", summary.slice(0, 120));

async function exportMidi() {
  const button = page.locator("[data-export]").first();
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), button.click()]);
  const path = await download.path();
  return readFileSync(path);
}

const bytes = await exportMidi();
print("downloaded file is a MIDI file", bytes.length > 100 && bytes.subarray(0, 4).toString("latin1") === "MThd", bytes.length, "bytes", `first bytes ${bytes.subarray(0, 4).toString("latin1")}`);

let midi = null;
try {
  midi = parseMidi(bytes);
  print("MIDI parses end to end", midi.trackCount === midi.tracks && midi.trackCount > 0, midi.trackCount, "tracks", `format ${midi.format}, ${midi.division} ticks per quarter`);
} catch (error) {
  print("MIDI parses end to end", false, 0, "tracks", String(error));
}

if (midi) {
  const notes = midi.notes.filter((n) => n.length > 0 && n.velocity > 0);
  print("MIDI holds sounding notes", notes.length >= 20, notes.length, "notes", `${new Set(notes.map((n) => n.note)).size} pitches, velocity ${Math.min(...notes.map((n) => n.velocity))}..${Math.max(...notes.map((n) => n.velocity))}`);
  const spread = new Set(midi.notes.map((n) => n.track)).size;
  print("parts land on separate tracks", spread >= 2, spread, "tracks with notes", "from the demo score's two parts");
  const beat = 60000 / Math.max(1, shownBpm);
  const microsPerTick = 60000000 / (Math.max(1, shownBpm) * midi.division);
  const lastTick = Math.max(...midi.notes.map((n) => n.start + n.length));
  const seconds = (lastTick * microsPerTick) / 1e6;
  const shownSeconds = (() => {
    const m = summary.match(/(\d+):(\d\d)/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
  })();
  const close = shownSeconds > 0 ? Math.abs(seconds - shownSeconds) <= Math.max(2, shownSeconds * 0.06) : seconds > 4 * beat / 1000;
  print("MIDI length matches the readout", close, Math.round(seconds), "s", `readout ${shownSeconds}s, ${shownBpm} BPM, ${beat.toFixed(0)} ms per beat`);

  // The tempo control must really rewrite the file, not just a label.
  const tempo = page.locator('[data-tool] input[type="number"], [data-tool] input[type="range"]').first();
  if (await tempo.count()) {
    const before = midi.tempos[0] ?? null;
    await tempo.fill("140").catch(async () => {
      await tempo.evaluate((el) => {
        el.value = "140";
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      });
    });
    await page.waitForTimeout(2500);
    const after = parseMidi(await exportMidi());
    const tempoNow = after.tempos[0] ?? null;
    const changed = Boolean(before && tempoNow && tempoNow.bpm !== before.bpm);
    print("tempo change reaches the file", changed, tempoNow?.bpm ?? 0, "BPM", `was ${before?.bpm ?? "none"}, now ${tempoNow?.bpm ?? "none"}`);
    const latest = Math.max(...after.notes.map((n) => n.start + n.length));
    const micros = 60000000 / ((tempoNow?.bpm ?? 120) * after.division);
    print("a faster tempo shortens the file", (latest * micros) / 1e6 < seconds, Math.round((latest * micros) / 1e6), "s", `at ${tempoNow?.bpm ?? "?"} BPM`);
  }
}

await browser.close();
const bad = results.filter((r) => !r.ok);
process.exit(bad.length ? 1 : 0);
