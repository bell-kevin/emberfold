// The live state of the area the hero is in: which doors are open, where the
// blocks sit, which pillars are up, and so on. Built fresh from the area's map
// and the saved progress each time the hero walks in.

import type { AreaDef, Cell, GroupDef, ItemId, Region } from './types.ts';
import type { AreaProgress } from './progress.ts';
import { CELL, ENEMY_CHARS, groupDigit, isGroundChar } from './tiles.ts';
import type { EnemyKind } from './tiles.ts';

export interface ChestInfo {
  cell: number;
  item: ItemId;
}

export interface ExitInfo {
  cell: number;
  /** The walkable cell next to the exit, where the hero appears on arrival. */
  arrive: number;
}

export interface SpawnInfo {
  cell: number;
  kind: EnemyKind;
}

export class AreaState {
  readonly def: AreaDef;
  readonly rows: number;
  readonly cols: number;
  /** The map with enemies, the start mark and blocks swapped for plain ground. */
  readonly ground: string[];
  readonly chests = new Map<number, ChestInfo>();
  readonly exits: ExitInfo[] = [];
  readonly signs = new Map<number, string[]>();
  readonly spawns: SpawnInfo[] = [];
  readonly start: number;
  readonly bossCell: number;
  /** Room number of each cell for the Chart, or -1 for walls and doorways. */
  readonly roomOf: Int16Array;
  readonly roomCount: number;

  blocks = new Set<number>();
  doors = new Set<number>();
  solved = new Set<number>();
  opened = new Set<number>();
  /** Lit braziers. Infinity means it stays lit; otherwise seconds left. */
  lit = new Map<number, number>();
  spun = new Set<number>();
  crystal: 0 | 1 = 0;
  /** Enemy spawn cells whose enemy has been beaten on this visit. */
  beaten = new Set<number>();

