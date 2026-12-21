// Sound effects and music made on the fly with the Web Audio API, so there
// are no sound files to download. The tunes are short original loops.

type Wave = OscillatorType;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfxGain: GainNode | null = null;
let musicGain: GainNode | null = null;
let sfxOn = true;
let musicOn = true;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.7;
    master.connect(ctx.destination);
    sfxGain = ctx.createGain();
    sfxGain.gain.value = sfxOn ? 0.5 : 0;
    sfxGain.connect(master);
    musicGain = ctx.createGain();
    musicGain.gain.value = musicOn ? 0.16 : 0;
    musicGain.connect(master);
  }
  return ctx;
}

/** Browsers only allow sound after a tap or key press; call this from one. */
export function unlockAudio(): void {
  const c = audio();
  if (c && c.state === 'suspended') void c.resume();
}

export function setSound(on: boolean): void {
  sfxOn = on;
  if (sfxGain) sfxGain.gain.value = on ? 0.5 : 0;
}

export function setMusic(on: boolean): void {
  musicOn = on;
  if (musicGain) musicGain.gain.value = on ? 0.16 : 0;
}

function tone(freq: number, dur: number, wave: Wave = 'square', vol = 0.3, slideTo?: number, delay = 0): void {
  const c = audio();
  if (!c || !sfxGain || !sfxOn) return;
  const t0 = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = wave;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g).connect(sfxGain);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function noise(dur: number, vol = 0.3, filterFreq = 1200, delay = 0): void {
  const c = audio();
  if (!c || !sfxGain || !sfxOn) return;
  const t0 = c.currentTime + delay;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = filterFreq;
  const g = c.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(sfxGain);
  src.start(t0);
}

const SFX: Record<string, () => void> = {
  swing: () => noise(0.12, 0.25, 3000),
  hit: () => {
    tone(220, 0.08, 'square', 0.25, 110);
    noise(0.08, 0.2, 2000);
  },
  clang: () => {
    tone(1400, 0.15, 'triangle', 0.2, 1200);
    tone(2100, 0.12, 'sine', 0.12);
  },
  hurt: () => tone(300, 0.25, 'sawtooth', 0.25, 90),
  defeat: () => {
    tone(500, 0.12, 'square', 0.2, 200);
    noise(0.25, 0.2, 800, 0.05);
  },
  pickup: () => {
    tone(880, 0.08, 'triangle', 0.25);
    tone(1320, 0.12, 'triangle', 0.25, undefined, 0.07);
  },
  chest: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'triangle', 0.25, undefined, i * 0.11)),
  door: () => noise(0.5, 0.35, 400),
  locked: () => tone(160, 0.2, 'square', 0.2),
  solve: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, 'triangle', 0.22, undefined, i * 0.09)),
  crystal: () => {
    tone(1568, 0.3, 'sine', 0.2);
    tone(2093, 0.3, 'sine', 0.15, undefined, 0.05);
  },
  gust: () => noise(0.45, 0.35, 900),
  sling: () => tone(600, 0.15, 'triangle', 0.2, 300),
  light: () => noise(0.4, 0.3, 2500),
  wheel: () => {
    noise(0.6, 0.25, 600);
    tone(200, 0.4, 'triangle', 0.15, 260);
  },
  push: () => noise(0.3, 0.3, 300),
  roll: () => noise(0.18, 0.15, 1200),
  focus: () => tone(990, 0.08, 'sine', 0.2),
  unfocus: () => tone(660, 0.08, 'sine', 0.15),
  'boss-start': () => [196, 185, 175, 165].forEach((f, i) => tone(f, 0.4, 'sawtooth', 0.15, undefined, i * 0.2)),
  'boss-defeat': () => [262, 330, 392, 523, 659, 784].forEach((f, i) => tone(f, 0.35, 'triangle', 0.25, undefined, i * 0.12)),
  'boss-hurt': () => tone(180, 0.2, 'sawtooth', 0.3, 90),
  beacon: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.6, 'sine', 0.2, undefined, i * 0.15)),
  down: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.2, undefined, i * 0.2)),
  fire: () => noise(0.2, 0.2, 1800),
  seed: () => tone(500, 0.1, 'square', 0.15, 700),
  slam: () => {
    noise(0.35, 0.4, 250);
    tone(80, 0.3, 'sine', 0.3, 40);
  },
  rustle: () => noise(0.3, 0.2, 1500),
  open: () => tone(300, 0.3, 'triangle', 0.25, 600),
  close: () => tone(500, 0.3, 'triangle', 0.2, 250),
  growl: () => tone(90, 0.5, 'sawtooth', 0.25, 70),
  charge: () => noise(0.5, 0.3, 500),
  thud: () => {
    tone(70, 0.3, 'sine', 0.4, 40);
    noise(0.2, 0.3, 300);
  },
  topple: () => tone(400, 0.4, 'square', 0.2, 100),
  orb: () => tone(330, 0.3, 'sine', 0.2, 220),
  blink: () => tone(1200, 0.15, 'sine', 0.15, 400),
  snuff: () => noise(0.3, 0.2, 600),
  text: () => tone(880, 0.03, 'square', 0.06),
};

