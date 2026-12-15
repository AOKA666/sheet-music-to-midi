"use client";
// The sheet music maker: a second tool on the site, for the visitor who has no
// score to convert but wants to write a short melody, hear it and print it.
// Everything runs in the visitor's own browser — nothing is uploaded (P40) —
// and every export action stays visible beside the result it produces (P6/P8).

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ABCJS from "abcjs";

import { Section } from "../Layout";
import type { PageContent } from "../../lib/content";
import type { Route, SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { label } from "../../lib/labels";
import { PageShell } from "./PageShell";
import { ContentSections, FaqList, type CSection } from "./parts";

type MelItem =
  | { kind: "note"; letter: string; octave: number; dur: number }
  | { kind: "rest"; dur: number };

const KEYS = ["C", "D", "E", "F", "G", "A", "B"] as const;
const SEMITONE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// The durations a visitor can pick, in whole notes (ABC L:1/4 units are quarter).
const DURATIONS: { value: string; label: string; units: number }[] = [
  { value: "0.5", label: "Eighth note", units: 0.5 },
  { value: "1", label: "Quarter note", units: 1 },
  { value: "2", label: "Half note", units: 2 },
];

function midiOf(letter: string, octave: number): number {
  return 12 * (octave + 1) + SEMITONE[letter];
}

// ABC token: octave 4 is upper case, 5 lower case; L:1/8 so an eighth is the
// bare token and a quarter is "2".
function abcToken(item: MelItem): string {
  const head = item.kind === "rest" ? "z" : item.octave >= 5 ? item.letter.toLowerCase() : item.letter;
  const len = item.dur === 0.5 ? "" : item.dur === 1 ? "2" : "4";
  return head + len;
}

// A minimal, standards-shaped single-track MIDI file (SMF format 0).
function midiFile(items: MelItem[], bpm: number): Uint8Array {
  const ticksPerQuarter = 480;
  const bytes: number[] = [];
  const push = (...v: number[]) => { bytes.push(...v); };
  const vlq = (value: number): number[] => {
    const seq = [value & 0x7f];
    for (let v = value >> 7; v > 0; v >>= 7) seq.unshift((v & 0x7f) | 0x80);
    return seq;
  };
  push(0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (ticksPerQuarter >> 8) & 0xff, ticksPerQuarter & 0xff);
  const track: number[] = [];
  const tpush = (...v: number[]) => { track.push(...v); };
  // delta time as a variable-length quantity, then raw event bytes
  const tvlq = (delta: number, ...rest: number[]) => {
    tpush(...vlq(delta), ...rest);
  };
  const usPerQuarter = Math.round(60_000_000 / bpm);
  tvlq(0, 0xff, 0x51, 0x03, (usPerQuarter >> 16) & 0xff, (usPerQuarter >> 8) & 0xff, usPerQuarter & 0xff);
  const step = (dur: number) => Math.round(dur * 4 * ticksPerQuarter); // dur is whole notes
  tvlq(0, 0xff, 0x03, 7, 0x4d, 0x65, 0x6c, 0x6f, 0x64, 0x79, 0x00);
  for (const item of items) {
    if (item.kind === "rest") {
      tvlq(step(item.dur));
      continue;
    }
    const note = midiOf(item.letter, item.octave);
    tvlq(0, 0x90, note, 0x64);
    tvlq(step(item.dur) - 10, 0x80, note, 0x00);
    tvlq(10);
  }
  tvlq(0, 0xff, 0x2f, 0x00);
  push(0x4d, 0x54, 0x72, 0x6b, (track.length >> 24) & 0xff, (track.length >> 16) & 0xff, (track.length >> 8) & 0xff, track.length & 0xff, ...track);
  return new Uint8Array(bytes);
}

// A direct Web Audio fallback so the melody is audible even where the soundfont
// CDN is unreachable: a short triangle tone per note, scheduled by hand.
function scheduleFallback(items: MelItem[], bpm: number, ctx: AudioContext): number {
  const whole = (60 / bpm) * 4;
  let t = ctx.currentTime + 0.05;
  for (const item of items) {
    const len = whole * item.dur;
    if (item.kind === "note") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = 440 * Math.pow(2, (midiOf(item.letter, item.octave) - 69) / 12);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.2, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + len * 0.9);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + len);
    }
    t += len;
  }
  return t - ctx.currentTime;
}

