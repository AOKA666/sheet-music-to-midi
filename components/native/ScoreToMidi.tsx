"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import {
  decodeSource,
  demoSource,
  noteSeconds,
  pitchName,
  ReadError,
  readDraft,
  type Draft,
  type ScoreNote,
  type Source,
  type Stage,
} from "../../lib/omr/engine";
import { midiBlob } from "../../lib/omr/midi";
import { MAX_FREE_PAGES } from "../../lib/pricing";

type Phase = "idle" | "working" | "ready" | "error";

type AudioNodePair = { osc: OscillatorNode; gain: GainNode };

function mmss(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? "0" : ""}${r}`;
}

const FLAT = ["C", "D", "E", "F", "G", "A", "B"];

function beatOf(note: ScoreNote, beatsPerBar: number): number {
  return note.bar * beatsPerBar + note.start;
}

export function ScoreToMidi({ t }: { t: UiStrings }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [tempo, setTempo] = useState(96);
  const [clef, setClef] = useState<"auto" | "treble" | "bass">("auto");
  const [pageCount, setPageCount] = useState(1);
  const [timeSignature, setTimeSignature] = useState("3/4");
  const [voiceCount, setVoiceCount] = useState(2);
  const [barCount, setBarCount] = useState(8);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [notes, setNotes] = useState<ScoreNote[]>([]);
  const [thumb, setThumb] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [loadedSource, setLoadedSource] = useState<Source | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>({ label: "render", done: 0, total: 1 });
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [over, setOver] = useState(false);
  const [pageCut, setPageCut] = useState<{ read: number; total: number } | null>(null);

  const fileInput = useRef<HTMLInputElement | null>(null);
  const tempoInput = useRef<HTMLInputElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const nodesRef = useRef<AudioNodePair[]>([]);
  const rafRef = useRef(0);
  const originRef = useRef(0);
  const positionRef = useRef(0);

  const beatsPerBar = draft?.beatsPerBar ?? 4;
  const total = draft ? Math.max(1, noteSeconds({ ...draft, tempo })) : 0;

  const resultRef = useRef<HTMLDivElement | null>(null);

  const stopAll = useCallback(() => {
    for (const pair of nodesRef.current) {
      try {
        pair.osc.stop();
      } catch {
        /* already stopped */
      }
      try {
        pair.gain.disconnect();
      } catch {
        /* already gone */
      }
    }
    nodesRef.current = [];
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
  }, []);

  useEffect(() => () => stopAll(), [stopAll]);

  // On a phone the answer lands below the fold; bring it to where the visitor
  // is looking as soon as it exists. Desktop already shows it in place.
  useEffect(() => {
    if (phase !== "ready") return;
    const el = resultRef.current;
    if (!el || typeof window === "undefined" || window.innerWidth > 860) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [phase]);

  const absSeconds = useCallback(
    (note: ScoreNote, bpm: number) => ((note.bar * beatsPerBar + note.start) * 60) / Math.max(20, bpm),
    [beatsPerBar],
  );

  const play = useCallback(
    async (from: number, bpm: number, list: ScoreNote[]) => {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor || list.length === 0) return;
      if (!ctxRef.current) ctxRef.current = new Ctor();
      const ctx = ctxRef.current;
      if (ctx.state === "suspended") await ctx.resume();
      stopAll();
      const totalSeconds = Math.max(1, ((draft?.bars ?? 0) * beatsPerBar * 60) / Math.max(20, bpm));
      const start = Math.max(0, Math.min(from, totalSeconds - 0.05));
      const t0 = ctx.currentTime + 0.06;
      originRef.current = t0 - start;
      const pairs: AudioNodePair[] = [];
      for (const note of list) {
        const at = absSeconds(note, bpm);
        if (at < start - 0.03) continue;
        const when = originRef.current + at;
        const dur = Math.max(0.09, (note.dur * 60) / Math.max(20, bpm));
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.value = 440 * Math.pow(2, (note.midi - 69) / 12);
        const begin = Math.max(ctx.currentTime, when);
        gain.gain.setValueAtTime(0.0001, begin);
        gain.gain.exponentialRampToValueAtTime(0.2, begin + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(begin);
        osc.stop(when + dur + 0.03);
        pairs.push({ osc, gain });
      }
      nodesRef.current = pairs;
      setPlaying(true);
      setAudioBlocked(false);
      const tick = () => {
        const now = ctx.currentTime - originRef.current;
        if (now >= totalSeconds) {
          stopAll();
          setPlaying(false);
          positionRef.current = totalSeconds;
          setPosition(totalSeconds);
          return;
        }
        positionRef.current = Math.max(0, now);
        setPosition(Math.max(0, now));
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [absSeconds, beatsPerBar, draft, stopAll],
  );

  const pause = useCallback(() => {
    stopAll();
    setPlaying(false);
  }, [stopAll]);

  const fail = useCallback(
    (err: unknown) => {
      const code = err instanceof ReadError ? err.code : "decode";
      const text =
        code === "too-small"
          ? t.errTooSmall
          : code === "unsupported"
            ? t.errUnsupported
            : code === "empty"
              ? t.errEmpty
              : t.errGeneric;
      setError(text);
      setPhase("error");
      setPlaying(false);
      stopAll();
    },
    [stopAll, t],
  );

  const readSource = useCallback(
    async (source: Source) => {
      setStage({ label: "read", done: 0, total: Math.max(1, source.pages.length) });
      // Let the working state paint before the heavy read starts: the browser
      // cannot draw the progress bar while the reading blocks the main thread.
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      const typed = tempoInput.current ? Number(tempoInput.current.value) : tempo;
      const bpm = Number.isFinite(typed) ? Math.min(300, Math.max(20, Math.round(typed))) : tempo;
      // The visitor's settings decide how much of the file is read and how it
      // is read: the page limit stops the reader, the bar limit truncates the
      // score, the time signature sets the beat grid and the voice count says
      // how many staves of the score to read.
      const sigParts = timeSignature.split("/");
      const sigBeats = Number(sigParts[0]);
      const sigUnit = Number(sigParts[1]);
      const beatsPerBarSetting =
        Number.isFinite(sigBeats) && Number.isFinite(sigUnit) && sigBeats > 0 && sigUnit > 0
          ? sigBeats * (4 / sigUnit)
          : 4;
      const settings = {
        pages: Math.min(MAX_FREE_PAGES, Math.max(1, Math.round(pageCount))),
        beatsPerBar: beatsPerBarSetting,
        voices: Math.max(1, Math.round(voiceCount)),
        bars: Math.max(1, Math.round(barCount)),
      };
      const raw = readDraft(
        source,
        bpm,
        (s) => setStage(s),
        clef === "auto" ? undefined : clef,
        settings,
      );
      // A page full of tables and rules can look like a couple of stray notes.
      // Read that as "no notation here" rather than publishing a wrong score.
      const pagesRead = Math.max(1, source.pages.length);
      const totalPages = Math.max(pagesRead, source.totalPages ?? pagesRead);
      setPageCut(totalPages > pagesRead ? { read: pagesRead, total: totalPages } : null);
      // A read that finished is a result, whatever it found. Wiping a
      // completed read to zero bars here is what used to throw the visitor
      // back to the waiting state on a page with no printed music on it.
      const next = raw;
      setTempo(bpm);
      setDraft(next);
      setNotes(next.notes);
      setThumb(source.thumbs[0] ?? null);
      setFileName(source.fileName);
      setSelected(null);
      setPosition(0);
      positionRef.current = 0;
      setPhase("ready");
    },
    [tempo, clef, pageCount, timeSignature, voiceCount, barCount],
  );

  const runFile = useCallback(
    async (picked: File) => {
      stopAll();
      setPlaying(false);
      setPhase("working");
      setError(null);
      setDraft(null);
      setNotes([]);
      setPosition(0);
      setFileName(picked.name);
      setStage({ label: "render", done: 0, total: 1 });
      try {
        const source = await decodeSource(picked, (s) => setStage(s), MAX_FREE_PAGES);
        setLoadedSource(source);
        await readSource(source);
      } catch (err) {
        fail(err);
      }
    },
    [fail, readSource, stopAll],
  );

  const runDemo = useCallback(async () => {
    stopAll();
    setPlaying(false);
    setPhase("working");
    setError(null);
    setDraft(null);
    setNotes([]);
    setPosition(0);
    setStage({ label: "render", done: 0, total: 1 });
    try {
      const source = demoSource();
      setLoadedSource(source);
      await readSource(source);
    } catch (err) {
      fail(err);
    }
  }, [fail, readSource, stopAll]);

  // A clef change changes how every note on the page is read, so the score is
  // read again straight away: the visitor sees the new reading without
  // pressing Start again.
  const onClef = useCallback(
    (next: "auto" | "treble" | "bass") => {
      setClef(next);
      if (!loadedSource) return;
      void readSource(loadedSource);
    },
    [loadedSource, readSource],
  );

  const onStart = useCallback(() => {
    if (file) {
      void runFile(file);
      return;
    }
    // A demo score is already loaded: a second press keeps the read it has
    // instead of clearing a result the visitor is looking at.
    if (loadedSource) {
      if (phase === "working" || draft) return;
      void readSource(loadedSource);
      return;
    }
    fileInput.current?.click();
  }, [draft, file, loadedSource, phase, readSource, runFile]);

  const onExport = useCallback(() => {
    if (!draft) return;
    const blob = midiBlob({ ...draft, tempo }, notes);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "score-draft.mid";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }, [draft, notes, tempo]);

  const shift = (delta: number) => {
    if (selected === null) return;
    if (playing) pause();
    setNotes((prev) =>
      prev.map((n, i) => (i === selected ? { ...n, midi: Math.max(21, Math.min(108, n.midi + delta)), flagged: true } : n)),
    );
  };
  const removeNote = () => {
    if (selected === null) return;
    if (playing) pause();
    setNotes((prev) => prev.filter((_, i) => i !== selected));
    setSelected(null);
  };

  const flagged = new Set(notes.filter((n) => n.flagged).map((n) => n.bar));
  const pages = draft ? Math.max(1, Math.round(stage.total)) : 0;
  const emptyRead = !!draft && notes.length === 0;
  const summary = draft
    ? draft.bars > 0 && notes.length > 0
      ? formatMessage(t.summary, { bars: draft.bars, tempo, parts: Math.max(1, draft.parts) })
      : pageCut
        ? formatMessage(t.summaryNoBarsCut, { tempo, read: pageCut.read, total: pageCut.total })
        : formatMessage(t.summaryNoBars, { tempo, pages })
    : "";
  const working = phase === "working";
  const progressPct = working ? Math.round((Math.min(stage.done, stage.total) / Math.max(1, stage.total)) * 100) : 0;

  return (
    <section
      id="converter"
      className="ss-tool"
      data-tool
      data-capability="score-to-midi"
      data-operation="tool-spec"
      data-state={phase === "ready" ? "success" : phase}
      aria-busy={working ? "true" : "false"}
      aria-labelledby="ss-tool-title"
    >
      <div className="ss-tool-grid">
        <div className="ss-inputs">
          <div className="ss-tool-head">
            <h2 id="ss-tool-title" className="ss-tool-title">
              {t.toolName}
            </h2>
            {fileName ? <p className="ss-file-name">{fileName}</p> : null}
          </div>

          <label
            className={`ss-drop ss-field-label${over ? " is-over" : ""}`}
            htmlFor="ss-score-file"
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              const picked = e.dataTransfer.files?.[0];
              if (picked) {
                setFile(picked);
                void runFile(picked);
              }
            }}
          >
            <span className="ss-upload-caption">{t.fileLabel}</span>
            <svg className="ss-drop-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M12 16V4M12 4 7 9M12 4l5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <p className="ss-drop-title">{t.dropTitle}</p>
            <p className="ss-drop-hint">{t.dropHint}</p>
            <span className="ss-choose">{t.chooseFile}</span>
            <input
              id="ss-score-file"
              ref={fileInput}
              type="file"
              className="ss-file-input"
              accept="application/pdf,image/png,image/jpeg,image/webp,image/*,application/pdf"
              data-tool-input="score-file"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (!picked) return;
                setFile(picked);
                void runFile(picked);
              }}
            />
          </label>

          <details className="ss-options" open={optionsOpen} onToggle={(e) => setOptionsOpen((e.currentTarget as HTMLDetailsElement).open)}>
            <summary className="ss-options-summary">
              <span className="ss-options-label">{optionsOpen ? t.fewerOptions : t.moreOptions}</span>
              <span className="ss-options-hint">{t.optionsSummary}</span>
            </summary>
            <div className="ss-options-body">
              <div className="ss-settings">
                <div className="ss-field">
                  <label htmlFor="ss-tempo">{t.tempo}</label>
                  <div className="ss-tempo-field">
                    <input
                      id="ss-tempo"
                      ref={tempoInput}
                      type="number"
                      inputMode="numeric"
                      min={20}
                      max={300}
                      step={1}
                      value={tempo}
                      className="ss-field-control"
                      data-tool-input="tempo-bpm"
                      onChange={(e) => {
                        const next = Number(e.target.value);
                        setTempo(Number.isFinite(next) ? Math.min(300, Math.max(20, Math.round(next))) : 96);
                        if (playing) pause();
                      }}
                    />
                    <span className="ss-field-unit">{t.bpm}</span>
                  </div>
                </div>

                <div className="ss-field">
                  <label htmlFor="ss-clef">{t.clef}</label>
                  <select
                    id="ss-clef"
                    className="ss-field-control ss-select"
                    value={clef}
                    data-tool-input="clef-choice"
                    onChange={(e) => onClef(e.target.value as "auto" | "treble" | "bass")}
                  >
                    <option value="auto">{t.clefAuto}</option>
                    <option value="treble">{t.clefTreble}</option>
                    <option value="bass">{t.clefBass}</option>
                  </select>
                </div>

                <div className="ss-field">
                  <label htmlFor="ss-pages">{t.pageCount}</label>
                  <input
                    id="ss-pages"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_FREE_PAGES}
                    step={1}
                    value={pageCount}
                    className="ss-field-control"
                    data-tool-input="page-count"
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setPageCount(Number.isFinite(next) ? Math.min(MAX_FREE_PAGES, Math.max(1, Math.round(next))) : 1);
                    }}
                  />
                  <p className="ss-field-hint">{t.pagesHint}</p>
                </div>

                <div className="ss-field">
                  <label htmlFor="ss-sig">{t.timeSignature}</label>
                  <select
                    id="ss-sig"
                    className="ss-field-control ss-select"
                    value={timeSignature}
                    data-tool-input="time-signature"
                    onChange={(e) => setTimeSignature(e.target.value)}
                  >
                    <option value="2/4">2/4</option>
                    <option value="3/4">3/4</option>
                    <option value="4/4">4/4</option>
                    <option value="6/8">6/8</option>
                    <option value="3/8">3/8</option>
                    <option value="2/2">2/2</option>
                  </select>
                  <p className="ss-field-hint">{t.sigHint}</p>
                </div>

                <div className="ss-field">
                  <label htmlFor="ss-voices">{t.voiceCount}</label>
                  <input
                    id="ss-voices"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={4}
                    step={1}
                    value={voiceCount}
                    className="ss-field-control"
                    data-tool-input="voice-count"
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setVoiceCount(Number.isFinite(next) ? Math.min(4, Math.max(1, Math.round(next))) : 2);
                    }}
                  />
                  <p className="ss-field-hint">{t.voicesHint}</p>
                </div>

                <div className="ss-field">
                  <label htmlFor="ss-bars">{t.barCount}</label>
                  <input
                    id="ss-bars"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={256}
                    step={1}
                    value={barCount}
                    className="ss-field-control"
                    data-tool-input="bar-count"
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setBarCount(Number.isFinite(next) ? Math.min(256, Math.max(1, Math.round(next))) : 8);
                    }}
                  />
                  <p className="ss-field-hint">{t.barsHint}</p>
                </div>
              </div>
            </div>
          </details>

          <button
            type="button"
            className="ss-primary ss-start"
            data-tool-primary
            data-jtbd-action
            aria-disabled={file || loadedSource ? "false" : "true"}
            onClick={onStart}
          >
            {file || loadedSource ? t.startReady : t.startIdle}
          </button>
          <button type="button" className="ss-demo" data-shipsite-example onClick={() => void runDemo()}>
            {t.loadDemo}
          </button>
          <p className="ss-demo-credit" data-shipsite-example-credit>
            {t.demoCredit}
          </p>
        </div>

        <div className="ss-result" ref={resultRef}>
          {working ? (
            <div className="ss-progress">
              <p className="ss-progress-label">
                {stage.label === "render"
                  ? formatMessage(t.stageRender, { page: Math.min(stage.done + 1, stage.total), total: stage.total })
                  : stage.label === "build"
                    ? t.stageBuild
                    : formatMessage(t.stageRead, { page: Math.min(stage.done + 1, stage.total), total: stage.total })}
              </p>
              <div
                className="ss-bar"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPct}
                aria-label={t.toolName}
              >
                <span className="ss-bar-fill" style={{ width: `${Math.max(4, progressPct)}%` }} />
              </div>
              <p className="ss-progress-hint">{t.workingHint}</p>
            </div>
          ) : null}

          {phase === "error" && error ? (
            <div className="ss-error" role="alert">
              <p>{error}</p>
              <button type="button" className="ss-demo" onClick={() => (file ? void runFile(file) : void runDemo())}>
                {t.retry}
              </button>
            </div>
          ) : null}

          {phase === "ready" && draft ? (
            <div className="ss-output">
              <div className="ss-output-head">
                <p className="ss-summary">
                  {summary}
                </p>
                {notes.length > 0 ? (
                  <p className="ss-flagged">{formatMessage(t.flaggedBars, { count: flagged.size })}</p>
                ) : null}
              </div>

              {pageCut ? (
                <div className="ss-limit" data-limit>
                  <p className="ss-limit-line">
                    {formatMessage(t.limitPages, { total: pageCut.total, read: pageCut.read })}
                  </p>
                </div>
              ) : null}

              {notes.length === 0 ? (
                <div className="ss-empty-state">
                  <p className="ss-empty">{formatMessage(t.noStaves, { pages })}</p>
                  <p className="ss-empty-hint">{t.exportEmptyHint}</p>
                  <div className="ss-empty-actions">
                    <button
                      type="button"
                      className="ss-export"
                      data-export
                      data-shipsite-export="midi"
                      onClick={onExport}
                    >
                      {t.exportMidi}
                    </button>
                    <button type="button" className="ss-demo" onClick={() => void runDemo()}>
                      {t.loadDemo}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="ss-transport">
                    <button
                      type="button"
                      className={`ss-play${playing ? " is-playing" : ""}`}
                      data-play
                      aria-label={playing ? t.pause : t.play}
                      onClick={() => {
                        if (playing) {
                          pause();
                        } else {
                          void play(positionRef.current >= total - 0.1 ? 0 : positionRef.current, tempo, notes);
                        }
                      }}
                    >
                      <span aria-hidden="true">{playing ? "❚❚" : "▶"}</span>
                      <span>{playing ? t.pause : t.play}</span>
                    </button>
                    <div className="ss-seek">
                      <label htmlFor="ss-seek-input">{t.seek}</label>
                      <input
                        id="ss-seek-input"
                        type="range"
                        min={0}
                        max={Math.max(1, Math.round(total * 10) / 10)}
                        step={0.1}
                        value={Math.min(position, total)}
                        data-seek
                        onChange={(e) => {
                          const next = Number(e.target.value);
                          positionRef.current = next;
                          setPosition(next);
                          if (playing) void play(next, tempo, notes);
                        }}
                      />
                      <output className="ss-time" htmlFor="ss-seek-input">
                        {mmss(position)} / {mmss(total)}
                      </output>
                    </div>
                    <button
                      type="button"
                      className="ss-export"
                      data-export
                      data-shipsite-export="midi"
                      onClick={onExport}
                    >
                      {t.exportMidi}
                    </button>
                  </div>

                  <p className="ss-flagged" data-transport-state>
                    {playing ? t.transportPlaying : t.transportReady}
                  </p>

                  {audioBlocked ? <p className="ss-error-line">{t.audioBlocked}</p> : null}

                  <div className="ss-reading">
                    {thumb ? (
                      <figure className="ss-source ss-source--result">
                        <img src={thumb} alt={t.sourceAlt} />
                        <figcaption className="ss-source-caption">{t.sourceCaption}</figcaption>
                      </figure>
                    ) : null}
                    <Roll
                      notes={notes}
                      bars={draft.bars}
                      beatsPerBar={beatsPerBar}
                      flagged={flagged}
                      tempo={tempo}
                      position={position}
                      selected={selected}
                      onSelect={(i) => setSelected(i === selected ? null : i)}
                      caption={formatMessage(t.rollCaption, { bars: draft.bars })}
                    />
                  </div>

                  {selected !== null && notes[selected] ? (
                    <div className="ss-editor" role="group" aria-label={t.selected}>
                      <span className="ss-editor-value">
                        {formatMessage(t.selected, {
                          bar: notes[selected].bar + 1,
                          pitch: pitchName(notes[selected].midi),
                        })}
                      </span>
                      <button type="button" className="ss-chip" aria-label={t.semitoneUp} onClick={() => shift(1)}>
                        <span aria-hidden="true">+</span>
                      </button>
                      <button type="button" className="ss-chip" aria-label={t.semitoneDown} onClick={() => shift(-1)}>
                        <span aria-hidden="true">−</span>
                      </button>
                      <button type="button" className="ss-chip ss-chip--wide" onClick={removeNote}>
                        {t.deleteNote}
                      </button>
                      <button type="button" className="ss-demo" onClick={() => setSelected(null)}>
                        {t.clearSelection}
                      </button>
                    </div>
                  ) : null}

                  <button type="button" className="ss-demo ss-again" onClick={() => fileInput.current?.click()}>
                    {t.tryAnother}
                  </button>
                </>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

type RollProps = {
  notes: ScoreNote[];
  bars: number;
  beatsPerBar: number;
  flagged: Set<number>;
  tempo: number;
  position: number;
  selected: number | null;
  onSelect: (index: number) => void;
  caption: string;
};

function Roll({ notes, bars, beatsPerBar, flagged, tempo, position, selected, onSelect, caption }: RollProps) {
  if (notes.length === 0) return null;
  const W = 1000;
  const pad = 10;
  const low = Math.min(...notes.map((n) => n.midi)) - 1;
  const high = Math.max(...notes.map((n) => n.midi)) + 1;
  const rows = Math.max(8, high - low + 1);
  const rowH = Math.max(6, Math.min(14, Math.round(240 / rows)));
  const H = rows * rowH + 16;
  const totalBeats = Math.max(1, bars * beatsPerBar);
  const xOf = (beat: number) => pad + (beat / totalBeats) * (W - pad * 2);
  const yOf = (midi: number) => 8 + (high - midi - 1) * rowH;
  const posBeats = (position * tempo) / 60;
  const labelEvery = totalBeats / beatsPerBar > 16 ? 8 : 4;

  return (
    <figure className="ss-roll">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={caption} preserveAspectRatio="none">
        {Array.from({ length: bars }).map((_, bar) =>
          flagged.has(bar) ? (
            <rect
              key={`f${bar}`}
              x={xOf(bar * beatsPerBar)}
              y={0}
              width={xOf((bar + 1) * beatsPerBar) - xOf(bar * beatsPerBar)}
              height={H}
              className="ss-roll-flag"
            />
          ) : null,
        )}
        {Array.from({ length: bars + 1 }).map((_, bar) => (
          <line
            key={`b${bar}`}
            x1={xOf(bar * beatsPerBar)}
            x2={xOf(bar * beatsPerBar)}
            y1={0}
            y2={H}
            className="ss-roll-line"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {notes.map((note, i) => {
          const x = xOf(beatOf(note, beatsPerBar));
          const w = Math.max(3, xOf(beatOf(note, beatsPerBar) + note.dur) - x - 1.5);
          return (
            <rect
              key={`n${i}`}
              x={x}
              y={yOf(note.midi)}
              width={w}
              height={Math.max(4, rowH - 2)}
              rx={2}
              className={`ss-note${selected === i ? " is-selected" : ""}`}
              role="button"
              tabIndex={0}
              aria-label={`${formatPitch(note.midi)} bar ${note.bar + 1}`}
              onClick={() => onSelect(i)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(i);
                }
              }}
            />
          );
        })}
        <line
          x1={xOf(posBeats)}
          x2={xOf(posBeats)}
          y1={0}
          y2={H}
          className="ss-roll-head"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <figcaption className="ss-roll-caption">
        <span>{caption}</span>
        <span className="ss-roll-bars">
          {Array.from({ length: Math.ceil(bars / labelEvery) }).map((_, i, all) => (
            <span key={`l${i}`}>
              {i * labelEvery + 1}
              {i < all.length - 1 ? " " : null}
            </span>
          ))}
        </span>
      </figcaption>
    </figure>
  );
}

function formatPitch(midi: number): string {
  const name = pitchName(midi);
  return name.replace("#", "♯") || FLAT[0];
}