export function playSfx(name: string): void {
  SFX[name]?.();
}

// ---------- Music ----------

/** Each tune: a bass line and a melody, one note per beat (0 means rest). */
const TUNES: Record<string, { tempo: number; bass: number[]; lead: number[]; wave: Wave }> = {
  valley: {
    tempo: 0.32,
    wave: 'triangle',
    bass: [130.8, 0, 196, 0, 174.6, 0, 196, 0, 146.8, 0, 220, 0, 196, 0, 164.8, 0],
    lead: [523.3, 587.3, 659.3, 0, 784, 659.3, 587.3, 0, 523.3, 440, 493.9, 523.3, 587.3, 0, 0, 0],
  },
  grove: {
    tempo: 0.4,
    wave: 'sine',
    bass: [110, 0, 0, 0, 130.8, 0, 0, 0, 98, 0, 0, 0, 123.5, 0, 0, 0],
    lead: [440, 0, 523.3, 0, 493.9, 0, 392, 0, 440, 0, 329.6, 0, 392, 0, 0, 0],
  },
  ember: {
    tempo: 0.3,
    wave: 'square',
    bass: [110, 110, 0, 110, 116.5, 0, 110, 0, 98, 98, 0, 98, 103.8, 0, 98, 0],
    lead: [0, 440, 0, 466.2, 0, 440, 0, 392, 0, 349.2, 0, 392, 0, 415.3, 0, 0],
  },
  spire: {
    tempo: 0.45,
    wave: 'sine',
    bass: [73.4, 0, 0, 0, 77.8, 0, 0, 0, 69.3, 0, 0, 0, 65.4, 0, 0, 0],
    lead: [293.7, 0, 311.1, 0, 0, 277.2, 0, 0, 261.6, 0, 0, 233.1, 0, 0, 0, 0],
  },
  boss: {
    tempo: 0.2,
    wave: 'sawtooth',
    bass: [82.4, 82.4, 0, 82.4, 87.3, 0, 82.4, 0, 73.4, 73.4, 0, 73.4, 77.8, 0, 98, 0],
    lead: [329.6, 0, 311.1, 0, 329.6, 0, 392, 0, 349.2, 0, 329.6, 0, 293.7, 0, 311.1, 0],
  },
  calm: {
    tempo: 0.5,
    wave: 'triangle',
    bass: [130.8, 0, 0, 0, 174.6, 0, 0, 0, 196, 0, 0, 0, 130.8, 0, 0, 0],
    lead: [659.3, 0, 784, 0, 880, 0, 784, 0, 659.3, 0, 587.3, 0, 523.3, 0, 0, 0],
  },
};

let current = '';
let timer: ReturnType<typeof setTimeout> | null = null;
let step = 0;
let nextTime = 0;

function schedule(): void {
  const c = audio();
  const tune = TUNES[current];
  if (!c || !tune || !musicGain) return;
  while (nextTime < c.currentTime + 0.3) {
    const i = step % tune.bass.length;
    const play = (freq: number, vol: number, wave: Wave, len: number) => {
      if (!freq) return;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = wave;
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol, nextTime);
      g.gain.exponentialRampToValueAtTime(0.001, nextTime + len);
      o.connect(g).connect(musicGain!);
      o.start(nextTime);
      o.stop(nextTime + len + 0.02);
    };
    play(tune.bass[i], 0.5, 'triangle', tune.tempo * 1.6);
    play(tune.lead[i], 0.25, tune.wave, tune.tempo * 0.9);
    nextTime += tune.tempo;
    step++;
  }
  timer = setTimeout(schedule, 100);
}

/** Starts a tune by name, or stops the music with ''. */
export function playMusic(name: string): void {
  if (name === current) return;
  current = name;
  if (timer) clearTimeout(timer);
  timer = null;
  const c = audio();
  if (!c || !name) return;
  step = 0;
  nextTime = c.currentTime + 0.1;
  schedule();
}