type MakerContent = {
  h1?: string;
  heroText?: string;
  ctas?: { label?: string; href?: string; primary?: boolean }[];
  sections?: CSection[];
  faq?: { question: string; answer: string }[];
  closingTitle?: string;
  closingLead?: string;
};

export function SheetMusicMakerPage({
  content,
  config,
  route,
}: {
  content: PageContent;
  config: SiteConfig;
  route: Route;
}) {
  const c = content as unknown as MakerContent;
  const language = (config as unknown as { language?: string }).language ?? "en";
  const t = uiStringsFor(language);
  const faq = c.faq ?? [];

  const [title, setTitle] = useState("");
  const [dur, setDur] = useState(1);
  const [octave, setOctave] = useState(4);
  const [items, setItems] = useState<MelItem[]>([]);
  const [bpm, setBpm] = useState(96);
  const [playing, setPlaying] = useState(false);

  const staffRef = useRef<HTMLDivElement | null>(null);
  const synthRef = useRef<{ pause(): void; resume(): void; stop(): void } | null>(null);
  const fallbackRef = useRef<{ stop(): void } | null>(null);
  const renderRef = useRef<ABCJS.TuneObject[] | null>(null);

  const abc = useMemo(() => {
    const name = title.trim() || "Untitled melody";
    const body = items.length ? items.map(abcToken).join(" ") + " |" : "z4 |";
    return `X:1\nT:${name}\nM:4/4\nL:1/8\nQ:1/4=${bpm}\nK:C\n${body}`;
  }, [items, bpm, title]);

  // Redraw the staff whenever the melody changes, and stop any playback of the
  // previous version: what plays must be what is on the staff now (P9).
  useEffect(() => {
    const el = staffRef.current;
    if (!el || typeof ABCJS.renderAbc !== "function") return;
    el.textContent = "";
    renderRef.current = ABCJS.renderAbc(el, abc, { add_classes: true, responsive: "resize" }) ?? null;
    setPlaying(false);
    synthRef.current?.stop();
    synthRef.current = null;
    if (fallbackRef.current) {
      fallbackRef.current.stop();
      fallbackRef.current = null;
    }
    return () => {
      el.textContent = "";
    };
  }, [abc]);

  const togglePlay = useCallback(async () => {
    if (playing) {
      if (synthRef.current) synthRef.current.pause();
      else fallbackRef.current?.stop();
      setPlaying(false);
      return;
    }
    const visualObj = renderRef.current?.[0];
    if (!visualObj) return;
    if (synthRef.current) {
      synthRef.current.resume();
      setPlaying(true);
      return;
    }
    try {
      if (ABCJS.synth.supportsAudio()) {
        const synth = new ABCJS.synth.CreateSynth();
        await synth.init({ visualObj, options: { soundFontUrl: "https://paulrosen.github.io/midi-js-soundfonts/FluidR3_GS-abcjs/" } });
        await synth.prime();
        synth.start();
        synthRef.current = synth;
        setPlaying(true);
        return;
      }
    } catch {
      // fall through to the local oscillator playback
    }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      const seconds = scheduleFallback(items, bpm, ctx);
      const handle = { stop: () => void ctx.close().catch(() => {}) };
      fallbackRef.current = handle;
      window.setTimeout(() => {
        if (fallbackRef.current === handle) {
          fallbackRef.current = null;
          setPlaying(false);
        }
      }, seconds * 1000);
      setPlaying(true);
    } catch {
      setPlaying(false);
    }
  }, [playing, items, bpm]);

  const downloadMidi = useCallback(() => {
    const data = midiFile(items, bpm);
    const blob = new Blob([data.buffer as ArrayBuffer], { type: "audio/midi" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const slug = (title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "melody");
    a.download = `${slug}.mid`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, [items, bpm, title]);

  const addNote = (letter: string) => setItems((prev) => [...prev, { kind: "note", letter, octave, dur }]);
  const addRest = () => setItems((prev) => [...prev, { kind: "rest", dur }]);
  const undo = () => setItems((prev) => prev.slice(0, -1));
  const clear = () => setItems([]);

  const printName = title.trim() || "Untitled melody";

  return (
    <PageShell path={route.path}>
      <section className="ss-hero ss-lines" aria-labelledby="maker-title">
        <div className="ss-hero-head">
          <h1 id="maker-title">{c.h1}</h1>
        </div>
        <div className="ss-hero-tool" id="maker">
          <div className="melody" data-tool="sheet-music-maker">
            <div className="mel-row">
              <label>
                Melody name
                <input
                  type="text"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="A rain shower"
                  maxLength={60}
                />
              </label>
              <output aria-live="polite">
                {items.filter((item) => item.kind === "note").length} {items.filter((item) => item.kind === "note").length === 1 ? "note" : "notes"}
              </output>
            </div>

            <div className="mel-row mel-edit">
              <label>
                Note length
                <select
                  value={String(dur)}
                  onChange={(event) => setDur(Number(event.target.value))}
                >
                  {DURATIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Octave
                <select value={String(octave)} onChange={(event) => setOctave(Number(event.target.value))}>
                  <option value="4">4 — low</option>
                  <option value="5">5 — high</option>
                </select>
              </label>
              <button type="button" onClick={addRest} disabled={false}>
                Add rest
              </button>
              <button type="button" onClick={undo} disabled={items.length === 0}>
                Undo
              </button>
            </div>

            <p className="sr-only" id="mel-keys-hint">
              Tap a key to add that note at the chosen length and octave.
            </p>
            <div className="mel-keys" role="group" aria-labelledby="mel-keys-hint">
              {KEYS.map((letter) => (
                <button key={letter} type="button" onClick={() => addNote(letter)} aria-label={`Add ${letter}${octave}`}>
                  {letter}
                </button>
              ))}
            </div>

            <div className="mel-staff" ref={staffRef} role="img" aria-label="Engraved sheet music of your melody" />
            <p className="print-name">{printName}</p>

            <div className="mel-row mel-actions">
              <label>
                Tempo
                <input
                  type="range"
                  min={40}
                  max={200}
                  step={4}
                  value={bpm}
                  onChange={(event) => setBpm(Number(event.target.value))}
                  aria-label={`Tempo, ${bpm} beats per minute`}
                />
              </label>
              <output>{bpm} BPM</output>
              <button type="button" onClick={() => void togglePlay()} aria-pressed={playing}>
                {playing ? "Pause" : "Play"}
              </button>
              <button type="button" onClick={() => window.print()}>
                Print / PDF
              </button>
              <button type="button" onClick={clear} disabled={items.length === 0}>
                Clear
              </button>
              <button type="button" onClick={downloadMidi}>
                Download MIDI
              </button>
            </div>
          </div>
        </div>
        {c.heroText ? <p className="ss-hero-lead ss-hero-lead--after">{c.heroText}</p> : null}
      </section>

      <ContentSections sections={c.sections ?? []} />

      {faq.length ? (
        <Section
          id="questions"
          title={label(t, "faqTitle", "Questions about making sheet music")}
          band
          className="ss-section--questions"
        >
          <FaqList entries={faq} />
        </Section>
      ) : null}

      <Section id="start-writing" className="ss-closing" title={c.closingTitle} lead={c.closingLead}>
        {route.lastModified && (
          <small>
            Last updated <time dateTime={route.lastModified}>{route.lastModified}</time>
          </small>
        )}
        <div className="ss-closing-action">
          <a className="ss-primary" href="#maker">
            Write a melody now
          </a>
          <a className="ss-secondary" href="/">
            Convert an existing score instead
          </a>
        </div>
      </Section>
    </PageShell>
  );
}
