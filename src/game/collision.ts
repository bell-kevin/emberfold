import type { AreaState } from './area.ts';
import { CELL } from './tiles.ts';

export interface MoveResult {
  x: number;
  z: number;
  /** True if a wall stopped part of the move. */
  bumped: boolean;
}

/**
 * Moves a circle on the ground by (dx, dz) and slides it along any walls it
 * meets. Steps are split so that nothing can pass through a wall in one frame.
 */
export function moveCircle(
  area: AreaState,
  x: number,
  z: number,
  dx: number,
  dz: number,
  radius: number,
  solid: (r: number, c: number) => boolean = (r, c) => area.solid(r, c),
): MoveResult {
  const len = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(len / (radius * 0.5)));
  let bumped = false;
  for (let s = 0; s < steps; s++) {
    x += dx / steps;
    z += dz / steps;
    for (let pass = 0; pass < 2; pass++) {
      const r0 = Math.floor((z - radius) / CELL);
      const r1 = Math.floor((z + radius) / CELL);
      const c0 = Math.floor((x - radius) / CELL);
      const c1 = Math.floor((x + radius) / CELL);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          if (!solid(r, c)) continue;
          const minX = c * CELL;
          const minZ = r * CELL;
          const px = Math.max(minX, Math.min(x, minX + CELL));
          const pz = Math.max(minZ, Math.min(z, minZ + CELL));
          let ox = x - px;
          let oz = z - pz;
          let d = Math.hypot(ox, oz);
          if (d >= radius) continue;
          bumped = true;
          if (d < 1e-6) {
            // Centre is inside the cell: push out the shortest way.
            const left = x - minX;
            const right = minX + CELL - x;
            const top = z - minZ;
            const bottom = minZ + CELL - z;
            const m = Math.min(left, right, top, bottom);
            if (m === left) x = minX - radius;
            else if (m === right) x = minX + CELL + radius;
            else if (m === top) z = minZ - radius;
            else z = minZ + CELL + radius;
            continue;
          }
          ox /= d;
          oz /= d;
          d = radius - d;
          x += ox * d;
          z += oz * d;
        }
      }
    }
  }
  return { x, z, bumped };
}
