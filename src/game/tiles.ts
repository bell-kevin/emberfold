// The world is a grid of square cells. Each area is written as rows of
// characters, one character per cell, so levels can be drawn by hand and read
// at a glance. This file says what each character means.

/** Size of one grid cell in world units. */
export const CELL = 2;

export const TILE = {
  floor: '.',
  path: ',',
  start: '@',
  wall: '#',
  rock: '^',
  tree: 'T',
  water: '~',
  lava: '%',
  lockedDoor: 'D',
  wardenDoor: 'W',
  block: 'b',
  plate: 'p',
  crystal: 'x',
  redPillar: 'r',
  bluePillar: 'u',
  wheel: 'w',
  brazier: 'f',
  chest: 'c',
  exit: 'e',
  sign: 's',
  keeper: 'n',
  beacon: 'L',
  // Enemy spawn points. They stand on floor.
  gloomling: 'g',
  duskwing: 'k',
  thornback: 't',
  emberwisp: 'm',
  boss: 'B',
} as const;

export type EnemyKind = 'gloomling' | 'duskwing' | 'thornback' | 'emberwisp';

export const ENEMY_CHARS: Record<string, EnemyKind> = {
  g: 'gloomling',
  k: 'duskwing',
  t: 'thornback',
  m: 'emberwisp',
};

/** Digits 1 to 9 are gates or bridges that open when their group is solved. */
export function groupDigit(ch: string): number | null {
  return ch >= '1' && ch <= '9' ? Number(ch) : null;
}

/** Characters that are drawn as plain ground and can be walked on. */
const GROUND = new Set(['.', ',', '@', 'p', 'e', 'g', 'k', 't', 'm', 'B']);

export function isGroundChar(ch: string): boolean {
  return GROUND.has(ch);
}

/** Things that stop a thrown ember or a gust (but not a flying duskwing). */
export function isTallChar(ch: string): boolean {
  return (
    ch === '#' ||
    ch === '^' ||
    ch === 'T' ||
    ch === 'D' ||
    ch === 'W' ||
    ch === 'n' ||
    ch === 's' ||
    ch === 'c' ||
    ch === 'w' ||
    ch === 'x' ||
    ch === 'f' ||
    ch === 'L' ||
    ch === 'b'
  );
}
