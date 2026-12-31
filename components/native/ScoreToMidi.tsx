"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import {
  decodeSource,
  demoSource,
  isSupportedFile,
  isTooLarge,
  noteSeconds,
  pitchName,
  ReadError,
  readDraft,
  type Draft,
  type ScoreNote,
  type Source,
  type SourcePageSkip,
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

function beatOf(note: ScoreNote, beatsPerBar: number): number {
  return note.bar * beatsPerBar + note.start;
}

/** Whether an error reason means the reader found no staff lines on this
 *  file. The reader's own code is "no-staves"; upstream fields and older
 *  passes spell the same failure "no-staff-lines" or "no-staffs", so every
 *  spelling of that one reason counts: the file itself is the cause, and
 *  reading the same file again fails the same way. */
function isNoStaffLinesCode(code: string | null): boolean {
  const normalized = (code ?? "").trim().toLowerCase().replace(/-/g, "_");
  return normalized === "no_staves" || normalized === "no_staffs" || normalized === "no_staff_lines";
}

export function ScoreToMidi({ t, home = false }: { t: UiStrings; home?: boolean }) {
  const alertRef = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState<File | "demo" | null>(null);
  const [draftName, setDraftName] = useState("score-draft.mid");
  const [phase, setPhase] = useState<Phase>("idle");
  const [tempo, setTempo] = useState(120);
  const [clef, setClef] = useState<"treble" | "bass">("treble");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [notes, setNotes] = useState<ScoreNote[]>([]);
  const [thumb, setThumb] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [loadedSource, setLoadedSource] = useState<Source | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  /** The reader's own line for why this run failed, when the failure came
   *  back as a plain error the page can only describe generically (a pdf.js
   *  message, say). A first failure must name its reason, not just show the
   *  generic sentence, so the visitor knows what to change next. */
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>({ label: "open", done: 0, total: 1 });
  const [elapsed, setElapsed] = useState(0);
  /** The visitor asked for another read while this one was still running. */
  const [busy, setBusy] = useState(false);
  /** The size of the file being read, in bytes, so the panel can say how big it is. */
  const [fileBytes, setFileBytes] = useState(0);
  const [playing, setPlaying] = useState(false);
  /** The file the visitor picked, so the panel can name it while it opens. */
  const [openName, setOpenName] = useState<string | null>(null);
  const [position, setPosition] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [over, setOver] = useState(false);
  const [pageCut, setPageCut] = useState<{ read: number; total: number } | null>(null);
  /** PDF pages no render path could draw and this run skipped, so the
   *  result names them instead of reading as a complete score. */
  const [skippedPages, setSkippedPages] = useState<SourcePageSkip[]>([]);
  const [feedback, setFeedback] = useState(false);

  const fileInput = useRef<HTMLInputElement | null>(null);
  const tempoInput = useRef<HTMLInputElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const nodesRef = useRef<AudioNodePair[]>([]);
  const rafRef = useRef(0);
  const originRef = useRef(0);
  const positionRef = useRef(0);
  /** Every read gets a number. Only the newest number may write to the page,
   *  so a slow read that finishes after a newer one cannot overwrite it. */
  const runTokenRef = useRef(0);

  const beatsPerBar = draft?.beatsPerBar ?? 4;
  const total = draft ? Math.max(1, noteSeconds({ ...draft, tempo })) : 0;

  const resultRef = useRef<HTMLDivElement | null>(null);

  // The clock under the progress bar: seconds since the read started, so a
  // long score never looks stalled.
  useEffect(() => {
    if (phase !== "working") {
      setElapsed(0);
      return;
    }
    const started = Date.now();
    setElapsed(0);
    const id = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(id);
  }, [phase]);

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

  // Trust experiment: after a successful conversion, invite feedback once per
  // visitor session. Marks the session first, so it never asks twice, and
  // adds no analytics event of its own.
  useEffect(() => {
    if (phase !== "ready" || !draft || notes.length === 0) return;
    let seen = true;
    try {
      seen = sessionStorage.getItem("exp-2026-12-17-trust-feedback") === "1";
      if (!seen) sessionStorage.setItem("exp-2026-12-17-trust-feedback", "1");
    } catch {
      seen = true; // storage unavailable: stay quiet rather than nag
    }
    if (!seen) setFeedback(true);
  }, [phase, draft, notes.length]);

  const absSeconds = useCallback(
    (note: ScoreNote, bpm: number) => ((note.bar * beatsPerBar + note.start) * 60) / Math.max(20, bpm),
    [beatsPerBar],
  );

  const play = useCallback(
    async (from: number, bpm: number, list: ScoreNote[]) => {
      // Mobile Chrome rejects ctx.resume() under the autoplay policy; play
      // must never reject (an unhandled rejection surfaces as "Script error.").
      try {
        const Ctor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor || list.length === 0) return;
        if (!ctxRef.current) ctxRef.current = new Ctor();
        const ctx = ctxRef.current;
        if (ctx.state === "suspended") await ctx.resume().catch(() => {});
        if (ctx.state !== "running") {
          stopAll();
          setPlaying(false);
          setAudioBlocked(true);
          return;
        }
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
          // Ramps must run forward in time: clamp the release so
          // begin + 0.015 <= end holds even for the shortest notes.
          const end = Math.max(begin + 0.015, when + dur);
          gain.gain.setValueAtTime(0.0001, begin);
          gain.gain.exponentialRampToValueAtTime(0.2, begin + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, end);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(begin);
          osc.stop(end + 0.03);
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
      } catch {
        stopAll();
        setPlaying(false);
        setAudioBlocked(true);
      }
    },
    [absSeconds, beatsPerBar, draft, stopAll],
  );

  const pause = useCallback(() => {
    stopAll();
    setPlaying(false);
  }, [stopAll]);

  const fail = useCallback(
    (err: unknown, token?: number) => {
      // A failure from a read the visitor has already replaced must not
      // overwrite the newer one: the newest read owns the message.
      if (token !== undefined && token !== runTokenRef.current) return;
      const code = err instanceof ReadError
        ? home && err.code === "unsupported" && err.message === "bitmap" ? "image-decode" : err.code
        // A failure the reader did not classify is still a decode failure:
        // naming it keeps a first-run failure classifiable, not "unknown".
        : "decode";
      // The reader can carry a more specific sentence for this exact failure
      // (an iPhone HEIC photo it could not open, a page that read too long);
      // when it has one, that sentence is what the visitor reads.
      const text =
        err instanceof ReadError && err.detail
          ? err.detail
          : code === "image-decode" ? "The browser could not open this image. Export a fresh PNG or JPG and choose that copy."
        : code === "decode"
          ? home ? t.errUnreadable : t.errDecode
        : code === "too-small"
          ? t.errTooSmall
          : code === "too-large"
            ? t.errTooLarge
            : code === "unsupported"
              ? t.errUnsupported
                : code === "password"
                  ? t.errPassword
                  : code === "damaged"
                    ? t.errDamaged
                    : code === "empty"
                        ? t.errEmpty
                        : code === "no-staves"
                          ? t.errNoStaves
                          : t.errGeneric;
      // When the failure arrived as a plain error rather than the reader's
      // own ReadError, its message is the specific reason the visitor reads
      // beside the page's sentence: a first failure then names its cause
      // instead of leaving only the generic text.
      const reasonText =
        !(err instanceof ReadError) && err instanceof Error && err.message.trim()
          ? err.message.trim().slice(0, 300)
          : null;
      setError(text);
      setErrorDetail(reasonText);
      // The reason code travels with the state so the measurement kit can
      // report why a run failed instead of an unnamed error. The reader's
      // own reason ("heic", "bitmap", "timeout", "no_staves") is what makes
      // task_error classifiable, so it leads when it is a usable token; a
      // plain error's message leads when it reduces to such a token, and
      // anything longer falls back to the page-level code, which is always
      // a safe token.
      const rawReason = (err instanceof ReadError && err.message
        ? err.message
        : err instanceof Error && err.message
          ? err.message
          : code)
        .replace(/-/g, "_")
        .toLowerCase();
      const reason = /^[a-z][a-z0-9_]{1,39}$/.test(rawReason)
        ? rawReason
        : code.replace(/-/g, "_").toLowerCase();
      setErrorCode(reason);
      setPhase("error");
      setPlaying(false);
      stopAll();
    },
    [home, stopAll, t],
  );

  const readSource = useCallback(
    async (source: Source, immediate = false, token?: number) => {
      // A read that the visitor has already replaced stops here rather than
      // writing an old draft over a newer one.
      const stale = () => token !== undefined && token !== runTokenRef.current;
      if (stale()) return;
      setStage({ label: "read", done: 0, total: Math.max(1, source.pages.length) });
      // Let the working state paint before the heavy read starts: the browser
      // cannot draw the progress bar while the reading blocks the main thread.
      if (!immediate) await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      if (stale()) return;
      const typed = tempoInput.current ? Number(tempoInput.current.value) : tempo;
      const bpm = Number.isFinite(typed) ? Math.min(300, Math.max(20, Math.round(typed))) : tempo;
      // The whole file is read the way the reader itself decides: pages up to
      // the tool's cap, the reader's own beat grid and voice count. The only
      // settings a visitor gives are the staff clef and the tempo.
      const raw = readDraft(source, bpm, (s) => {
        if (!stale()) setStage(s);
      }, clef);
      if (stale()) return;
      // A page full of tables and rules can look like a couple of stray notes.
      // Read that as "no notation here" rather than publishing a wrong score.
      const pagesRead = Math.max(1, source.pages.length);
      const totalPages = Math.max(pagesRead, source.totalPages ?? pagesRead);
      setPageCut(totalPages > pagesRead ? { read: pagesRead, total: totalPages } : null);
      setSkippedPages(source.skippedPages ?? []);
      // A read that finished is a result, whatever it found. Wiping a
      // completed read to zero bars here is what used to throw the visitor
      // back to the waiting state on a page with no printed music on it.
      const next = raw;
      // A page without a single read note has no notation on it: that is a
      // failed read, not an empty draft worth listening to.
      if (next.notes.length === 0) {
        setError(t.errEmpty);
        setErrorCode("empty");
        setErrorDetail(null);
        setPhase("error");
        stopAll();
        return;
      }
      setTempo(bpm);
      setDraft(next);
      setNotes(next.notes);
      setThumb(source.thumbs[0] ?? null);
      setDraftName(`${source.fileName.replace(/\.[^.]+$/, "") || "score-draft"}.mid`);
      setFileName(source.fileName);
      setSelected(null);
      setPosition(0);
      positionRef.current = 0;
      setPhase("ready");
    },
    [stopAll, t, tempo, clef],
  );

  const runFile = useCallback(
    async (picked: File) => {
      // This read becomes the current one. Any read still running is now
      // stale: it may finish, but it must not write to the page.
      const token = ++runTokenRef.current;
      // A new pick is a new attempt: the previous run's stage, file name,
      // error and busy note must not survive into it. Resetting them before
      // the refusal checks keeps a refused file's message from borrowing the
      // last attempt's wording — a file refused before opening was never
      // rendered, so its failure must never read as a rendering failure.
      setAttempt(null);
      setError(null);
      setErrorCode(null);
      setErrorDetail(null);
      setBusy(false);
      setStage({ label: "open", done: 0, total: 1 });
      setFileName(picked.name);
      setOpenName(picked.name);
      setFileBytes(picked.size);
      // The same two checks the reader makes, made here before anything
      // starts: a file this reader cannot open, or one too heavy to hold in
      // the browser, is refused straight away. No conversion runs, no task
      // starts, and the visitor is told why in a sentence they can act on.
      if (!isSupportedFile(picked)) {
        fail(new ReadError("unsupported", "type"), token);
        return;
      }
      if (isTooLarge(picked)) {
        fail(new ReadError("too-large", "size"), token);
        return;
      }
      stopAll();
      setPlaying(false);
      setPhase("working");
      // A finished draft stays on the page while a new file is read. If this
      // read fails, the visitor can still download what they already had.
      setPosition(0);
      setAttempt(picked);
      try {
        const source = await decodeSource(
          picked,
          (s) => {
            if (token === runTokenRef.current) setStage(s);
          },
          MAX_FREE_PAGES,
        );
        if (token !== runTokenRef.current) return;
        setLoadedSource(source);
        // The token travels with the read: a file picked while this one is
        // still running must not be overwritten by the older read's draft.
        await readSource(source, false, token);
      } catch (err) {
        fail(err, token);
      }
    },
    [fail, readSource, stopAll],
  );

  const runDemo = useCallback(async () => {
    setAttempt("demo");
    stopAll();
    setPlaying(false);
    setPhase("working");
    setError(null);
    setErrorCode(null);
    setErrorDetail(null);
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

  // Compute the initial example before yielding so a picked file always wins.
  const initialized = useRef(false);
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    if (fileInput.current?.files?.length || phase !== "idle") return;
    try {
      const source = demoSource();
      setLoadedSource(source);
      // The page opens on the demo score, so this first run is the example's
      // run: mark it as the sample's attempt, so the result it leaves on the
      // page carries data-demo-result and the example's output is verifiable
      // without pressing anything.
      setAttempt("demo");
      // The first read is a real run like any other: it passes through the
      // working state, so the measurement kit sees a start and a finish.
      // Going straight from idle to a result reports nothing.
      setPhase("working");
      void readSource(source, true).catch(fail);
    } catch (err) {
      fail(err);
    }
  }, [fail, phase, readSource]);

  // Clearing removes the score and its draft; the panel returns to its empty state.
  const clearScore = useCallback(() => {
    stopAll();
    setFile(null);
    setFileName(null);
    setDraft(null);
    setNotes([]);
    setThumb(null);
    setPageCut(null);
    setSkippedPages([]);
    setError(null);
    setErrorCode(null);
    setErrorDetail(null);
    setPhase("idle");
    setLoadedSource(null);
    setPosition(0);
    setSelected(null);
    setBusy(false);
    setOpenName(null);
    setFileBytes(0);
    if (fileInput.current) fileInput.current.value = "";
  }, [stopAll]);


  // 分声部试听: soloing one staff changes playback only; the export keeps every note.
  const [audition, setAudition] = useState<"both" | "melody" | "bass">("both");
  const auditionList = useCallback(
    (list: ScoreNote[], which: "both" | "melody" | "bass") =>
      which === "both" || !draft || draft.parts < 2
        ? list
        : list.filter((note) => (which === "melody" ? note.part === 0 : note.part !== 0)),
    [draft],
  );
  const onAudition = useCallback(
    (next: "both" | "melody" | "bass") => {
      setAudition(next);
      if (playing) void play(positionRef.current, tempo, auditionList(notes, next));
    },
    [auditionList, notes, play, playing, tempo],
  );

  // A clef change changes how every note on the page is read, so the score is
  // read again straight away: the visitor sees the new reading without
  // pressing Start again.
  const onClef = useCallback(
    (next: "treble" | "bass") => {
      setClef(next);
      if (!loadedSource || (home && (phase === "working" || phase === "error"))) return;
      void readSource(loadedSource).catch(fail);
    },
    [home, phase, loadedSource, readSource, fail],
  );

  // No staff lines came off this file: reading the same file again fails the
  // same way, so the way forward is a different file, not a retry.
  const noStaffLines = phase === "error" && isNoStaffLinesCode(errorCode);

  const onStart = useCallback(() => {
    // One read at a time: a second press while the reader works changes
    // nothing, so the visitor is told why instead of watching a dead click.
    if (phase === "working") {
      setBusy(true);
      return;
    }
    if (home && phase === "error") {
      // A file the reader found no staves on fails identically when run
      // again: the main control asks for another file instead.
      if (noStaffLines) {
        fileInput.current?.click();
        return;
      }
      if (attempt === "demo") void runDemo();
      else if (attempt) void runFile(attempt);
      else fileInput.current?.click();
      return;
    }
    if (file) {
      void runFile(file);
      return;
    }
    // A demo score is already loaded: a second press keeps the read it has
    // instead of clearing a result the visitor is looking at.
    if (loadedSource) {
      if (draft) return;
      void readSource(loadedSource).catch(fail);
      return;
    }
    fileInput.current?.click();
  }, [home, attempt, noStaffLines, runDemo, draft, file, loadedSource, phase, readSource, runFile, fail]);
  const onExport = useCallback(() => {
    if (!draft) return;
    const blob = midiBlob({ ...draft, tempo }, notes);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = home ? draftName : "score-draft.mid";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }, [draft, notes, tempo, home, draftName]);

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
      ? formatMessage(t.summary, { bars: draft.bars, notes: notes.length, tempo, parts: Math.max(1, draft.parts) })
      : pageCut
        ? formatMessage(t.summaryNoBarsCut, { tempo, read: pageCut.read, total: pageCut.total })
        : formatMessage(t.summaryNoBars, { tempo, pages })
    : "";
  const working = phase === "working";
  /** The size of the file being read, in MB, for the progress line. */
  const fileSizeMb = fileBytes / (1024 * 1024);

  /** "Choose another file": drop the current file and open the picker again. */
  const chooseAnother = useCallback(() => {
    if (home) {
      if (fileInput.current) fileInput.current.value = "";
      fileInput.current?.click();
      return;
    }
    setFile(null);
    setFileName(null);
    setFileBytes(0);
    setOpenName(null);
    setError(null);
    setErrorCode(null);
    setErrorDetail(null);
    setPhase("idle");
    setBusy(false);
    if (fileInput.current) {
      fileInput.current.value = "";
      fileInput.current.click();
    }
  }, [home]);

  // The elapsed counter runs once a second while the reader works, so the
  // visitor can see the read is moving rather than stuck.
  useEffect(() => {
    if (!working) {
      setElapsed(0);
      return;
    }
    const started = Date.now();
    const timer = window.setInterval(() => {
      setElapsed(Math.max(1, Math.round((Date.now() - started) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [working]);
  // The "one read at a time" note belongs to the running read alone: when
  // the run ends (a draft, a failure or a clear), the note goes with it, so
  // it cannot linger under a finished result or an error.
  useEffect(() => {
    if (phase !== "working") setBusy(false);
  }, [phase]);
  // While the file is being read the bar follows the bytes that have
  // arrived, so a big download shows movement instead of an idle bar.
  useEffect(() => {
    if (!home || phase !== "error") return;
    alertRef.current?.focus({ preventScroll: true });
    alertRef.current?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [home, phase, error]);
  const isOpen = stage.label === "open";
  const progressPct = working ? Math.round((Math.min(stage.done, stage.total) / Math.max(1, stage.total)) * 100) : 0;

  return (
    <section
      id="converter"
      className="ss-tool"
      data-tool
      data-capability="score-to-midi"
      data-operation="tool-spec"
      data-state={phase === "ready" ? "success" : phase}
      data-error={phase === "error" ? errorCode || "unknown" : undefined}
      data-task-reason={phase === "error" ? errorCode || "unknown" : undefined}
      aria-busy={working ? "true" : "false"}
      aria-labelledby="ss-tool-title"
    >
      <div className="ss-tool-grid">
        <div className="ss-inputs">
          <div className="ss-tool-head">
            <h2 id="ss-tool-title" className="ss-tool-title">
              {t.toolName}
            </h2>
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
              // One read at a time: a drop while the reader works would only
              // throw the running read away, so the visitor is told why.
              if (phase === "working") {
                setBusy(true);
                return;
              }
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
              data-tool-input="score"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                // The input is cleared the moment the pick is read: a file
                // input keeps its value otherwise, and choosing the same
                // file again — the first move after a failed conversion —
                // then fires no change event at all. That silent swallow is
                // the dead click the recordings caught after an error.
                e.target.value = "";
                if (!picked) return;
                // One read at a time: picking a file while the reader works
                // changes nothing, so the visitor is told why instead of
                // watching a dead click.
                if (phase === "working") {
                  setBusy(true);
                  return;
                }
                setFile(picked);
                void runFile(picked);
              }}
            />
          </label>

          {busy ? (
            <p className="ss-busy-note" role="status">
              {t.busyNote}
            </p>
          ) : null}

          {fileName ? (
            <div className="ss-filecard">
              <span className="ss-filecard-name">{fileName}</span>
              <button
                type="button"
                className="ss-filecard-clear"
                data-tool-input="clear"
                onClick={clearScore}
              >
                {t.fileClear}
              </button>
            </div>
          ) : null}

          <div className="ss-fields">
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
                  data-tool-input="tempo"
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setTempo(Number.isFinite(next) ? Math.min(300, Math.max(20, Math.round(next))) : 120);
                    if (playing) pause();
                  }}
                />
                <span className="ss-field-unit">{t.bpm}</span>
              </div>
            </div>

          </div>

          {/* Rarely tuned settings live in one collapsed group so the first
              screen stays the input, the start button and the result (P5:
              few controls, no redundancy). */}
          <details className="ss-options">
            <summary className="ss-options-summary">
              <span className="ss-options-label">{t.moreOptions}</span>
            </summary>
            <div className="ss-settings ss-options-body">
              <div className="ss-field">
                <label htmlFor="ss-clef">{t.clef}</label>
                <select
                  id="ss-clef"
                  className="ss-field-control ss-select"
                  value={clef}
                  data-tool-input="staff"
                  onChange={(e) => onClef(e.target.value as "treble" | "bass")}
                >
                  <option value="treble">{t.clefTreble}</option>
                  <option value="bass">{t.clefBass}</option>
                </select>
              </div>
              <div className="ss-field">
                <label htmlFor="ss-audition">{t.audition}</label>
                <select
                  id="ss-audition"
                  className="ss-field-control ss-select"
                  value={audition}
                  data-tool-input="audition"
                  onChange={(e) => onAudition(e.target.value as "both" | "melody" | "bass")}
                >
                  <option value="both">{t.auditionBoth}</option>
                  <option value="melody">{t.auditionMelody}</option>
                  <option value="bass">{t.auditionBass}</option>
                </select>
              </div>
            </div>
          </details>

          <button
            type="button"
            className={`ss-primary ss-start${working ? " is-disabled" : ""}`}
            data-tool-primary
            data-jtbd-action
            aria-disabled={working || (!(home && phase === "error") && !(file || loadedSource)) ? "true" : "false"}
            onClick={onStart}
          >
            {working
              ? formatMessage(t.startWorking, { page: Math.min(stage.done + 1, stage.total) })
              : home && phase === "error"
                ? noStaffLines || !attempt ? t.chooseAnother : attempt === "demo" ? "Retry demo" : "Retry this file"
              : draft
                ? t.startDone
                : file || loadedSource
                  ? t.startReady
                  : t.startIdle}
          </button>
          {/* The sample lives in its own marked block, separate from the
              customer's own upload action above, and the result it produces
              carries data-demo-result so the example's output is verifiable. */}
          <div className="ss-example" data-product-demo="public-sample">
            <p className="ss-example-label">Example</p>
            <button type="button" className="ss-demo" data-shipsite-example data-demo-sample onClick={() => void runDemo()}>
              {t.loadDemo}
            </button>
            <p className="ss-demo-credit" data-shipsite-example-credit>
              {t.demoCredit}
            </p>
          </div>
        </div>

        <div className="ss-result" ref={resultRef}>
          {working ? (
            <div className="ss-progress">
              <p className="ss-progress-label">
                {stage.label === "open"
                  ? progressPct > 0 && progressPct < 100
                    ? `${t.stageOpen} ${progressPct}%`
                    : t.stageOpen
                  : stage.label === "render"
                    ? formatMessage(t.stageRender, { page: Math.min(stage.done + 1, stage.total), total: stage.total })
                    : stage.label === "build"
                      ? t.stageBuild
                      : formatMessage(t.stageRead, { page: Math.min(stage.done + 1, stage.total), total: stage.total })}
              </p>
              {fileName ? (
                <p className="ss-progress-file">
                  {fileName}
                  <span className="ss-progress-size"> · {fileSizeMb.toFixed(1)} MB</span>
                </p>
              ) : null}
              <div
                className={`ss-bar${stage.label === "open" ? " is-indeterminate" : ""}`}
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={isOpen && progressPct <= 0 ? undefined : progressPct}
                aria-label={t.toolName}
              >
                <span className="ss-bar-fill" style={{ width: `${Math.max(4, progressPct)}%` }} />
              </div>
              <ol className="ss-steps-list">
                {(["open", "render", "read", "build"] as const).map((step) => {
                  const order = ["open", "render", "read", "build"];
                  const current = order.indexOf(stage.label);
                  const here = order.indexOf(step);
                  const state = here < current ? "done" : here === current ? "current" : "todo";
                  return (
                    <li key={step} className={`ss-step is-${state}`} data-step={step} data-step-state={state}>
                      <span className="ss-step-mark" aria-hidden="true">
                        {state === "done" ? "✓" : state === "current" ? "●" : "○"}
                      </span>
                      <span className="ss-step-text">
                        {step === "open"
                          ? t.stepOpen
                          : step === "render"
                            ? t.stepRender
                            : step === "read"
                              ? t.stepRead
                              : t.stepBuild}
                      </span>
                    </li>
                  );
                })}
              </ol>
              <p className="ss-progress-hint">{t.workingHint}</p>
              <p className="ss-elapsed" role="status">
                {formatMessage(t.workingElapsed, { seconds: elapsed })}
              </p>
            </div>
          ) : null}

          {phase === "error" && error ? (
            <div ref={alertRef} tabIndex={home ? -1 : undefined} className="ss-error" role="alert" data-tool-output data-state="error">
              {home && <strong>{!attempt ? "File not accepted" :
                errorCode === "empty" ? "Conversion failed while reading notes" :
                stage.label === "build" ? "Conversion failed while building the MIDI draft" :
                stage.label === "read" ? "Conversion failed while reading notes" :
                stage.label === "render" ? "Conversion failed while rendering the page" :
                "Conversion failed while opening the file"}</strong>}
              <p>{error}</p>
              {errorDetail ? (
                <p className="ss-error-reason">
                  Reason: {errorDetail}
                </p>
              ) : null}
              {error === t.errGeneric ? <p className="ss-error-hint">{t.retryHint}</p> : null}
              {noStaffLines ? <p className="ss-error-hint">{t.noStavesGuide}</p> : null}
              <div className="ss-error-actions">
                {home ? (
                  // No staves on this file: running it again fails the same
                  // way, so the retry is left out and choosing another file
                  // becomes the primary action.
                  attempt && !noStaffLines && (
                    <button type="button" className="ss-primary ss-start" onClick={onStart}>
                      {attempt === "demo" ? "Retry demo" : "Retry this file"}
                    </button>
                  )
                ) : !noStaffLines && !["too-large", "unsupported", "password", "damaged"].includes(errorCode ?? "") && (
                  <button type="button" className="ss-demo" onClick={() => (file ? void runFile(file) : void runDemo())}>
                    {t.retry}
                  </button>
                )}
                <button
                  type="button"
                  className={home && noStaffLines ? "ss-primary ss-start" : "ss-demo"}
                  onClick={chooseAnother}
                >
                  {t.chooseAnother}
                </button>
              </div>
            </div>
          ) : null}

          {phase === "error" && draft ? (
            <div className="ss-kept" data-kept-result>
              <p className="ss-kept-note">{t.keptResult}</p>
              {home && (
                <button type="button" className="ss-export" data-export data-shipsite-export="midi" onClick={onExport}>
                  Download previous draft (.mid)
                </button>
              )}
              <div className="ss-output" data-state="success">
                <div className="ss-output-head">
                  <p className="ss-summary">{summary}</p>
                </div>
                {thumb ? (
                  <img className="ss-thumb" src={thumb} alt={t.sourceAlt} width={720} height={960} />
                ) : null}
                {notes.length > 0 ? (
                  <ul className="ss-notes">
                    {notes.map((n) => (
                      <li key={`${n.bar}-${n.start}-${n.midi}`}>
                        {pitchName(n.midi)} · {n.bar + 1}.{n.start + 1}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          ) : null}

          {phase === "ready" && draft ? (
            <div className="ss-output" data-tool-output data-state="success" {...(attempt === "demo" ? { "data-demo-result": "" } : {})}>
              <div className="ss-output-head">
                <p className="ss-summary">
                  {summary}
                </p>
                {notes.length > 0 && flagged.size > 0 ? (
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

              {skippedPages.length ? (
                <div className="ss-limit" data-limit>
                  <p className="ss-limit-line">{t.skippedPagesLine}</p>
                  {skippedPages.map((skip) => (
                    <p key={skip.page} className="ss-limit-line">
                      {formatMessage(t.skippedPageReason, { page: skip.page, reason: skip.reason })}
                    </p>
                  ))}
                </div>
              ) : null}

                  <div className="ss-transport">
                    <button
                      type="button"
                      className={`ss-playhead${playing ? " is-playing" : ""}`}
                      data-play
                      data-play-toggle
                      aria-pressed={playing}
                      aria-label={playing ? t.pause : t.play}
                      onClick={() => {
                        if (playing) {
                          pause();
                        } else {
                          void play(positionRef.current >= total - 0.1 ? 0 : positionRef.current, tempo, auditionList(notes, audition));
                        }
                      }}
                    >
                      <span aria-hidden="true">{playing ? "❚❚" : "▶"}</span>
                      <span>{playing ? t.pause : t.play}</span>
                    </button>
                    <button
                      type="button"
                      className="ss-playhead"
                      data-stop
                      aria-label={t.stop}
                      onClick={() => {
                        pause();
                        positionRef.current = 0;
                        setPosition(0);
                      }}
                    >
                      <span aria-hidden="true">■</span>
                      <span>{t.stop}</span>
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
                          if (playing) void play(next, tempo, auditionList(notes, audition));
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

                  <p className="ss-trust-line">
                    {t.trustLine}
                    <Link href="/refund/">{t.trustLink}</Link>.
                  </p>

                  {feedback ? (
                    <div className="ss-feedback" role="status">
                      <p className="ss-feedback-text">{t.feedbackInvite}</p>
                      <div className="ss-feedback-actions">
                        <Link className="ss-feedback-link" href="/contact/">
                          {t.feedbackInviteCta}
                        </Link>
                        <button type="button" className="ss-demo" onClick={() => setFeedback(false)}>
                          {t.feedbackDismiss}
                        </button>
                      </div>
                    </div>
                  ) : null}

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

  const barLabelLeft = (bar: number) => 1 + ((bar * beatsPerBar) / totalBeats) * 98;

  return (
    <figure className="ss-roll">
      <div className="ss-roll-bars" aria-hidden="true">
        {Array.from({ length: Math.ceil(bars / labelEvery) }).map((_, i) => (
          <span key={`l${i}`} style={{ insetInlineStart: `${barLabelLeft(i * labelEvery)}%` }}>
            {i * labelEvery + 1}
          </span>
        ))}
      </div>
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
              onClick={() => onSelect(i)}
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
      <figcaption className="ss-roll-caption">{caption}</figcaption>
    </figure>
  );
}


