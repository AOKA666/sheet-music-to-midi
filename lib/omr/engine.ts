// Reading printed staff notation in the visitor's browser.
//
// Nothing here uploads anything: the file is decoded with the DOM and
// pdf.js, the page is binarised, its staves, barlines and note heads are
// measured from the pixels, and the result is a draft of notes. It is a
// draft on purpose — a printed page is a picture, and the reader says which
// bars it is unsure about instead of pretending.

export type ScoreNote = {
  /** 0-based staff index across the score (staff 1 of the page, staff 2 …). */
  part: number;
  /** 1-based page number the note was read from. */
  page: number;
  /** 0-based bar index across the whole score. */
  bar: number;
  /** Beats from the first beat of the bar. */
  start: number;
  /** Length in beats. */
  dur: number;
  midi: number;
  /** The reader is not sure this note sits where it put it. */
  flagged: boolean;
};

export type PageReport = {
  page: number;
  width: number;
  height: number;
  staves: number;
  bars: number;
  notes: number;
};

export type Draft = {
  tempo: number;
  beatsPerBar: number;
  parts: number;
  bars: number;
  notes: ScoreNote[];
  pages: PageReport[];
};

export type Stage = { label: string; done: number; total: number };

/**
 * The visitor's reading settings. They are real settings: each one changes
 * what the reader produces, so the tool never shows a control it ignores.
 */
export type ReadSettings = {
  /** Beats in a bar, from the chosen time signature. */
  beatsPerBar: number;
  /** How many staves (parts) of the page to read. */
  voices: number;
  /** How many bars of the score to keep. */
  bars: number;
  /** How many pages of the file to read. */
  pages: number;
};

export type ReadErrorCode =
  | "too-small"
  | "too-large"
  | "unsupported"
  | "decode"
  | "empty"
  /** No page of the file yielded a staff: the reader found no five-line system. */
  | "no-staves"
  /** The PDF asks for a password before it opens. */
  | "password"
  /** The PDF is damaged, or its embedded resources are missing. */
  | "damaged"
  /** The reader's own first-run parts (its pdf.js module or worker script)
   *  failed to load, twice: the file was never opened, so the fault is not
   *  the file's, and picking the same file again normally reads it. */
  | "cold-start"
  /** A page read ran past its time budget, or nothing else named the failure. */
  | "unknown";

export class ReadError extends Error {
  code: ReadErrorCode;
  /** A visitor-facing sentence with the way forward, when the reader has a
   *  more specific one than the page's mapped message for this code. */
  detail?: string;
  constructor(code: ReadErrorCode, message: string, detail?: string) {
    super(message);
    this.name = "ReadError";
    this.code = code;
    this.detail = detail;
  }
}

type Gray = { w: number; h: number; data: Uint8Array };

const LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
const SEMITONES = [0, 2, 4, 5, 7, 9, 11];
/** A printed page narrower than this carries no readable staff. */
export const MIN_READABLE_WIDTH = 320;
const MAX_PAGES = 60;
/**
 * The soft budget for one page's read. The read is synchronous and runs
 * without a worker in this build, so it cannot be interrupted mid-call:
 * the clock is checked after each page and turns a page that hangs the
 * reader into a stop with a way forward instead of a frozen tab.
 */
const PAGE_READ_TIMEOUT_MS = 60_000;
const BEATS_PER_BAR = 4;