  constructor(def: AreaDef, saved: AreaProgress) {
    this.def = def;
    this.rows = def.rows.length;
    this.cols = def.rows[0].length;
    let start = -1;
    let bossCell = -1;
    let chestN = 0;
    let signN = 0;
    const ground: string[] = [];
    for (let r = 0; r < this.rows; r++) {
      let line = '';
      for (let c = 0; c < this.cols; c++) {
        const ch = def.rows[r][c];
        const i = r * this.cols + c;
        let out = ch;
        if (ch === '@') {
          start = i;
          out = '.';
        } else if (ch === 'B') {
          bossCell = i;
          out = '.';
        } else if (ch === 'b') {
          this.blocks.add(i);
          out = '.';
        } else if (ENEMY_CHARS[ch]) {
          this.spawns.push({ cell: i, kind: ENEMY_CHARS[ch] });
          out = '.';
        } else if (ch === 'c') {
          this.chests.set(i, { cell: i, item: def.chests[chestN++] });
        } else if (ch === 's') {
          this.signs.set(i, def.signs[signN++] ?? ['...']);
        }
        line += out;
      }
      ground.push(line);
    }
    this.ground = ground;
    // Exits, in reading order, each with the cell you arrive on.
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (ground[r][c] !== 'e') continue;
        const i = r * this.cols + c;
        let arrive = -1;
        for (const [dr, dc] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const ch = this.charAt(r + dr, c + dc);
          if (ch && isGroundChar(ch) && ch !== 'e') {
            arrive = (r + dr) * this.cols + (c + dc);
            break;
          }
        }
        this.exits.push({ cell: i, arrive });
      }
    }
    this.start = start;
    this.bossCell = bossCell;
    const { roomOf, count } = this.findRooms();
    this.roomOf = roomOf;
    this.roomCount = count;
    // Saved state.
    for (const d of saved.doors) this.doors.add(d);
    for (const g of saved.solved) this.solved.add(g);
    for (const ch of saved.chests) this.opened.add(ch);
    for (const b of saved.braziers) this.lit.set(b, Infinity);
    this.crystal = saved.crystal;
  }

  idx(r: number, c: number): number {
    return r * this.cols + c;
  }

  cellOf(i: number): Cell {
    return { r: Math.floor(i / this.cols), c: i % this.cols };
  }

  charAt(r: number, c: number): string | null {
    if (r < 0 || c < 0 || r >= this.rows || c >= this.cols) return null;
    return this.ground[r][c];
  }

  /** Centre of a cell in world units. */
  centre(i: number): { x: number; z: number } {
    const { r, c } = this.cellOf(i);
    return { x: c * CELL + CELL / 2, z: r * CELL + CELL / 2 };
  }

  cellAt(x: number, z: number): Cell {
    return { r: Math.floor(z / CELL), c: Math.floor(x / CELL) };
  }

  groupOf(ch: string): GroupDef | null {
    const n = groupDigit(ch);
    return n === null ? null : (this.def.groups[n] ?? null);
  }

  isOpenGroupCell(r: number, c: number): boolean {
    const n = groupDigit(this.charAt(r, c) ?? '');
    return n !== null && this.solved.has(n);
  }

  pillarUp(ch: string): boolean {
    return (ch === 'r' && this.crystal === 0) || (ch === 'u' && this.crystal === 1);
  }

  /** True if the hero or an enemy on foot cannot stand in this cell. */
  solid(r: number, c: number): boolean {
    const ch = this.charAt(r, c);
    if (ch === null) return true;
    const i = this.idx(r, c);
    if (this.blocks.has(i)) return true;
    switch (ch) {
      case '.':
      case ',':
      case 'p':
      case 'e':
        return false;
      case 'D':
      case 'W':
        return !this.doors.has(i);
      case 'r':
      case 'u':
        return this.pillarUp(ch);
      default: {
        const n = groupDigit(ch);
        if (n !== null) return !this.solved.has(n);
        return true;
      }
    }
  }

  /** True if a thrown ember or a gust stops here. Water and lava let them pass. */
  tall(r: number, c: number): boolean {
    const ch = this.charAt(r, c);
    if (ch === null) return true;
    if (ch === '~' || ch === '%') return false;
    const n = groupDigit(ch);
    if (n !== null) {
      const g = this.def.groups[n];
      if (g?.style === 'bridge') return false;
    }
    return this.solid(r, c);
  }

  /** Cells a block may slide onto. */
  blockCanEnter(r: number, c: number): boolean {
    const ch = this.charAt(r, c);
    if (ch === null) return false;
    if (this.blocks.has(this.idx(r, c))) return false;
    return ch === '.' || ch === ',' || ch === 'p';
  }

  inRegion(i: number, reg: Region): boolean {
    const { r, c } = this.cellOf(i);
    return r >= reg[0] && r <= reg[2] && c >= reg[1] && c <= reg[3];
  }

  cellsInRegion(reg: Region, ch: string): number[] {
    const out: number[] = [];
    for (let r = reg[0]; r <= reg[2]; r++) {
      for (let c = reg[1]; c <= reg[3]; c++) {
        if (this.charAt(r, c) === ch) out.push(this.idx(r, c));
      }
    }
    return out;
  }

  /** Splits the map into rooms, cut apart by walls, doors, gates and exits. */
  private findRooms(): { roomOf: Int16Array; count: number } {
    const roomOf = new Int16Array(this.rows * this.cols).fill(-1);
    const cut = (ch: string) =>
      ch === '#' || ch === '^' || ch === 'D' || ch === 'W' || ch === 'e' || (groupDigit(ch) !== null && this.groupOf(ch)?.style !== 'bridge');
    let count = 0;
    for (let start = 0; start < roomOf.length; start++) {
      const { r, c } = this.cellOf(start);
      if (roomOf[start] !== -1 || cut(this.ground[r][c])) continue;
      const stack = [start];
      roomOf[start] = count;
      while (stack.length) {
        const i = stack.pop()!;
        const p = this.cellOf(i);
        for (const [dr, dc] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const ch = this.charAt(p.r + dr, p.c + dc);
          if (ch === null || cut(ch)) continue;
          const j = this.idx(p.r + dr, p.c + dc);
          if (roomOf[j] !== -1) continue;
          roomOf[j] = count;
          stack.push(j);
        }
      }
      count++;
    }
    return { roomOf, count };
  }
}
