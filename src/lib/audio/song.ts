/**
 * "Night Walk", an original 8-bar chiptune loop in A minor (vi–IV–I–V).
 * Steps are 16th notes, 16 per bar. Notes are MIDI numbers.
 */

/** [step, midi note, length in steps] */
export type LeadNote = readonly [number, number, number];

export interface Bar {
  arp: boolean;
  /** root note of the bass line; it bounces an octave on the off-beats */
  bass: number;
  /** chord tones used by the arpeggio voice */
  chord: readonly number[];
  drums: {
    kick: readonly number[];
    snare: readonly number[];
    hat: readonly number[];
  };
  lead: readonly LeadNote[];
}

export interface Song {
  bars: readonly Bar[];
  bpm: number;
}

const AM = { bass: 45, chord: [57, 60, 64, 60] };
const F = { bass: 41, chord: [53, 57, 60, 57] };
const C = { bass: 48, chord: [60, 64, 67, 64] };
const G = { bass: 43, chord: [55, 59, 62, 59] };

const CALM = { hat: [2, 6, 10, 14], kick: [0, 8], snare: [4, 12] };
const DRIVE = {
  hat: [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15],
  kick: [0, 6, 8, 11],
  snare: [4, 12],
};
const FILL = { hat: [2, 6], kick: [0, 8], snare: [4, 10, 12, 13, 14, 15] };

export const SONG: Song = {
  bars: [
    // A: a quiet walk under the stars
    {
      ...AM,
      arp: false,
      drums: CALM,
      lead: [
        [0, 76, 2],
        [2, 81, 2],
        [4, 76, 2],
        [6, 72, 2],
        [8, 74, 4],
        [12, 76, 4],
      ],
    },
    {
      ...F,
      arp: false,
      drums: CALM,
      lead: [
        [0, 72, 2],
        [2, 77, 2],
        [4, 81, 2],
        [6, 79, 2],
        [8, 77, 4],
        [12, 76, 2],
        [14, 74, 2],
      ],
    },
    {
      ...C,
      arp: false,
      drums: CALM,
      lead: [
        [0, 76, 2],
        [2, 79, 2],
        [4, 84, 4],
        [8, 83, 2],
        [10, 79, 2],
        [12, 76, 4],
      ],
    },
    {
      ...G,
      arp: false,
      drums: FILL,
      lead: [
        [0, 74, 4],
        [4, 71, 2],
        [6, 74, 2],
        [8, 79, 6],
      ],
    },
    // B: the sun comes up
    {
      ...AM,
      arp: true,
      drums: DRIVE,
      lead: [
        [0, 81, 2],
        [2, 84, 2],
        [4, 83, 2],
        [6, 81, 2],
        [8, 76, 2],
        [10, 81, 2],
        [12, 84, 4],
      ],
    },
    {
      ...F,
      arp: true,
      drums: DRIVE,
      lead: [
        [0, 81, 2],
        [2, 77, 2],
        [4, 81, 2],
        [6, 84, 2],
        [8, 86, 4],
        [12, 84, 2],
        [14, 81, 2],
      ],
    },
    {
      ...C,
      arp: true,
      drums: DRIVE,
      lead: [
        [0, 79, 3],
        [3, 76, 1],
        [4, 79, 2],
        [6, 84, 2],
        [8, 88, 4],
        [12, 86, 2],
        [14, 84, 2],
      ],
    },
    {
      ...G,
      arp: true,
      drums: FILL,
      lead: [
        [0, 83, 2],
        [2, 86, 2],
        [4, 83, 2],
        [6, 79, 2],
        [8, 81, 8],
      ],
    },
  ],
  bpm: 116,
};
