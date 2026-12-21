// Everything the game remembers between visits and between sessions. It is
// plain data, so it can be written to local storage as JSON and checked when
// it is read back.

import type { AreaId, ToolId } from './types.ts';
import { AREA_IDS } from './areas/index.ts';

export const SAVE_VERSION = 1;

export interface AreaProgress {
  /** Cells (row * cols + col) of locked doors and the warden door that are open. */
  doors: number[];
  /** Puzzle groups that are solved for good. */
  solved: number[];
  /** Cells of chests that have been opened. */
  chests: number[];
  /** Cells of braziers that stay lit. */
  braziers: number[];
  /** Which pillars are down: 0 means the red ones are up. */
  crystal: 0 | 1;
  /** Rooms the hero has walked into, for the Chart. */
  rooms: number[];
  keys: number;
  seal: boolean;
  chart: boolean;
  lodestone: boolean;
  bossBeaten: boolean;
}

export interface Progress {
  version: number;
  area: AreaId;
  /** The exit the hero last came in by, or -1 for the start of the valley. */
  exit: number;
  /** Most glow the hero can hold, in half flames. Starts at 6 (three flames). */
  maxGlow: number;
  tools: ToolId[];
  equipped: ToolId | null;
  beacons: [boolean, boolean, boolean];
  areas: Record<AreaId, AreaProgress>;
  /** Seconds played. */
  time: number;
  finished: boolean;
}

export function newAreaProgress(): AreaProgress {
  return {
    doors: [],
    solved: [],
    chests: [],
    braziers: [],
    crystal: 0,
    rooms: [],
    keys: 0,
    seal: false,
    chart: false,
    lodestone: false,
    bossBeaten: false,
  };
}

export function newProgress(): Progress {
  const areas = {} as Record<AreaId, AreaProgress>;
  for (const id of AREA_IDS) areas[id] = newAreaProgress();
  return {
    version: SAVE_VERSION,
    area: 'valley',
    exit: -1,
    maxGlow: 6,
    tools: [],
    equipped: null,
    beacons: [false, false, false],
    areas,
    time: 0,
    finished: false,
  };
}

export function beaconCount(p: Progress): number {
  return p.beacons.filter(Boolean).length;
}

const isNumArray = (v: unknown): v is number[] =>
  Array.isArray(v) && v.every((n) => Number.isInteger(n) && n >= 0);

function readArea(v: unknown): AreaProgress | null {
  if (!v || typeof v !== 'object') return null;
  const a = v as Record<string, unknown>;
  const base = newAreaProgress();
  if (!isNumArray(a.doors) || !isNumArray(a.solved) || !isNumArray(a.chests)) return null;
  if (!isNumArray(a.braziers) || !isNumArray(a.rooms)) return null;
  return {
    ...base,
    doors: a.doors,
    solved: a.solved,
    chests: a.chests,
    braziers: a.braziers,
    rooms: a.rooms,
    crystal: a.crystal === 1 ? 1 : 0,
    keys: Number.isInteger(a.keys) && (a.keys as number) >= 0 ? (a.keys as number) : 0,
    seal: a.seal === true,
    chart: a.chart === true,
    lodestone: a.lodestone === true,
    bossBeaten: a.bossBeaten === true,
  };
}

/** Reads a saved game back, or returns null if it is missing or damaged. */
export function parseProgress(json: string | null): Progress | null {
  if (!json) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (o.version !== SAVE_VERSION) return null;
  if (typeof o.area !== 'string' || !AREA_IDS.includes(o.area as AreaId)) return null;
  const p = newProgress();
  p.area = o.area as AreaId;
  p.exit = Number.isInteger(o.exit) ? (o.exit as number) : -1;
  p.maxGlow = Number.isInteger(o.maxGlow) ? Math.min(20, Math.max(6, o.maxGlow as number)) : 6;
  p.tools = Array.isArray(o.tools)
    ? (o.tools.filter((t) => t === 'gale' || t === 'sling') as ToolId[])
    : [];
  p.equipped = p.tools.includes(o.equipped as ToolId) ? (o.equipped as ToolId) : (p.tools[0] ?? null);
  if (Array.isArray(o.beacons) && o.beacons.length === 3) {
    p.beacons = [o.beacons[0] === true, o.beacons[1] === true, o.beacons[2] === true];
  }
  const areas = o.areas as Record<string, unknown> | undefined;
  for (const id of AREA_IDS) {
    const a = readArea(areas?.[id]);
    if (a) p.areas[id] = a;
  }
  p.time = typeof o.time === 'number' && o.time >= 0 ? o.time : 0;
  p.finished = o.finished === true;
  return p;
}

export function serializeProgress(p: Progress): string {
  return JSON.stringify(p);
}
