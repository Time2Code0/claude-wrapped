import { SONG, type Song } from "./song";

type Listener = () => void;

export type SfxName =
  | "jump"
  | "doubleJump"
  | "spark"
  | "stomp"
  | "bump"
  | "month"
  | "win"
  | "firework"
  | "tap"
  | "reveal"
  | "copy";

const STORAGE_KEY = "wrapped:sound";
const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_S = 0.12;

function midiToHz(midi: number) {
  return 440 * 2 ** ((midi - 69) / 12);
}

/**
 * A tiny chiptune engine on top of the Web Audio API.
 * Everything (music and sound effects) is synthesized at runtime: square and
 * triangle oscillators for the voices, filtered white noise for the drums.
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private pulse25: PeriodicWave | null = null;
  private pulse12: PeriodicWave | null = null;

  private readonly listeners = new Set<Listener>();
  private on = false;
  private loaded = false;

  private song: Song = SONG;
  private musicWanted = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private nextStepTime = 0;

  /* ---------- state ---------- */

  get enabled() {
    if (!this.loaded) {
      this.loaded = true;
      try {
        this.on = window.localStorage.getItem(STORAGE_KEY) === "on";
      } catch {
        this.on = false;
      }
    }
    return this.on;
  }

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = () => this.enabled;

  setEnabled(on: boolean) {
    this.loaded = true;
    this.on = on;
    try {
      window.localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
    } catch {
      // storage can be unavailable (private mode); sound still works for this visit
    }
    if (on) {
      this.ensure();
      this.ctx?.resume();
      if (this.musicWanted) {
        this.startScheduler();
      }
      this.sfx("tap");
    } else {
      this.stopScheduler();
      this.ctx?.suspend();
    }
    for (const listener of this.listeners) {
      listener();
    }
  }

  toggle() {
    this.setEnabled(!this.enabled);
  }

  /* ---------- graph ---------- */

  private ensure() {
    if (this.ctx) {
      return this.ctx;
    }
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) {
      return null;
    }
    const ctx = new Ctor();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.ratio.value = 4;
    const master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(compressor).connect(ctx.destination);

    const musicBus = ctx.createGain();
    musicBus.gain.value = 0.55;
    musicBus.connect(master);
    const sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.8;
    sfxBus.connect(master);

    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.ctx = ctx;
    this.musicBus = musicBus;
    this.sfxBus = sfxBus;
    this.noise = noise;
    this.pulse25 = this.pulseWave(ctx, 0.25);
    this.pulse12 = this.pulseWave(ctx, 0.125);
    return ctx;
  }

  /** Band-limited pulse wave with the given duty cycle, the classic 8-bit lead sound. */
  private pulseWave(ctx: AudioContext, duty: number) {
    const harmonics = 48;
    const real = new Float32Array(harmonics);
    const imag = new Float32Array(harmonics);
    for (let n = 1; n < harmonics; n++) {
      real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
    }
    return ctx.createPeriodicWave(real, imag);
  }

  /* ---------- voices ---------- */

  private tone(
    bus: GainNode,
    {
      at,
      dur,
      freq,
      to,
      vol,
      wave,
      attack = 0.005,
      release,
    }: {
      at: number;
      dur: number;
      freq: number;
      to?: number;
      vol: number;
      wave: "square" | "triangle" | "sine" | "sawtooth" | "pulse25" | "pulse12";
      attack?: number;
      release?: number;
    }
  ) {
    const { ctx } = this;
    if (!ctx) {
      return;
    }
    const osc = ctx.createOscillator();
    if (wave === "pulse25" && this.pulse25) {
      osc.setPeriodicWave(this.pulse25);
    } else if (wave === "pulse12" && this.pulse12) {
      osc.setPeriodicWave(this.pulse12);
    } else {
      osc.type = wave as OscillatorType;
    }
    osc.frequency.setValueAtTime(freq, at);
    if (to) {
      osc.frequency.exponentialRampToValueAtTime(to, at + dur);
    }
    const gain = ctx.createGain();
    const end = at + dur;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(vol, at + attack);
    if (release) {
      gain.gain.setValueAtTime(vol, Math.max(at + attack, end - release));
    }
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(gain).connect(bus);
    osc.start(at);
    osc.stop(end + 0.02);
  }

  private hiss(
    bus: GainNode,
    {
      at,
      dur,
      vol,
      filter,
      freq,
      q = 1,
    }: {
      at: number;
      dur: number;
      vol: number;
      filter: BiquadFilterType;
      freq: number;
      q?: number;
    }
  ) {
    const { ctx } = this;
    if (!(ctx && this.noise)) {
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const biquad = ctx.createBiquadFilter();
    biquad.type = filter;
    biquad.frequency.value = freq;
    biquad.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(biquad).connect(gain).connect(bus);
    src.start(at, Math.random() * 0.5);
    src.stop(at + dur + 0.02);
  }

  /* ---------- sound effects ---------- */

  sfx(name: SfxName) {
    if (!this.enabled) {
      return;
    }
    const ctx = this.ensure();
    const bus = this.sfxBus;
    if (!(ctx && bus)) {
      return;
    }
    if (ctx.state === "suspended") {
      ctx.resume();
    }
    const t = ctx.currentTime + 0.005;
    switch (name) {
      case "jump":
        this.tone(bus, {
          at: t,
          dur: 0.14,
          freq: 300,
          to: 640,
          vol: 0.12,
          wave: "pulse25",
        });
        break;
      case "doubleJump":
        this.tone(bus, {
          at: t,
          dur: 0.16,
          freq: 440,
          to: 980,
          vol: 0.11,
          wave: "pulse25",
        });
        break;
      case "spark":
        this.tone(bus, {
          at: t,
          dur: 0.07,
          freq: midiToHz(88),
          vol: 0.09,
          wave: "square",
        });
        this.tone(bus, {
          at: t + 0.06,
          dur: 0.16,
          freq: midiToHz(95),
          vol: 0.08,
          wave: "square",
        });
        break;
      case "stomp":
        this.tone(bus, {
          at: t,
          dur: 0.12,
          freq: 520,
          to: 160,
          vol: 0.12,
          wave: "pulse25",
        });
        this.hiss(bus, {
          at: t,
          dur: 0.08,
          filter: "bandpass",
          freq: 1800,
          vol: 0.12,
        });
        break;
      case "bump":
        this.tone(bus, {
          at: t,
          dur: 0.3,
          freq: 180,
          to: 55,
          vol: 0.16,
          wave: "sawtooth",
        });
        this.hiss(bus, {
          at: t,
          dur: 0.18,
          filter: "lowpass",
          freq: 900,
          vol: 0.14,
        });
        break;
      case "month":
        this.tone(bus, {
          at: t,
          dur: 0.09,
          freq: midiToHz(79),
          vol: 0.06,
          wave: "pulse12",
        });
        this.tone(bus, {
          at: t + 0.09,
          dur: 0.18,
          freq: midiToHz(84),
          vol: 0.06,
          wave: "pulse12",
        });
        break;
      case "win": {
        const notes = [72, 76, 79, 84, 79, 84, 88];
        notes.forEach((note, i) => {
          this.tone(bus, {
            at: t + i * 0.09,
            dur: i === notes.length - 1 ? 0.7 : 0.12,
            freq: midiToHz(note),
            vol: 0.09,
            wave: "pulse25",
          });
        });
        this.tone(bus, {
          at: t + 0.54,
          dur: 0.8,
          freq: midiToHz(48),
          vol: 0.14,
          wave: "triangle",
        });
        break;
      }
      case "firework":
        this.tone(bus, {
          at: t,
          dur: 0.16,
          freq: 1400,
          to: 380,
          vol: 0.05,
          wave: "triangle",
        });
        this.hiss(bus, {
          at: t + 0.14,
          dur: 0.32,
          filter: "lowpass",
          freq: 2400,
          vol: 0.12,
        });
        break;
      case "tap":
        this.tone(bus, {
          at: t,
          dur: 0.05,
          freq: midiToHz(84),
          vol: 0.05,
          wave: "pulse12",
        });
        break;
      case "reveal":
        this.tone(bus, {
          at: t,
          dur: 0.18,
          freq: midiToHz(60),
          to: midiToHz(72),
          vol: 0.07,
          wave: "pulse25",
        });
        this.hiss(bus, {
          at: t,
          dur: 0.22,
          filter: "highpass",
          freq: 3000,
          vol: 0.05,
        });
        break;
      case "copy":
        this.tone(bus, {
          at: t,
          dur: 0.06,
          freq: midiToHz(81),
          vol: 0.07,
          wave: "square",
        });
        this.tone(bus, {
          at: t + 0.07,
          dur: 0.12,
          freq: midiToHz(88),
          vol: 0.07,
          wave: "square",
        });
        break;
      default:
        break;
    }
  }

  /* ---------- music ---------- */

  startMusic(song: Song = SONG) {
    if (this.song !== song) {
      this.song = song;
      this.step = 0;
    }
    this.musicWanted = true;
    if (this.enabled) {
      this.startScheduler();
    }
  }

  stopMusic() {
    this.musicWanted = false;
    this.stopScheduler();
  }

  private startScheduler() {
    const ctx = this.ensure();
    if (!ctx || this.timer) {
      return;
    }
    if (ctx.state === "suspended") {
      ctx.resume();
    }
    if (this.musicBus) {
      this.musicBus.gain.cancelScheduledValues(ctx.currentTime);
      this.musicBus.gain.setValueAtTime(0, ctx.currentTime);
      this.musicBus.gain.linearRampToValueAtTime(0.55, ctx.currentTime + 0.6);
    }
    this.nextStepTime = ctx.currentTime + 0.08;
    this.timer = setInterval(this.schedule, LOOKAHEAD_MS);
  }

  private stopScheduler() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private readonly schedule = () => {
    const { ctx } = this;
    if (!ctx) {
      return;
    }
    const stepDur = 60 / this.song.bpm / 4;
    // if the tab was in the background, skip ahead instead of firing a backlog
    if (this.nextStepTime < ctx.currentTime - 0.2) {
      this.nextStepTime = ctx.currentTime + 0.05;
    }
    while (this.nextStepTime < ctx.currentTime + SCHEDULE_AHEAD_S) {
      this.playStep(this.step, this.nextStepTime, stepDur);
      this.step = (this.step + 1) % (this.song.bars.length * 16);
      this.nextStepTime += stepDur;
    }
  };

  private playStep(step: number, at: number, stepDur: number) {
    const bus = this.musicBus;
    if (!bus) {
      return;
    }
    const bar = this.song.bars[Math.floor(step / 16)];
    const s = step % 16;

    for (const [start, midi, len] of bar.lead) {
      if (start === s) {
        this.tone(bus, {
          at,
          dur: len * stepDur * 0.92,
          freq: midiToHz(midi),
          release: 0.04,
          vol: 0.07,
          wave: "pulse25",
        });
      }
    }

    if (s % 2 === 0) {
      const bassNote = bar.bass + (s % 4 === 2 ? 12 : 0);
      this.tone(bus, {
        at,
        dur: stepDur * 1.7,
        freq: midiToHz(bassNote),
        release: 0.03,
        vol: 0.16,
        wave: "triangle",
      });
    }

    if (bar.arp) {
      const note = bar.chord[s % bar.chord.length];
      this.tone(bus, {
        at,
        dur: stepDur * 0.8,
        freq: midiToHz(note + 12),
        vol: 0.022,
        wave: "pulse12",
      });
    }

    const { drums } = bar;
    if (drums.kick.includes(s)) {
      this.tone(bus, {
        at,
        dur: 0.16,
        freq: 150,
        to: 42,
        vol: 0.32,
        wave: "sine",
      });
    }
    if (drums.snare.includes(s)) {
      this.hiss(bus, {
        at,
        dur: 0.13,
        filter: "bandpass",
        freq: 2200,
        q: 0.8,
        vol: 0.16,
      });
      this.tone(bus, {
        at,
        dur: 0.06,
        freq: 220,
        to: 120,
        vol: 0.06,
        wave: "triangle",
      });
    }
    if (drums.hat.includes(s)) {
      this.hiss(bus, {
        at,
        dur: 0.035,
        filter: "highpass",
        freq: 7000,
        vol: 0.06,
      });
    }
  }
}

export const audio = new AudioEngine();
