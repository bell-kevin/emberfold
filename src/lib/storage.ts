// Saving to the browser's local storage. Everything stays on this device.

import { parseProgress, serializeProgress } from '../game/progress.ts';
import type { Progress } from '../game/progress.ts';

const SAVE_KEY = 'emberfold-save-v1';
const SETTINGS_KEY = 'emberfold-settings-v1';

export interface Settings {
  sound: boolean;
  music: boolean;
  /** Show the on-screen controls: auto shows them on touch screens. */
  touch: 'auto' | 'on' | 'off';
  /** Low drops some detail for a steadier frame rate on older phones. */
  quality: 'auto' | 'low' | 'high';
  /** Camera turn speed, 0.5 to 2. */
  sensitivity: number;
  invert: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  music: true,
  touch: 'auto',
  quality: 'auto',
  sensitivity: 1,
  invert: false,
};

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be full or switched off; the game still plays.
  }
}

export function loadGame(): Progress | null {
  return parseProgress(read(SAVE_KEY));
}

export function saveGame(p: Progress): void {
  write(SAVE_KEY, serializeProgress(p));
}

export function eraseGame(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Nothing to do.
  }
}

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(read(SETTINGS_KEY) ?? '{}') as Partial<Settings>;
    const s = { ...DEFAULT_SETTINGS };
    if (typeof raw.sound === 'boolean') s.sound = raw.sound;
    if (typeof raw.music === 'boolean') s.music = raw.music;
    if (raw.touch === 'auto' || raw.touch === 'on' || raw.touch === 'off') s.touch = raw.touch;
    if (raw.quality === 'auto' || raw.quality === 'low' || raw.quality === 'high') s.quality = raw.quality;
    if (typeof raw.sensitivity === 'number') s.sensitivity = Math.min(2, Math.max(0.5, raw.sensitivity));
    if (typeof raw.invert === 'boolean') s.invert = raw.invert;
    return s;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings): void {
  write(SETTINGS_KEY, JSON.stringify(s));
}

/** True on phones and tablets, where a finger is the main pointer. */
export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window;
}

/** A rough guess at whether to go easy on the graphics. */
export function lowPowerDevice(s: Settings): boolean {
  if (s.quality === 'low') return true;
  if (s.quality === 'high') return false;
  const cores = navigator.hardwareConcurrency ?? 4;
  return isTouchDevice() || cores <= 4;
}