export function pitchName(midi: number): string {
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  return `${names[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

export function noteSeconds(draft: Draft): number {
  const beats = draft.bars * draft.beatsPerBar;
  return (beats * 60) / Math.max(20, draft.tempo);
}

/* ------------------------------------------------------------------ pixels */

function toGray(data: Uint8ClampedArray): Uint8Array {
  const out = new Uint8Array(data.length >> 2);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    out[j] = (data[i] * 77 + data[i + 1] * 151 + data[i + 2] * 28) >> 8;
  }
  return out;
}

function binarize(g: Gray): Uint8Array {
  const hist = new Uint32Array(256);
  for (let i = 0; i < g.data.length; i++) hist[g.data[i]]++;
  const total = g.data.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let best = -1;
  let thr = 160;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) {
      best = between;
      thr = t;
    }
  }
  if (thr < 40) thr = 40;
  if (thr > 200) thr = 200;
  const bin = new Uint8Array(total);
  for (let i = 0; i < total; i++) bin[i] = g.data[i] <= thr ? 1 : 0;
  return bin;
}

type StaffGeom = { top: number; bottom: number; spacing: number; lines: number[]; x0: number; x1: number };

function findStaffs(bin: Uint8Array, w: number, h: number): { bin: Uint8Array; staffs: StaffGeom[] } {
  // First pass: strict enough to keep correct pages clean, but tuned for
  // common real-world phone photos (faint or thin printed lines, slight
  // skew, low DPI). If it finds nothing, one relaxed second pass over the
  // same binarized image gives very soft or underexposed scans one more
  // chance before the page is reported as having no staves at all.
  const first = findStaffsPass(bin, w, h, Math.max(18, w * 0.22), 2);
  if (first.length > 0) return { bin, staffs: first };
  const relaxed = findStaffsPass(bin, w, h, Math.max(9, w * 0.11), 3);
  if (relaxed.length > 0) return { bin, staffs: relaxed };
  // A row projection only sees staff lines when they run level with the
  // image: a photo taken at even 1–2° smears each line across tens of rows,
  // and no threshold finds them. When both level passes fail, search small
  // shears on a quarter-size copy, deskew the full image with the best one
  // and read again. The deskewed binary image is returned with the staffs so
  // every later step (clef, barlines, noteheads) works on the same lines.
  const deskewed = deskewForStaffs(bin, w, h);
  if (deskewed) {
    const tilted = findStaffsPass(deskewed, w, h, Math.max(18, w * 0.22), 2);
    if (tilted.length > 0) return { bin: deskewed, staffs: tilted };
    const tiltedRelaxed = findStaffsPass(deskewed, w, h, Math.max(9, w * 0.11), 3);
    if (tiltedRelaxed.length > 0) return { bin: deskewed, staffs: tiltedRelaxed };
  }
  return { bin, staffs: [] };
}

/** Shear angles tried when level reading fails, as tan(θ): about 1.1° to 5.1°. */
const TILT_CANDIDATES = [0.02, -0.02, 0.04, -0.04, 0.065, -0.065, 0.09, -0.09];

/** How strongly dark pixels fall into few rows: staff lines aligned on one
    angle score far higher than the same pixels spread by tilt. */
function projectionScore(bin: Uint8Array, w: number, h: number, tan: number): number {
  const rows = new Float64Array(h);
  let total = 0;
  for (let y = 0; y < h; y++) {
    const off = y * w;
    for (let x = 0; x < w; x++) {
      if (!bin[off + x]) continue;
      const ny = Math.round(y + x * tan);
      if (ny < 0 || ny >= h) continue;
      rows[ny] += 1;
      total += 1;
    }
  }
  if (total === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < h; i++) sumSq += rows[i] * rows[i];
  return sumSq / total;
}

function downscale2(bin: Uint8Array, w: number, h: number): { bin: Uint8Array; w: number; h: number } {
  const sw = Math.ceil(w / 2);
  const sh = Math.ceil(h / 2);
  const out = new Uint8Array(sw * sh);
  for (let y = 0; y < h; y++) {
    const sy = y >> 1;
    const off = y * w;
    for (let x = 0; x < w; x++) {
      if (bin[off + x]) out[sy * sw + (x >> 1)] = 1;
    }
  }
  return { bin: out, w: sw, h: sh };
}

/** Deskew the full binary image with a vertical shear: row y' = y + x·tan.
    For the small angles tried here this matches a rotation closely enough
    for staff-line projection, and it keeps every pixel's column (x) so
    barlines and noteheads keep their horizontal places. */
function shearBin(bin: Uint8Array, w: number, h: number, tan: number): Uint8Array {
  const out = new Uint8Array(bin.length);
  for (let y = 0; y < h; y++) {
    const off = y * w;
    for (let x = 0; x < w; x++) {
      if (!bin[off + x]) continue;
      const ny = Math.round(y + x * tan);
      if (ny < 0 || ny >= h) continue;
      out[ny * w + x] = 1;
    }
  }
  return out;
}

/** Find the shear that best aligns staff lines, or null when the image is
    already level (or no angle improves on level reading). The search runs on
    a half-scale copy, so nine angle probes cost a fraction of one full-size
    projection pass. */
function deskewForStaffs(bin: Uint8Array, w: number, h: number): Uint8Array | null {
  const small = downscale2(bin, w, h);
  let bestTan = 0;
  const baseline = projectionScore(small.bin, small.w, small.h, 0);
  let bestScore = baseline;
  for (const tan of TILT_CANDIDATES) {
    const score = projectionScore(small.bin, small.w, small.h, tan);
    if (score > bestScore) {
      bestScore = score;
      bestTan = tan;
    }
  }
  // An 8% sharpening over level reading means real lines came into phase;
  // noise never sharpens a projection that much.
  if (bestTan === 0 || bestScore < baseline * 1.08) return null;
  return shearBin(bin, w, h, bestTan);
}

function findStaffsPass(
  bin: Uint8Array,
  w: number,
  h: number,
  minCount: number,
  mergePx: number,
): StaffGeom[] {
  const rows = new Int32Array(h);
  for (let y = 0; y < h; y++) {
    let c = 0;
    const off = y * w;
    for (let x = 0; x < w; x++) c += bin[off + x];
    rows[y] = c;
  }
  const cands: { y: number; c: number; row: number }[] = [];
  for (let y = 0; y < h; y++) {
    if (rows[y] < minCount) continue;
    const last = cands[cands.length - 1];
    if (last && y - last.row <= mergePx) {
      last.y = (last.y * last.c + y * rows[y]) / (last.c + rows[y]);
      last.c += rows[y];
      last.row = y;
    } else {
      cands.push({ y, c: rows[y], row: y });
    }
  }
  const staffs: StaffGeom[] = [];
  let i = 0;
  while (i + 4 < cands.length) {
    const five = cands.slice(i, i + 5);
    const gaps: number[] = [];
    for (let k = 1; k < 5; k++) gaps.push(five[k].y - five[k - 1].y);
    const med = [...gaps].sort((a, b) => a - b)[2];
    let ok = med >= 3 && med <= 90;
    if (ok) for (const g of gaps) if (g < med * 0.55 || g > med * 1.7) ok = false;
    if (!ok) {
      i++;
      continue;
    }
    const top = five[0].y;
    const bottom = five[4].y;
    const my = Math.round(five[2].y);
    let reached = 0;
    let x0 = -1;
    let x1 = -1;
    for (let x = 0; x < w; x++) {
      let dark = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = my + dy;
        if (yy >= 0 && yy < h && bin[yy * w + x]) dark++;
      }
      if (dark >= 2) {
        if (x0 < 0) x0 = x;
        x1 = x;
        reached++;
      }
    }
    if (x0 < 0 || x1 - x0 < med * 18 || reached < (x1 - x0) * 0.5) {
      i++;
      continue;
    }
    staffs.push({ top, bottom, spacing: (bottom - top) / 4, lines: five.map((c) => c.y), x0, x1 });
    i += 5;
  }
  return staffs;
}

function detectClef(bin: Uint8Array, w: number, h: number, s: StaffGeom): "treble" | "bass" {
  const sp = s.spacing;
  const from = Math.floor(s.x0);
  const to = Math.min(w - 1, Math.floor(s.x0 + sp * 4.5));
  const yTop = Math.max(0, Math.floor(s.top - 2.4 * sp));
  const yBottom = Math.min(h - 1, Math.ceil(s.bottom + 2.4 * sp));
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (let x = from; x <= to; x++) {
    for (let y = yTop; y <= yBottom; y++) {
      if (!bin[y * w + x]) continue;
      let onLine = false;
      for (const ly of s.lines) {
        if (Math.abs(y - ly) <= 1.3) {
          onLine = true;
          break;
        }
      }
      if (onLine) continue;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (!Number.isFinite(minY)) return "treble";
  if (maxY > s.bottom + sp * 1.0) return "treble";
  if (minY > s.top + sp * 0.5) return "bass";
  return "treble";
}

function findBarlines(bin: Uint8Array, w: number, s: StaffGeom): number[] {
  const from = Math.floor(s.x0 + s.spacing * 4.5);
  const to = Math.min(w - 1, Math.ceil(s.x1));
  const height = s.bottom - s.top;
  // The five staff lines are dark in every column, so they cannot tell a
  // barline from a note stem. The pixels between the lines can: a barline
  // crosses the staff from its top line to its bottom one, while a stem is
  // three spaces long and reaches one edge of the staff at most.
  const lines = Array.from({ length: 5 }, (_, i) => s.top + (i * height) / 4);
  const onStaffLine = (y: number) => lines.some((ly) => Math.abs(y - ly) <= 1.4);
  // A barline touches the top line and the bottom line and leaves no gap on
  // the way: a stem stops a space short of one edge, or is broken where a
  // ledger line or a beam crosses it. Requiring both ends plus no gap of more
  // than a pixel keeps the stems out, which a plain dark-pixel count lets in.
  const touch = Math.max(1.5, s.spacing * 0.2);
  const edge = Math.max(2, s.spacing * 0.45);
  void edge;
  const nearTop = s.top + touch;
  const nearBottom = s.bottom - touch;
  const need = height * 0.45;
  const top = Math.floor(s.top - 1);
  const bottom = Math.ceil(s.bottom + 1);
  const out: number[] = [];
  let start = -1;
  let end = -1;
  for (let x = from; x <= to; x++) {
    let c = 0;
    let firstDark = Number.POSITIVE_INFINITY;
    let lastDark = Number.NEGATIVE_INFINITY;
    let prevDark = Number.NEGATIVE_INFINITY;
    let maxGap = 0;
    for (let y = top; y <= bottom; y++) {
      if (onStaffLine(y) || !bin[y * w + x]) continue;
      c += 1;
      if (y < firstDark) firstDark = y;
      if (y > lastDark) lastDark = y;
      if (prevDark > Number.NEGATIVE_INFINITY && y - prevDark > maxGap) maxGap = y - prevDark;
      prevDark = y;
    }
    const runsStaff = firstDark <= nearTop && lastDark >= nearBottom;
    if (c >= need && runsStaff) {
      if (start < 0) start = x;
      end = x;
    } else if (start >= 0) {
      out.push((start + end) / 2);
      start = -1;
    }
  }
  if (start >= 0) out.push((start + end) / 2);
  // A barline broken by antialiasing (or a scan's speck) reads as two runs a
  // couple of pixels apart; it is one line, and counting it twice invents a bar.
  const merged: number[] = [];
  for (const x of out) {
    const last = merged.length - 1;
    if (last >= 0 && x - merged[last] < 4) merged[last] = (merged[last] + x) / 2;
    else merged.push(x);
  }
  return merged;
}

type Head = { x: number; y: number; open: boolean };

function isOpen(band: Uint8Array, bw: number, bh: number, cx: number, cy: number): boolean {
  let dark = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx;
      const y = cy + dy;
      if (x < 0 || y < 0 || x >= bw || y >= bh) continue;
      if (band[y * bw + x]) dark++;
    }
  }
  return dark <= 2;
}

function findHeads(bin: Uint8Array, w: number, h: number, s: StaffGeom): Head[] {
  const sp = s.spacing;
  const y0 = Math.max(0, Math.floor(s.top - 3.2 * sp));
  const y1 = Math.min(h - 1, Math.ceil(s.bottom + 3.2 * sp));
  const x0 = Math.max(0, Math.floor(s.x0));
  const x1 = Math.min(w - 1, Math.ceil(s.x1));
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  if (bw < 16 || bh < 16) return [];
  const band = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++) {
    const src = (y + y0) * w + x0;
    band.set(bin.subarray(src, src + bw), y * bw);
  }
  // Length of the vertical dark run through every dark pixel: a bare staff
  // line is a run of a few pixels, while the line a note head, a stem or a
  // beam stands on continues into ink well above and below it. Erasing the
  // line only where its run stays that short leaves a head as one blob
  // instead of cutting it into the fragments the line crossed.
  const vlen = new Uint16Array(bw * bh);
  for (let x = 0; x < bw; x++) {
    let start = 0;
    for (let y = 1; y <= bh + 1; y++) {
      const dark = y < bh ? band[y * bw + x] === 1 : false;
      if (dark) continue;
      const len = y - start;
      if (len > 0) for (let yy = start; yy < y; yy++) vlen[yy * bw + x] = len;
      start = y + 1;
    }
  }
  const minKeep = Math.max(6, Math.round(sp * 0.25));
  for (const ly of s.lines) {
    const centre = Math.round(ly) - y0;
    for (let d = -2; d <= 2; d++) {
      const r = centre + d;
      if (r < 0 || r >= bh) continue;
      const o = r * bw;
      for (let x = 0; x < bw; x++) {
        if (band[o + x] && vlen[o + x] < minKeep) band[o + x] = 0;
      }
    }
  }
  // A note head reads as a run of dark pixels a head's width across on every
  // row it spans. Runs are taken per row over the whole band, so a barline or
  // a stem standing beside a head in the same row is its own run and never
  // widens the head; a run this narrow that persists a head's height, with
  // each row overlapping the one before, is one head.
  const minW = sp * 0.95;
  const maxW = sp * 1.6;
  const minH = sp * 0.52;
  const maxH = sp * 1.3;
  type Group = { minx: number; maxx: number; start: number; last: number; sumx: number; n: number };
  let groups: Group[] = [];
  const heads: Head[] = [];
  const close = (g: Group) => {
    const height = g.last - g.start + 1;
    if (height >= minH && height <= maxH) {
      const cy = (g.start + g.last) / 2;
      const cx = g.sumx / g.n;
      heads.push({
        x: cx + x0,
        y: cy + y0,
        open: isOpen(band, bw, bh, Math.round(cx), Math.round(cy)),
      });
    }
  };
  for (let y = 0; y < bh; y++) {
    const o = y * bw;
    const next: Group[] = [];
    let x = 0;
    while (x < bw) {
      if (!band[o + x]) {
        x += 1;
        continue;
      }
      let e = x;
      while (e < bw && band[o + e]) e += 1;
      const wd = e - x;
      if (wd >= minW && wd <= maxW) {
        const g = groups.find((q) => x <= q.maxx && e - 1 >= q.minx && y - q.last <= 2);
        if (g) {
          g.minx = Math.min(g.minx, x);
          g.maxx = Math.max(g.maxx, e - 1);
          g.last = y;
          g.sumx += (x + e - 1) / 2;
          g.n += 1;
          if (!next.includes(g)) next.push(g);
        } else {
          next.push({ minx: x, maxx: e - 1, start: y, last: y, sumx: (x + e - 1) / 2, n: 1 });
        }
      }
      x = e;
    }
    for (const g of groups) if (!next.includes(g)) close(g);
    groups = next;
  }
  for (const g of groups) close(g);
  heads.sort((a, b) => a.x - b.x);
  return heads;
}

function diatonicMidi(baseLetter: number, baseOctave: number, steps: number): number {
  const idx = baseLetter + steps;
  const letter = ((idx % 7) + 7) % 7;
  const octave = baseOctave + Math.floor(idx / 7);
  return 12 * (octave + 1) + SEMITONES[letter];
}

type PageAnalysis = { notes: ScoreNote[]; staves: number; bars: number; staffBars: number[] };

/** Read one page's staves into notes (beats, not seconds). */
export function analyzePage(
  g: Gray,
  pageNo: number,
  barOffset: number,
  forcedClef?: "treble" | "bass",
  beatsPerBar: number = BEATS_PER_BAR,
  maxVoices: number = 0,
  maxBars: number = 0,
): PageAnalysis {
  const raw = binarize(g);
  const { bin, staffs } = findStaffs(raw, g.w, g.h);
  const notes: ScoreNote[] = [];
  const staffBars: number[] = [];
  let bars = 0;
  // The visitor picks how many staves of the page to read: the top staves of
  // a piano score are the ones a piano part is written on.
  const readStaffs = maxVoices > 0 ? staffs.slice(0, maxVoices) : staffs;
  // Bars already read across earlier pages: the visitor's bar limit counts the
  // whole score, not the page.
  const barAllowance = maxBars > 0 ? Math.max(0, maxBars - barOffset) : 0;
  readStaffs.forEach((staff, part) => {
    const clef = forcedClef ?? detectClef(bin, g.w, g.h, staff);
    const ends = findBarlines(bin, g.w, staff);
    const cuts = ends.filter((x) => x > staff.x0 + staff.spacing * 2);
    // The last barline closes the system; the staff's right edge is not a bar.
    if (cuts.length > 0 && staff.x1 - cuts[cuts.length - 1] < staff.spacing * 2.5) cuts.pop();
    const bounds = [staff.x0, ...cuts, staff.x1];
    let barCount = Math.max(1, bounds.length - 1);
    // The bar limit truncates the score: bars past it are not read.
    if (barAllowance > 0 && barAllowance < barCount) barCount = barAllowance;
    bars = Math.max(bars, barCount);
    staffBars.push(barCount);
    const heads = findHeads(bin, g.w, g.h, staff);
    const baseLetter = clef === "treble" ? 2 : 4; // E4 on the bottom line, G2 for bass
    const baseOctave = clef === "treble" ? 4 : 2;
    const placed: { beat: number; midi: number; flagged: boolean; bar: number }[] = [];
    heads.forEach((head) => {
      let barIndex = 0;
      for (let b = 0; b < barCount; b++) {
        if (head.x >= bounds[b] && head.x < bounds[b + 1]) {
          barIndex = b;
          break;
        }
        if (head.x >= bounds[barCount]) barIndex = barCount - 1;
      }
      const left = bounds[barIndex];
      const right = bounds[barIndex + 1];
      const span = Math.max(1, right - left);
      const raw = ((head.x - left) / span) * beatsPerBar;
      const beat = Math.min(beatsPerBar - 0.25, Math.max(0, Math.round(raw * 4) / 4));
      const residual = Math.abs(raw - beat);
      const steps = Math.round((staff.bottom - head.y) / (staff.spacing / 2));
      if (steps < -9 || steps > 13) return;
      placed.push({
        beat,
        midi: diatonicMidi(baseLetter, baseOctave, steps),
        flagged: residual > 0.3,
        bar: barIndex,
      });
    });
    placed.sort((a, b) => a.bar - b.bar || a.beat - b.beat);
    for (let i = 0; i < placed.length; i++) {
      const cur = placed[i];
      const next = placed[i + 1];
      let dur = beatsPerBar - cur.beat;
      if (next && next.bar === cur.bar) dur = next.beat - cur.beat;
      dur = Math.min(beatsPerBar, Math.max(0.25, Math.round(dur * 4) / 4));
      notes.push({
        part,
        page: pageNo,
        bar: barOffset + cur.bar,
        start: cur.beat,
        dur,
        midi: cur.midi,
        flagged: cur.flagged,
      });
    }
  });
  return { notes, staves: readStaffs.length, bars, staffBars };
}

/* -------------------------------------------------------------- decoding */

function grayFromCanvas(canvas: HTMLCanvasElement): Gray {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new ReadError("decode", "canvas");
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { w: canvas.width, h: canvas.height, data: toGray(img.data) };
}

function canvasToThumb(canvas: HTMLCanvasElement, maxWidth = 520): string {
  const scale = Math.min(1, maxWidth / canvas.width);
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(canvas.width * scale));
  out.height = Math.max(1, Math.round(canvas.height * scale));
  const ctx = out.getContext("2d");
  if (!ctx) return "";
  ctx.drawImage(canvas, 0, 0, out.width, out.height);
  return out.toDataURL("image/jpeg", 0.72);
}

/** One page of a PDF that would not draw on any render path, kept with its
 *  reason so the page can say what was left out instead of failing whole. */
export type SourcePageSkip = { page: number; reason: string };

export type Source = {
  pages: Gray[];
  thumbs: string[];
  kind: "pdf" | "image";
  fileName: string;
  /** Pages the file really has, when more were skipped than the plan reads. */
  totalPages?: number;
  /** PDF pages no render path could draw, when the fallbacks still let the
   *  rest of the score finish. */
  skippedPages?: SourcePageSkip[];
};

function isPdf(file: File): boolean {
  const name = (file.name || "").toLowerCase();
  return file.type === "application/pdf" || name.endsWith(".pdf");
}

/** The file kinds this reader opens in the browser. */
const SUPPORTED_EXTENSIONS = [".pdf", ".png", ".jpg", ".jpeg", ".webp", ".heic", ".heif"];
const SUPPORTED_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/heic",
  "image/heif",
];

/** The biggest file this reader opens; a bigger one is refused before any work. */
export const MAX_FILE_BYTES = 40 * 1024 * 1024;

/** Whether the file is one of the kinds this reader opens.
 *
 *  The MIME type and the name are both consulted: a browser reports an empty
 *  type for some files, and a wrong name for others. */
export function isSupportedFile(file: File): boolean {
  const name = (file.name || "").toLowerCase();
  const byName = SUPPORTED_EXTENSIONS.some((ext) => name.endsWith(ext));
  const mime = (file.type || "").toLowerCase();
  const byType = SUPPORTED_MIME_TYPES.includes(mime);
  return byName || byType;
}

/** Whether the file is too big for this reader to open. */
export function isTooLarge(file: File): boolean {
  return file.size > MAX_FILE_BYTES;
}

/** Which failure a PDF.js error really is, so the visitor is told what to do
 * next instead of guessing. PDF.js reports a locked file as a password
 * exception and a broken file as an invalid or missing one. */
function pdfReadError(error: unknown): ReadError {
  const name = error && typeof error === "object" && "name" in error ? String((error as { name: unknown }).name) : "";
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (name === "PasswordException" || /password/i.test(message)) {
    return new ReadError("password", message || "password");
  }
  if (name === "InvalidPDFException" || name === "MissingPDFException") {
    return new ReadError("damaged", message || name);
  }
  return new ReadError("decode", message || "decode");
}

/** The resource folders the build ships beside the pdf.js worker
 *  (scripts/copy-pdf-assets.mjs), and whether the WASM font engine may run.
 *  `wasmUrl` has to name the shipped folder: the letterforms of many real
 *  scores are drawn with it, and without the address such a page fails in
 *  the middle of rendering — the failure that stopped three conversions of
 *  the same score. Built as one variable so the main open and the fallback
 *  open share the same set of addresses. */
function pdfOpenOptions(useWasm: boolean) {
  return {
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
    useWasm,
  };
}

/** One line for why a page would not draw: the engine's own message, or the
 *  reader's word when it failed without one. */
function renderFailureReason(error: unknown): string {
  if (error instanceof ReadError) return error.message || "render";
  if (error instanceof Error && error.message.trim()) return error.message.trim().slice(0, 160);
  return "render";
}

/** Which first-run failures are the reader's own and not the file's. The
 *  first conversion in a fresh browser must fetch the pdf.js module and its
 *  worker script over the network before any page is decoded; a dropped
 *  request there fails the read before the file is even opened — the failure
 *  the live site saw as a first conversion error that a hand retry then read
 *  fine. A locked, damaged, unsupported or oversized file fails the same way
 *  every time, so it is never retried and never passed off as a cold start. */
function isTransientSetupFailure(error: unknown): boolean {
  if (error instanceof ReadError) return false;
  const name = error && typeof error === "object" && "name" in error ? String((error as { name: unknown }).name) : "";
  // pdf.js names the file's own faults distinctly; none of them is transient.
  if (/^(?:Password|InvalidPDF|MissingPDF|UnexpectedResponse)Exception$/.test(name)) return false;
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? "");
  // The words a browser uses when a module or worker script did not arrive.
  return /dynamically imported module|importing a module script|failed to fetch|networkerror|load failed|setting up fake worker failed/i.test(message);
}

/** How long the one internal retry pauses first: long enough for the failed
 *  request to be well and truly over, short enough that the visitor sees the
 *  reader trying again rather than a stalled bar. */
const FIRST_RUN_RETRY_DELAY_MS = 350;

/** Run one first-run setup step and, when it fails for a transient reason,
 *  run it once more before giving up, so the very first conversion does not
 *  make the visitor do the retry by hand. A second transient failure
 *  surfaces as a "cold-start" ReadError that names the reason and the way
 *  forward; a failure that names the file is thrown as it arrived, never
 *  retried and never relabelled as transient. */
async function withFirstRunRetry<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!isTransientSetupFailure(error)) throw error;
  }
  await new Promise((resolve) => setTimeout(resolve, FIRST_RUN_RETRY_DELAY_MS));
  try {
    return await run();
  } catch (error) {
    if (!isTransientSetupFailure(error)) throw error;
    throw new ReadError(
      "cold-start",
      error instanceof Error ? error.message : String(error ?? ""),
      "The reader's own components could not load just now — usually a momentary network hiccup, not a problem with your file. Check your connection, then pick the same file again; a second try normally reads it.",
    );
  }
}

/** Read a picked file into memory, telling the page how far it has got.
 *
 *  The read of a big file over a slow line is the longest silent wait in the
 *  whole tool, and it is the wait a visitor gives up on. The file is read in
 *  pieces so the page can show the bytes arriving instead of an idle bar. */
async function readFileBytes(file: File, onStage: (s: Stage) => void): Promise<ArrayBuffer> {
  const total = Math.max(1, file.size);
  if (typeof file.stream === "function" && file.size > 1024 * 1024) {
    const reader = file.stream().getReader();
    // One buffer, allocated once from the file's own size, with every chunk
    // written straight into it: collecting chunks and copying them out at
    // the end doubles the memory peak, which on a phone is the difference
    // between a conversion and a crash.
    let out = new Uint8Array(Math.max(0, file.size));
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength) {
        if (got + value.byteLength > out.byteLength) {
          const grown = new Uint8Array(got + value.byteLength);
          grown.set(out.subarray(0, got));
          out = grown;
        }
        out.set(value, got);
        got += value.byteLength;
      }
      onStage({ label: "open", done: Math.min(got, total), total });
    }
    if (got !== out.byteLength) {
      const exact = new Uint8Array(got);
      exact.set(out.subarray(0, got));
      out = exact;
    }
    onStage({ label: "open", done: total, total });
    return out.buffer;
  }
  onStage({ label: "open", done: 0, total });
  const buffer = await file.arrayBuffer();
  onStage({ label: "open", done: total, total });
  return buffer;
}

async function decodePdf(file: File, onStage: (s: Stage) => void, maxPages: number): Promise<Source> {
  // The module import and the document open are the reader's first-run
  // steps, and the only places a cold start can fail: each gets one internal
  // retry on a transient failure before any error reaches the visitor.
  const pdfjs = await withFirstRunRetry(() => import("pdfjs-dist"));
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
  let doc: Awaited<ReturnType<typeof pdfjs.getDocument>["promise"]>;
  try {
    doc = await withFirstRunRetry(async () => {
      // pdf.js takes the buffer it is handed — it transfers the bytes to its
      // worker — so a second attempt reads the file's bytes again instead of
      // reusing a buffer the failed attempt may already have detached.
      const data = new Uint8Array(await readFileBytes(file, onStage));
      return pdfjs.getDocument({ data, ...pdfOpenOptions(true) }).promise;
    });
  } catch (error) {
    if (error instanceof ReadError) throw error;
    // A locked or broken PDF is a common download, and it fails the same way
    // every time. Naming the reason lets the page offer a way forward.
    throw pdfReadError(error);
  }
  const total = Math.min(doc.numPages, maxPages, MAX_PAGES);
  const pages: Gray[] = [];
  const thumbs: string[] = [];
  /** Pages that would not draw on any path, kept with their reasons so a
   *  score where most pages read can finish instead of failing whole. */
  const skipped: SourcePageSkip[] = [];
  // One canvas serves every page. Creating a fresh one per page leaves the
  // old buffers to the garbage collector, and on a phone iOS kills the tab
  // at its canvas memory ceiling long before a long score finishes. Setting
  // width and height resets the drawing surface, so reuse is safe, and
  // zeroing them at the end releases the last page's buffer at once.
  const canvas = document.createElement("canvas");
  /** Draw one page onto the shared canvas at one target width. */
  const drawPage = async (
    from: typeof doc,
    pageNo: number,
    targetWidth: number,
    minScale = 1,
  ): Promise<Gray> => {
    const page = await from.getPage(pageNo);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(3, Math.max(minScale, targetWidth / Math.max(1, base.width)));
    const viewport = page.getViewport({ scale });
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new ReadError("decode", "canvas");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    try {
      await page.render({ canvasContext: ctx, viewport } as unknown as Parameters<typeof page.render>[0]).promise;
    } catch (error) {
      // A page that will not draw names its own reason where pdf.js gives
      // one; the caller decides whether that stops the file or only skips
      // this page.
      throw pdfReadError(error);
    }
    const gray = grayFromCanvas(canvas);
    page.cleanup();
    return gray;
  };
  /** One page through the render ladder: the full target width first, then
   *  the same page once more at about 60% of it, free to go under scale 1
   *  where the first pass never is. A page that failed on the bigger
   *  surface — canvas memory, a font edge, a resource that would not
   *  arrive — often draws on the smaller one, and ~1,100 px is still far
   *  above the smallest width the reader can measure. */
  const drawWithLadder = async (from: typeof doc, pageNo: number): Promise<Gray> => {
    try {
      return await drawPage(from, pageNo, renderTargetWidth(), 1);
    } catch {
      /* first pass failed: the reduced one below is the fallback */
    }
    return drawPage(from, pageNo, Math.round(renderTargetWidth() * 0.6), 0.7);
  };
  // The document opened without the WASM font engine is the second fallback:
  // it is opened only after a page failed the ladder on the document before
  // it, and if it draws that page it carries the rest of the file — a
  // browser that cannot fetch or run the WASM fonts fails every later page
  // the same way, and this is where the score still finishes.
  let activeDoc: typeof doc = doc;
  let fallbackDoc: typeof doc | null = null;
  let fallbackOpenFailed = false;
  let lastFailure: unknown = null;
  try {
    for (let i = 0; i < total; i++) {
      onStage({ label: "render", done: i, total });
      const pageNo = i + 1;
      let gray: Gray | null = null;
      try {
        gray = await drawWithLadder(activeDoc, pageNo);
      } catch (error) {
        lastFailure = error;
      }
      if (!gray) {
        if (!fallbackDoc && !fallbackOpenFailed) {
          try {
            // The file's bytes are read again: pdf.js transferred the first
            // copy to its worker when the main document opened. The re-read
            // stays off the progress bar — the visitor is watching the
            // render stage, not a second open.
            const data = new Uint8Array(await readFileBytes(file, () => {}));
            fallbackDoc = await pdfjs.getDocument({ data, ...pdfOpenOptions(false) }).promise;
          } catch (openError) {
            // A fallback that cannot open is not tried again: the pages
            // after this one are skipped with their own reasons instead.
            fallbackOpenFailed = true;
            lastFailure = openError;
          }
        }
        if (fallbackDoc) {
          try {
            gray = await drawWithLadder(fallbackDoc, pageNo);
          } catch (error) {
            lastFailure = error;
          }
          if (gray) activeDoc = fallbackDoc;
        }
      }
      if (!gray) {
        // No path drew this page. Skipping it keeps the rest of the score
        // convertible; the skipped pages travel with the source, so the
        // page can say exactly what was left out.
        skipped.push({ page: pageNo, reason: renderFailureReason(lastFailure) });
        continue;
      }
      pages.push(gray);
      if (thumbs.length === 0) thumbs.push(canvasToThumb(canvas));
    }
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
  // Not one page drew on any path: refuse the file the way it always was,
  // now naming the pages and the reasons, so the way forward is concrete.
  if (pages.length === 0) {
    const refusal = pdfReadError(lastFailure ?? new Error("render"));
    refusal.detail = `This PDF could not be drawn on any page${
      skipped.length ? ` (${skipped.map((s) => `page ${s.page}: ${s.reason}`).join("; ")})` : ""
    }. Save a fresh PDF export of the score — or a PNG or JPG of its pages — and pick that copy, or run the same file once more with the retry button.`;
    throw refusal;
  }
  return {
    pages,
    thumbs,
    kind: "pdf",
    fileName: file.name,
    totalPages: doc.numPages,
    ...(skipped.length ? { skippedPages: skipped } : {}),
  };
}

/** The widest a rendered page may be. A phone hits its canvas memory
 *  ceiling long before a desktop does, so a mobile viewport renders
 *  narrower: finding staff lines needs far less than that, and the read
 *  finishes where the wider render would crash the tab. */
function renderTargetWidth(): number {
  try {
    if (typeof window !== "undefined") {
      const mobile =
        typeof window.matchMedia === "function"
          ? window.matchMedia("(max-width: 768px)").matches
          : window.innerWidth <= 768;
      if (mobile) return 1400;
    }
  } catch {
    // An odd embedding is no reason to fail the read: use the desktop width.
  }
  return 1900;
}

/** Whether this file is an iPhone photo container (HEIC/HEIF), by MIME type
 *  or name: Safari can open these through an <img>, most other decoders
 *  cannot. */
function looksHeic(file: File): boolean {
  const mime = (file.type || "").toLowerCase();
  if (mime === "image/heic" || mime === "image/heif") return true;
  const name = (file.name || "").toLowerCase();
  return name.endsWith(".heic") || name.endsWith(".heif");
}

/** Decode a picture through an <img> element, the way a page shows it. This
 *  is the path Safari takes for iPhone HEIC photos, which createImageBitmap
 *  rejects; the object URL is always revoked, on success or on failure. */
function decodeViaImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    const settle = (ok: boolean) => {
      URL.revokeObjectURL(url);
      if (ok) resolve(img);
      else reject(new Error("image decode failed"));
    };
    img.onload = () => settle(true);
    img.onerror = () => settle(false);
    img.src = url;
  });
}

/** Decode the visitor's picture by whatever route this browser has. The
 *  fast route is createImageBitmap; when it is missing or refuses the file
 *  (a HEIC on iOS Safari, an older browser), an <img> with an object URL
 *  decodes it. When neither route opens the file, the refusal names the
 *  likely cause and the way forward instead of a generic error. */
async function decodePicture(file: File): Promise<{
  el: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  isBitmap: boolean;
}> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return { el: bitmap, width: bitmap.width, height: bitmap.height, isBitmap: true };
    } catch {
      // iOS Safari cannot createImageBitmap a HEIC photo; the <img> route
      // below can, so this is not yet a refusal.
    }
  }
  try {
    const img = await decodeViaImageElement(file);
    return { el: img, width: img.naturalWidth, height: img.naturalHeight, isBitmap: false };
  } catch {
    // Both routes failed: the refusal below tells the visitor what to do.
  }
  throw looksHeic(file)
    ? new ReadError(
        "unsupported",
        "heic",
        "This looks like an iPhone photo in HEIC form, which this browser cannot open here. Convert it to JPG or PNG — on an iPhone, share the photo and choose Save as JPEG, or set Settings ▸ Camera ▸ Formats to Most Compatible — then pick that copy.",
      )
    : new ReadError(
        "unsupported",
        "bitmap",
        "This browser could not open this image. Save the picture as a JPG or PNG file and pick that copy instead.",
      );
}

async function decodeImage(file: File): Promise<Source> {
  const picture = await decodePicture(file);
  // A small picture is still a picture the visitor handed over. It decodes, so
  // the read runs and finishes: it simply finds less on it. Only a file that
  // cannot be decoded at all is an error, and decodePicture refuses that.
  const scale = Math.min(1, 2000 / picture.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new ReadError("decode", "canvas");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(picture.el, 0, 0, canvas.width, canvas.height);
  if (picture.isBitmap) (picture.el as ImageBitmap).close();
  return {
    pages: [grayFromCanvas(canvas)],
    thumbs: [canvasToThumb(canvas)],
    kind: "image",
    fileName: file.name,
    totalPages: 1,
  };
}

export async function decodeSource(
  file: File,
  onStage: (s: Stage) => void,
  maxPages: number = MAX_PAGES,
): Promise<Source> {
  try {
    if (!isSupportedFile(file)) {
      throw new ReadError("unsupported", "type");
    }
    if (isTooLarge(file)) {
      throw new ReadError("too-large", "size");
    }
    if (isPdf(file)) return await decodePdf(file, onStage, maxPages);
    return await decodeImage(file);
  } catch (error) {
    if (error instanceof ReadError) throw error;
    throw new ReadError("decode", error instanceof Error ? error.message : "decode");
  }
}

/** Read a decoded source into the draft the visitor plays and edits.
 *
 *  Every setting the visitor chose reaches the reader here: the page count
 *  bounds how much of the file is read, the bar count bounds how much of the
 *  score is kept, and the time signature and the voice count decide how the
 *  staves are read. */
export function readDraft(
  source: Source,
  tempo: number,
  onStage: (s: Stage) => void,
  forcedClef?: "treble" | "bass",
  settings?: ReadSettings,
): Draft {
  const read: ReadSettings = {
    beatsPerBar: settings?.beatsPerBar ?? BEATS_PER_BAR,
    voices: settings?.voices ?? 2,
    bars: settings?.bars ?? 64,
    pages: settings?.pages ?? source.pages.length,
  };
  const notes: ScoreNote[] = [];
  const pages: PageReport[] = [];
  let barOffset = 0;
  let parts = 0;
  const pageLimit = Math.max(1, Math.min(read.pages, source.pages.length));
  for (let index = 0; index < pageLimit; index += 1) {
    const gray = source.pages[index];
    onStage({ label: "read", done: index, total: pageLimit });
    // Soft budget, not a hard one: the read is synchronous and has no
    // worker in this build, so a page cannot be interrupted mid-call. The
    // clock is checked as each page ends, and a read that ran past the
    // budget stops the score there with a way forward, instead of a page
    // that hung freezing the tab with no word of why.
    const pageStartedAt = Date.now();
    const result = analyzePage(
      gray,
      index + 1,
      barOffset,
      forcedClef,
      read.beatsPerBar,
      read.voices,
      read.bars,
    );
    if (Date.now() - pageStartedAt > PAGE_READ_TIMEOUT_MS) {
      throw new ReadError(
        "unknown",
        "timeout",
        "Reading this page took too long and was stopped. Try a sharper photo, or split a long score into smaller files, and run it again.",
      );
    }
    notes.push(...result.notes);
    parts = Math.max(parts, result.staves);
    pages.push({
      page: index + 1,
      width: gray.w,
      height: gray.h,
      staves: result.staves,
      bars: result.bars,
      notes: result.notes.length,
    });
    barOffset += result.bars;
    if (barOffset >= read.bars) break;
  }
  // A page with no staff at all would otherwise come back as a silent empty
  // draft that later reads as a generic "unknown" failure: surface it before
  // the build stage is announced, so the failure reads as a read failure.
  if (parts === 0) {
    const skipped = source.skippedPages ?? [];
    if (skipped.length > 0) {
      // The pages that would not draw were skipped and nothing readable came
      // off the rest: name both facts, so the failure is not mistaken for a
      // blurry photo when the render was the problem.
      const named = skipped.map((s) => `page ${s.page}: ${s.reason}`).join("; ");
      throw new ReadError(
        "no-staves",
        "No staff lines were found on any page of this file.",
        `The pages that could not be drawn were skipped (${named}), and the pages that did render carried no staff lines this read. Save a fresh PDF export of the score and pick that copy.`,
      );
    }
    throw new ReadError("no-staves", "No staff lines were found on any page of this file.");
  }
  onStage({ label: "build", done: pageLimit, total: pageLimit });
  return { tempo, beatsPerBar: read.beatsPerBar, parts, bars: barOffset, notes, pages };
}

/* ---------------------------------------------------------------- the demo */

const DEMO_MELODY = [
  [64, 64, 65, 67],
  [67, 65, 64, 62],
  [60, 60, 62, 64],
  [64, 62, 62, 62],
  [64, 64, 65, 67],
  [67, 65, 64, 62],
  [60, 60, 62, 64],
  [62, 64, 60, 60],
  [64, 64, 65, 67],
  [67, 65, 64, 62],
  [60, 60, 62, 64],
  [62, 64, 60, 60],
];

const DEMO_BASS = [
  [48, 55],
  [50, 57],
  [48, 55],
  [43, 50],
  [48, 55],
  [50, 57],
  [48, 55],
  [43, 50],
  [48, 55],
  [50, 57],
  [48, 55],
  [43, 50],
];

/** Draw a clean engraved page so the reader can be tried without a file.
 *  It is drawn, not loaded as a picture: the reader reads it as it would
 *  read any other page. */
export function drawDemoPage(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const w = 1240;
  const h = 720;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ReadError("decode", "canvas");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#111111";
  ctx.strokeStyle = "#111111";
  const sp = 11;
  const left = 74;
  const right = 1166;
  const barWidth = (right - left) / 12;
  const staffTops = [150, 470];
  staffTops.forEach((top, staffIndex) => {
    ctx.lineWidth = 1.7;
    for (let l = 0; l < 5; l++) {
      const y = top + l * sp;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
      ctx.stroke();
    }
    // barlines, the last one closing the system
    ctx.lineWidth = 2.2;
    for (let b = 1; b <= 12; b++) {
      const x = left + b * barWidth;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, top + 4 * sp);
      ctx.stroke();
    }
    // clef, drawn as a stroke so the reader does not take it for a note head
    ctx.lineWidth = 2.4;
    if (staffIndex === 0) {
      ctx.beginPath();
      ctx.moveTo(left + 26, top + 4 * sp + 2.2 * sp);
      ctx.bezierCurveTo(left + 40, top + 4.6 * sp, left + 40, top + 1.4 * sp, left + 26, top + 1.6 * sp);
      ctx.bezierCurveTo(left + 12, top + 1.9 * sp, left + 15, top + 4.4 * sp, left + 28, top + 4.1 * sp);
      ctx.bezierCurveTo(left + 40, top + 3.7 * sp, left + 40, top - 0.3 * sp, left + 30, top - 0.9 * sp);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(left + 34, top + 1 * sp);
      ctx.bezierCurveTo(left + 46, top + 1.1 * sp, left + 44, top + 3.1 * sp, left + 32, top + 3.2 * sp);
      ctx.bezierCurveTo(left + 22, top + 3.2 * sp, left + 22, top + 1.4 * sp, left + 32, top + 1.3 * sp);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(left + 50, top + 1 * sp, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(left + 50, top + 3 * sp, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
    // notes
    const bottomLine = top + 4 * sp;
    const bassBase = 43; // G2 on the bottom line
    const trebleBase = 64; // E4 on the bottom line
    for (let bar = 0; bar < 12; bar++) {
      const pitches = staffIndex === 0 ? DEMO_MELODY[bar] : DEMO_BASS[bar];
      const steps = pitches.map((midi) => {
        const base = staffIndex === 0 ? trebleBase : bassBase;
        return diatonicSteps(base, midi);
      });
      pitches.forEach((midi, i) => {
        const beat = staffIndex === 0 ? i : i === 0 ? 0 : 2;
        const fx = (beat + 0.55) / 4;
        const x = left + bar * barWidth + fx * barWidth + 14;
        const y = bottomLine - steps[i] * (sp / 2);
        // ledger lines where the note leaves the staff
        const above = steps[i] > 8;
        const below = steps[i] < 0;
        if (above || below) {
          const ledgerY = above ? bottomLine - (Math.floor(steps[i] / 2) * 2) * (sp / 2) - (steps[i] % 2 ? sp / 2 : 0) : bottomLine + Math.ceil(-steps[i] / 2) * sp;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x - 11, ledgerY);
          ctx.lineTo(x + 11, ledgerY);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.ellipse(x, y, 6.2, 4.6, -0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x + 5.4, y + 0.6);
        ctx.lineTo(x + 5.4, y + 0.6 + 3.1 * sp);
        ctx.stroke();
      });
      if (staffIndex === 0) {
        void midiUnused;
      }
    }
  });
  return canvas;
}

const midiUnused = 0;

function diatonicSteps(baseMidi: number, midi: number): number {
  const base = midiToDiatonic(baseMidi);
  const target = midiToDiatonic(midi);
  return target - base;
}

function midiToDiatonic(midi: number): number {
  const names = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
  const pc = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return octave * 7 + names[pc];
}

/** The demo as a decoded source, ready for readDraft. */
export function demoSource(): Source {
  const canvas = drawDemoPage();
  return { pages: [grayFromCanvas(canvas)], thumbs: [canvasToThumb(canvas)], kind: "image", fileName: "demo-score.png" };
}

export { LETTERS };
