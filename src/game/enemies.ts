// The four kinds of shadow creature that roam the valley and the sanctums.
//
// Gloomling: a hopping blob of dusk. Weak, but it comes in numbers.
// Duskwing: a flitting shadow that circles, then swoops.
// Thornback: a slow, armoured crawler. Its bark shield turns a sword from the
//   front; strike its side, or knock the shield aside with a gust.
// Emberwisp: a floating spark that keeps its distance and throws fire.

import type { Enemy, WorldCtx } from './entities.ts';
import type { EnemyKind } from './tiles.ts';
import { moveCircle } from './collision.ts';
import { angleDiff, dist, headingOf, turnToward } from './vec.ts';

interface EnemyStats {
  hp: number;
  radius: number;
  touch: number;
  sight: number;
}

export const ENEMY_STATS: Record<EnemyKind, EnemyStats> = {
  gloomling: { hp: 2, radius: 0.55, touch: 1, sight: 9 },
  duskwing: { hp: 1, radius: 0.45, touch: 1, sight: 11 },
  thornback: { hp: 3, radius: 0.7, touch: 2, sight: 10 },
  emberwisp: { hp: 2, radius: 0.5, touch: 1, sight: 13 },
};

export function makeEnemy(id: number, kind: EnemyKind, x: number, z: number, spawn: number): Enemy {
  const s = ENEMY_STATS[kind];
  return {
    id,
    kind,
    spawn,
    x,
    z,
    vx: 0,
    vz: 0,
    facing: 0,
    hp: s.hp,
    maxHp: s.hp,
    radius: s.radius,
    state: 'idle',
    t: 0,
    stun: 0,
    hurt: 0,
    open: 0,
    cool: 1 + (id % 5) * 0.3,
    alive: true,
    y: kind === 'duskwing' ? 1.6 : kind === 'emberwisp' ? 0.9 : 0,
    homeX: x,
    homeZ: z,
  };
}

/** True if a sword swing from (hx, hz) would glance off this enemy's shield. */
export function shieldBlocks(e: Enemy, hx: number, hz: number): boolean {
  if (e.kind !== 'thornback' || e.open > 0 || e.stun > 0) return false;
  const toHero = headingOf(hx - e.x, hz - e.z);
  return Math.abs(angleDiff(e.facing, toHero)) < 1.0;
}

function walk(e: Enemy, ctx: WorldCtx, dx: number, dz: number) {
  const fly = e.kind === 'duskwing';
  const solid = fly
    ? (r: number, c: number) => ctx.area.tall(r, c)
    : (r: number, c: number) => ctx.area.solid(r, c);
  const m = moveCircle(ctx.area, e.x, e.z, dx, dz, e.radius, solid);
  e.x = m.x;
  e.z = m.z;
  return m.bumped;
}

