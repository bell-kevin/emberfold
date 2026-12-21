import { Game, NO_INPUT } from '../src/game/game.ts';
import type { InputFrame } from '../src/game/game.ts';
import { newProgress } from '../src/game/progress.ts';
import type { Progress } from '../src/game/progress.ts';
import type { AreaId, ToolId } from '../src/game/types.ts';

export const DT = 1 / 60;

/** A game started in `area` (by its first way in), with the given tools. */
export function gameIn(area: AreaId, tools: ToolId[] = [], tweak?: (p: Progress) => void): Game {
  const p = newProgress();
  p.area = area;
  p.exit = area === 'valley' ? -1 : 0;
  p.tools = [...tools];
  p.equipped = tools[tools.length - 1] ?? null;
  tweak?.(p);
  const g = new Game(p, 7);
  g.drainEvents();
  return g;
}

/** Runs the game for `seconds` with the same controls held. */
export function run(g: Game, seconds: number, input: Partial<InputFrame> = {}): void {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) g.update(DT, { ...NO_INPUT, ...input });
}

/** Runs one frame with a button pressed, then lets it play out. */
export function press(g: Game, button: 'attack' | 'roll' | 'focus' | 'item' | 'swap', after = 0.4): void {
  g.update(DT, { ...NO_INPUT, [button]: true });
  run(g, after);
}

/** Puts the hero in the middle of a cell, facing a heading. */
export function place(g: Game, r: number, c: number, facing = Math.PI): void {
  const p = g.area.centre(g.area.idx(r, c));
  g.hero.x = p.x;
  g.hero.z = p.z;
  g.hero.facing = facing;
  g.camYaw = facing;
}

/** Removes every enemy, so a test can look at one thing at a time. */
export function clearEnemies(g: Game): void {
  g.enemies = [];
}

export function findChar(g: Game, ch: string): { r: number; c: number }[] {
  const out: { r: number; c: number }[] = [];
  g.area.def.rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) if (row[c] === ch) out.push({ r, c });
  });
  return out;
}

export const NORTH = Math.PI;
export const SOUTH = 0;
export const EAST = Math.PI / 2;
export const WEST = -Math.PI / 2;

/** Stands the hero a step from the boss, on the side toward the middle of its hall. */
export function besideBoss(g: Game, gap = 2.6): void {
  const b = g.boss!;
  const mid = g.area.centre(g.area.bossCell);
  let a = Math.atan2(mid.x - b.x, mid.z - b.z);
  if (Math.hypot(mid.x - b.x, mid.z - b.z) < 1) a = 0;
  g.hero.x = b.x + Math.sin(a) * gap;
  g.hero.z = b.z + Math.cos(a) * gap;
  g.hero.facing = Math.atan2(b.x - g.hero.x, b.z - g.hero.z);
}
