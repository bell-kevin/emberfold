// The moving things in an area: the hero, enemies, bosses, thrown things and
// things to pick up. All plain data, updated by the game each frame.

import type { AreaState } from './area.ts';
import type { BossKind, EnemyKind } from './types.ts';

export type HeroAction = 'idle' | 'swing' | 'roll' | 'item';

export interface Hero {
  x: number;
  z: number;
  /** Heading the hero faces (see vec.ts). */
  facing: number;
  /** Glow left, in half flames. At 0 the hero's light goes out. */
  glow: number;
  /** Seconds left of not being hurt after a hit. */
  invuln: number;
  /** Knock-back speed after being hit. */
  kx: number;
  kz: number;
  action: HeroAction;
  actionT: number;
  rollX: number;
  rollZ: number;
  /** Things already struck by the current swing, so each takes one hit. */
  struck: Set<number>;
  /** How long the hero has leaned against a block or door. */
  pushT: number;
  pushCell: number;
  /** True while moving, for the walk animation. */
  moving: boolean;
  itemCool: number;
  /** Seconds since the last swing or item use, for small animations. */
  animT: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  spawn: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  hp: number;
  maxHp: number;
  radius: number;
  state: 'idle' | 'chase' | 'hop' | 'swoop' | 'recover' | 'aim';
  t: number;
  /** Seconds left of being stunned. */
  stun: number;
  /** Seconds left of the hurt flash. */
  hurt: number;
  /** Thornbacks: seconds left with the shield knocked aside. */
  open: number;
  cool: number;
  alive: boolean;
  /** Height above the ground, for fliers and hops. */
  y: number;
  homeX: number;
  homeZ: number;
}

export interface Boss {
  id: number;
  kind: BossKind;
  x: number;
  z: number;
  y: number;
  facing: number;
  hp: number;
  maxHp: number;
  radius: number;
  /** What the boss is doing; each boss uses its own set of states. */
  state: string;
  t: number;
  hurt: number;
  /** Hits taken since the boss last left its weak state. */
  hitsThisOpening: number;
  awake: boolean;
  alive: boolean;
  cool: number;
  /** Bramblewarden: has it called for help yet. Gloam: summons done. */
  summoned: number;
  vx: number;
  vz: number;
  /** Where a slam or charge is aimed. */
  aimX: number;
  aimZ: number;
  /** Seconds until an aimed slam lands, or 0 if none is coming. */
  slamT: number;
}

export type ProjectileKind = 'ember' | 'fire' | 'seed' | 'orb';

export interface Projectile {
  id: number;
  owner: 'hero' | 'foe';
  kind: ProjectileKind;
  x: number;
  z: number;
  vx: number;
  vz: number;
  ttl: number;
  dmg: number;
  homing: boolean;
}

export interface Pickup {
  id: number;
  kind: 'mote' | 'beacon';
  x: number;
  z: number;
  t: number;
}

export interface Effect {
  id: number;
  kind: 'gust' | 'slam' | 'spark' | 'poof' | 'clang';
  x: number;
  z: number;
  a: number;
  t: number;
  ttl: number;
  r: number;
}

/** What enemies and bosses may ask of the game while they update. */
export interface WorldCtx {
  area: AreaState;
  hero: Hero;
  rng: () => number;
  /** Is the hero in the same room as this point (always true outdoors)? */
  sameRoom: (x: number, z: number) => boolean;
  hurtHero: (dmg: number, fromX: number, fromZ: number) => void;
  shoot: (p: Omit<Projectile, 'id'>) => void;
  spawnEnemy: (kind: EnemyKind, x: number, z: number) => void;
  effect: (e: Omit<Effect, 'id' | 't'>) => void;
  sound: (type: string) => void;
  /** Spire only: how many of the boss hall fires are burning. */
  burningCount: () => number;
  /** Spire only: puts out one burning fire. */
  snuffOne: () => void;
  enemyCount: () => number;
}
