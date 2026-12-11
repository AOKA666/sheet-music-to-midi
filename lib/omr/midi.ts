// A standard MIDI file (SMF format 1) written from the draft: one tempo
// track and one track per part, 480 ticks to the quarter note.

import type { Draft, ScoreNote } from "./engine";

const PPQ = 480;

type Event = { tick: number; data: number[] };

function variableLength(value: number): number[] {
  let v = Math.max(0, Math.round(value));
  const bytes = [v & 0x7f];
  v >>= 7;
  while (v > 0) {
    bytes.unshift((v & 0x7f) | 0x80);
    v >>= 7;
  }
  return bytes;
}

function track(events: Event[]): number[] {
  const sorted = events
    .map((event, index) => ({ event, index }))
    .sort((a, b) => a.event.tick - b.event.tick || a.index - b.index)
    .map((entry) => entry.event);
  const out: number[] = [];
  let last = 0;
  for (const event of sorted) {
    out.push(...variableLength(event.tick - last), ...event.data);
    last = event.tick;
  }
  out.push(0x00, 0xff, 0x2f, 0x00);
  return [
    0x4d,
    0x54,
    0x72,
    0x6b,
    (out.length >> 24) & 0xff,
    (out.length >> 16) & 0xff,
    (out.length >> 8) & 0xff,
    out.length & 0xff,
    ...out,
  ];
}

export function encodeMidi(draft: Draft, notes: ScoreNote[] = draft.notes): Uint8Array {
  const beatsPerBar = draft.beatsPerBar;
  const tickOf = (note: ScoreNote): number => Math.round((note.bar * beatsPerBar + note.start) * PPQ);

  const microsPerQuarter = Math.round(60000000 / Math.max(20, Math.min(300, draft.tempo)));
  const tempoTrack = track([
    {
      tick: 0,
      data: [
        0xff,
        0x51,
        0x03,
        (microsPerQuarter >> 16) & 0xff,
        (microsPerQuarter >> 8) & 0xff,
        microsPerQuarter & 0xff,
      ],
    },
  ]);

  const parts = Math.max(1, draft.parts);
  const tracks: number[][] = [];
  for (let part = 0; part < parts; part++) {
    const channel = part % 16 === 9 ? 10 : part % 16;
    const events: Event[] = [
      { tick: 0, data: [0xc0 | channel, 0] },
    ];
    notes
      .filter((note) => note.part === part)
      .forEach((note) => {
        const on = tickOf(note);
        const off = Math.max(on + 30, tickOf(note) + Math.round(note.dur * PPQ) - 12);
        events.push({ tick: on, data: [0x90 | channel, note.midi & 0x7f, 84] });
        events.push({ tick: off, data: [0x80 | channel, note.midi & 0x7f, 0] });
      });
    tracks.push(track(events));
  }

  const header = [
    0x4d,
    0x54,
    0x68,
    0x64,
    0,
    0,
    0,
    6,
    0,
    1,
    0,
    tracks.length + 1,
    (PPQ >> 8) & 0xff,
    PPQ & 0xff,
  ];
  const bytes = [...header, ...tempoTrack, ...tracks.flat()];
  return new Uint8Array(bytes);
}

export function midiBlob(draft: Draft, notes: ScoreNote[] = draft.notes): Blob {
  const view = new Uint8Array(encodeMidi(draft, notes));
  return new Blob([view], { type: "audio/midi" });
}