export function updateEnemy(e: Enemy, ctx: WorldCtx, dt: number): void {
  if (!e.alive) return;
  const s = ENEMY_STATS[e.kind];
  const h = ctx.hero;
  e.t += dt;
  e.hurt = Math.max(0, e.hurt - dt);
  e.open = Math.max(0, e.open - dt);
  e.cool -= dt;

  // Knock-back slides the enemy no matter what it is doing.
  if (Math.abs(e.vx) + Math.abs(e.vz) > 0.01) {
    walk(e, ctx, e.vx * dt, e.vz * dt);
    const decay = Math.exp(-dt * 7);
    e.vx *= decay;
    e.vz *= decay;
  }
  if (e.stun > 0) {
    e.stun -= dt;
    if (e.kind === 'duskwing') e.y = Math.max(0.5, e.y - dt * 3);
    return;
  }

  const d = dist(e.x, e.z, h.x, h.z);
  const sees = d < s.sight && ctx.sameRoom(e.x, e.z) && h.glow > 0;
  const toHero = headingOf(h.x - e.x, h.z - e.z);

  switch (e.kind) {
    case 'gloomling': {
      if (e.state === 'hop') {
        const k = Math.min(1, e.t / 0.45);
        e.y = Math.sin(k * Math.PI) * 0.7;
        const sp = 4.2;
        walk(e, ctx, Math.sin(e.facing) * sp * dt, Math.cos(e.facing) * sp * dt);
        if (k >= 1) {
          e.state = 'idle';
          e.t = 0;
          e.y = 0;
        }
      } else if (e.t > (sees ? 0.5 : 1.4)) {
        e.facing = sees ? toHero : e.facing + (ctx.rng() - 0.5) * 2.5;
        if (!sees && dist(e.x, e.z, e.homeX, e.homeZ) > 5) {
          e.facing = headingOf(e.homeX - e.x, e.homeZ - e.z);
        }
        e.state = 'hop';
        e.t = 0;
      }
      break;
    }
    case 'duskwing': {
      e.y = 1.6 + Math.sin(e.t * 3 + e.id) * 0.25;
      if (e.state === 'swoop') {
        const sp = 9;
        e.y = Math.max(0.6, 1.6 - e.t * 2.5);
        walk(e, ctx, Math.sin(e.facing) * sp * dt, Math.cos(e.facing) * sp * dt);
        if (e.t > 0.6) {
          e.state = 'recover';
          e.t = 0;
        }
      } else if (e.state === 'recover') {
        walk(e, ctx, -Math.sin(e.facing) * 3 * dt, -Math.cos(e.facing) * 3 * dt);
        if (e.t > 0.8) {
          e.state = 'idle';
          e.t = 0;
        }
      } else {
        // Circle around the hero, or drift around home.
        const cx = sees ? h.x : e.homeX;
        const cz = sees ? h.z : e.homeZ;
        const ang = headingOf(e.x - cx, e.z - cz) + dt * 1.2;
        const rad = sees ? 4 : 2.5;
        const tx = cx + Math.sin(ang) * rad;
        const tz = cz + Math.cos(ang) * rad;
        const sp = 3.5;
        const dd = Math.hypot(tx - e.x, tz - e.z) || 1;
        walk(e, ctx, ((tx - e.x) / dd) * sp * dt, ((tz - e.z) / dd) * sp * dt);
        e.facing = headingOf(tx - e.x, tz - e.z);
        if (sees && e.cool <= 0 && d < 7) {
          e.state = 'swoop';
          e.facing = toHero;
          e.t = 0;
          e.cool = 2.8 + ctx.rng() * 1.5;
        }
      }
      break;
    }
    case 'thornback': {
      if (sees) {
        e.facing = turnToward(e.facing, toHero, dt * 2.2);
        if (d > 1.2) {
          const sp = 1.9;
          walk(e, ctx, Math.sin(e.facing) * sp * dt, Math.cos(e.facing) * sp * dt);
        }
      } else {
        e.facing += dt * 0.6;
      }
      break;
    }
    case 'emberwisp': {
      e.y = 0.9 + Math.sin(e.t * 2.5 + e.id) * 0.2;
      if (sees) {
        e.facing = toHero;
        let dx: number;
        let dz: number;
        if (d < 5) {
          dx = -Math.sin(toHero);
          dz = -Math.cos(toHero);
        } else if (d > 8) {
          dx = Math.sin(toHero);
          dz = Math.cos(toHero);
        } else {
          dx = Math.cos(toHero) * 0.6;
          dz = -Math.sin(toHero) * 0.6;
        }
        walk(e, ctx, dx * 2.4 * dt, dz * 2.4 * dt);
        if (e.cool <= 0) {
          e.cool = 2.2 + ctx.rng();
          const sp = 7;
          ctx.shoot({
            owner: 'foe',
            kind: 'fire',
            x: e.x + Math.sin(toHero) * 0.6,
            z: e.z + Math.cos(toHero) * 0.6,
            vx: Math.sin(toHero) * sp,
            vz: Math.cos(toHero) * sp,
            ttl: 2.2,
            dmg: 1,
            homing: false,
          });
          ctx.sound('fire');
        }
      }
      break;
    }
  }

  // Touching the hero hurts.
  if (d < e.radius + 0.45 && (e.kind !== 'duskwing' || e.y < 1.2)) {
    ctx.hurtHero(s.touch, e.x, e.z);
  }
}

/** Damages an enemy. Returns true if this blow beat it. */
export function hurtEnemy(e: Enemy, dmg: number, fromX: number, fromZ: number, push = 7): boolean {
  if (!e.alive || e.hurt > 0.2) return false;
  e.hp -= dmg;
  e.hurt = 0.35;
  const a = headingOf(e.x - fromX, e.z - fromZ);
  const k = e.kind === 'thornback' ? push * 0.5 : push;
  e.vx = Math.sin(a) * k;
  e.vz = Math.cos(a) * k;
  if (e.kind === 'gloomling') {
    e.state = 'idle';
    e.t = 0;
    e.y = 0;
  }
  if (e.hp <= 0) {
    e.alive = false;
    return true;
  }
  return false;
}
