// Measurement: the tool's own result, recomputed independently.
//
// The demo score is drawn from lib/omr's reader and nothing about it is typed
// into the page: so this opens the deployed site, reads it, and then measures
// the artifact a visitor takes away — the MIDI file — against what the tool
// says on screen (bar count, tempo, a real duration and real notes). Prints one
// MEASURE line per measurement and exits 0 only when every one is in bounds.

import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const BASE = (process.env.SHIPSITE_URL || "http://localhost:4173").replace(/\/+$/, "");
let ok = true;

function measure(name, pass, value, unit, detail) {
  if (!pass) ok = false;
  console.log("MEASURE " + JSON.stringify({ name, ok: pass, value, unit, detail }));
}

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
        } else st = running;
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
          if (hi === 0xc0 || hi === 0xd0) p += 1;
          else {
            if (hi === 0x90 && buf[p + 1] > 0) noteOns += 1;
            p += 2;
          }
        }
      }
      if (t > ticks) ticks = t;
    }
    pos = end;
  }
  return { ntrks, division, noteOns, ticks, quarters: division ? ticks / division : 0, bpm: tempo ? Math.round(60000000 / tempo) : null };
}

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(500);

  // the demo score, the way a visitor loads it
  const example = page.locator("[data-shipsite-example]").first();
  await example.click();
  const output = page.locator("[data-tool-output]").first();
  let text = "";
  for (let i = 0; i < 300; i++) {
    text = ((await output.textContent().catch(() => "")) || "").replace(/\s+/g, " ").trim();
    if (/\d+\s*bars?\b/i.test(text)) break;
    await page.waitForTimeout(400);
  }
  const bars = Number((/(\d+)\s*bars?\b/i.exec(text) || [])[1] || 0);
  const bpm = Number((/(\d+)\s*BPM\b/i.exec(text) || [])[1] || 0);
  measure("demo bars read", bars === 12, bars, "bars", "the demo page is drawn with 12 bars, bounds 12..12");
  measure("demo tempo read", bpm >= 20 && bpm <= 300, bpm, "BPM", "bounds 20..300");

  // the reader draws each note as a rect in the piano-roll svg (caption on the
  // svg itself), so count the drawn marks there
  const marks = await page.evaluate(() => document.querySelectorAll(".ss-roll svg rect").length);
  measure("notes drawn", marks > 0, marks, "marks", "at least one note drawn by the reader, bounds >0");

  // The homepage's quick-answer section states the demo's measured numbers;
  // they must match what the tool itself just showed at its defaults. Read the
  // section's measured table cell by cell (textContent would run the cells
  // together and a word boundary would vanish between them).
  const quickRows = await page.evaluate(() =>
    Array.from(document.querySelectorAll("#quick-answer table tr")).map((tr) =>
      Array.from(tr.children).map((c) => (c.textContent || "").trim())
    )
  );
  const quick = quickRows.flat().join(" ");
  const cellFor = (re) => {
    const row = quickRows.find((r) => r.length > 1 && re.test(r[0]));
    return row ? row[1] : "";
  };
  const qBars = Number((/\d+/.exec(cellFor(/bars?\b/i)) || ["0"])[0]);
  const qVoices = Number((/\d+/.exec(cellFor(/voices?\b/i)) || ["0"])[0]);
  const qBpm = Number((/\d+/.exec(cellFor(/BPM|tempo/i)) || ["0"])[0]);
  const qNotes = Number((/\d+/.exec(cellFor(/note events?\b/i)) || ["0"])[0]);
  const caption = await page.evaluate(
    () => (document.querySelector("#quick-answer table caption, #quick-answer figcaption, #quick-answer .ss-table-caption")?.textContent || "").trim()
  );
  measure("section labels the demo as measured, CC0", /CC0/i.test(caption) && /measured/i.test(caption), /CC0/i.test(caption) ? 1 : 0, "label", "the table caption names the built-in demo and CC0");
  measure("section states the panel's bars", qBars === bars && qBars > 0, qBars, "bars", `section vs panel ${bars}`);
  measure("section states the panel's default tempo", qBpm === bpm && qBpm > 0, qBpm, "BPM", `section vs panel ${bpm} (default, before the field changes)`);

  // set a tempo the visitor chose, then export: the file must carry it
  const tempoField = page.locator('[data-tool-input="tempo"]').first();
  await tempoField.fill("132");
  await tempoField.dispatchEvent("change");
  await page.waitForTimeout(300);
  const panelText = ((await output.textContent().catch(() => "")) || "").replace(/\s+/g, " ").trim();
  const panelBpm = Number((/(\d+)\s*BPM\b/i.exec(panelText) || [])[1] || 0);
  measure("chosen tempo shown", panelBpm === 132, panelBpm, "BPM", "set 132 in the field, bounds 132..132");

  const [dl] = await Promise.all([
    page.waitForEvent("download", { timeout: 30000 }),
    page.locator("[data-export], a[download]").first().click(),
  ]);
  const buf = readFileSync(await dl.path());
  const midi = parseMidi(buf);
  measure("MIDI header", !!midi, midi ? buf.subarray(0, 4).toString("latin1") : "none", "chunk", "a standard MIDI file starts with MThd");
  if (midi) {
    measure("MIDI tempo follows the field", Math.abs((midi.bpm || 0) - 132) <= 2, midi.bpm, "BPM", `file tempo vs 132, bounds +-2`);
    measure("MIDI has notes", midi.noteOns > 0, midi.noteOns, "note-ons", "bounds >0");
    const quartersPerBar = 4;
    const fileBars = midi.quarters / quartersPerBar;
    measure("MIDI length matches the bars read", Math.abs(fileBars - (bars || 12)) <= 0.5, Number(fileBars.toFixed(2)), "bars", `file vs panel ${bars}, bounds +-0.5`);
    measure("section's note events match the exported MIDI", qNotes > 0 && qNotes === midi.noteOns, qNotes, "notes", `section vs file ${midi.noteOns}`);
    measure("section's voices match the exported MIDI tracks", qVoices > 0 && qVoices === midi.ntrks - 1, qVoices, "voices", `section vs file tracks ${midi.ntrks} - tempo track`);
  }
  await ctx.close();
} finally {
  await browser.close();
}
process.exit(ok ? 0 : 1);
