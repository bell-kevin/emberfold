import type { Vec2 } from './types.ts';

/**
 * Angles in the game measure a heading on the ground. A heading of 0 faces
 * +z (south on the map) and PI faces -z (north), so the direction of a
 * heading `a` is (sin a, cos a).
 */
export function dirOf(a: number): Vec2 {
  return { x: Math.sin(a), z: Math.cos(a) };
}

export function headingOf(x: number, z: number): number {
  return Math.atan2(x, z);
}

/** Smallest signed difference from angle a to angle b, in -PI..PI. */
export function angleDiff(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Turns angle a toward b by at most `step` radians. */
export function turnToward(a: number, b: number, step: number): number {
  const d = angleDiff(a, b);
  if (Math.abs(d) <= step) return b;
  return a + Math.sign(d) * step;
}

export function dist(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(ax - bx, az - bz);
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** A small seeded random number source, so tests can repeat a fight exactly. */
export function makeRng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}
