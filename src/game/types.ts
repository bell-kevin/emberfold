import type { EnemyKind } from './tiles.ts';

export type AreaId = 'valley' | 'grove' | 'ember' | 'spire';
export type Theme = 'valley' | 'grove' | 'ember' | 'spire';
export type BossKind = 'bramblewarden' | 'kilnback' | 'gloam';

/** Things a chest can hold. */
export type ItemId = 'key' | 'seal' | 'chart' | 'lodestone' | 'gale' | 'sling' | 'vessel';

/** Tools the hero can hold in the item slot. */
export type ToolId = 'gale' | 'sling';

/** Inclusive rectangle of cells: [row0, col0, row1, col1]. */
export type Region = [number, number, number, number];

export interface GroupDef {
  /**
   * clear: every enemy that started inside the region is beaten.
   * plates: every pressure plate inside the region has a block on it.
   * braziers: every brazier inside the region is lit.
   * wheels: every wind wheel inside the region has been turned.
   * beacons: at least `count` beacons are lit.
   */
  kind: 'clear' | 'plates' | 'braziers' | 'wheels' | 'beacons';
  region?: Region;
  count?: number;
  /** A gate rises out of the way; a bridge rises out of water or lava. */
  style?: 'gate' | 'bridge';
  /** Shown once when the group is solved. */
  solved: string;
}

export interface ExitDef {
  to: AreaId;
  /** Which exit of the other area you arrive at. */
  exit: number;
}

export interface AreaDef {
  id: AreaId;
  name: string;
  kind: 'overworld' | 'sanctum';
  theme: Theme;
  rows: string[];
  groups: Partial<Record<number, GroupDef>>;
  /** Contents of each chest, in reading order (top row first, then left to right). */
  chests: ItemId[];
  /** Where each exit leads, in reading order. */
  exits: ExitDef[];
  /** Pages of text for each sign, in reading order. */
  signs: string[][];
  boss?: BossKind;
  /** Which of the three beacons this sanctum holds. */
  beacon?: 0 | 1 | 2;
  /** Braziers in this region go out again after a while. */
  burningRegion?: Region;
}

export interface Vec2 {
  x: number;
  z: number;
}

export interface Cell {
  r: number;
  c: number;
}

export type { EnemyKind };
