// The three wardens of the sanctums.
//
// Bramblewarden (Rootdeep): a rooted thorn giant. Its leaf shield turns every
//   blade; a gust from the Gale Lantern peels the leaves back and bares its
//   heart for a few seconds.
// Kilnback (Cinder): a shelled furnace beast that charges and spits fire. Its
//   eye opens now and then; an ember thrown into it topples the beast and
//   bares its soft belly.
// The Gloam (Spire): the dusk itself. It can only be struck while at least
//   two of the hall's fires burn. A gust drags it to the ground, where a blade
//   can reach it.

import type { Boss, WorldCtx } from './entities.ts';
import type { BossKind } from './types.ts';
import { moveCircle } from './collision.ts';
import { dist, headingOf } from './vec.ts';

export const BOSS_NAMES: Record<BossKind, string> = {
  bramblewarden: 'Bramblewarden',
  kilnback: 'Kilnback',
  gloam: 'The Gloam',
};

const BOSS_HP: Record<BossKind, number> = { bramblewarden: 6, kilnback: 6, gloam: 8 };
const BOSS_RADIUS: Record<BossKind, number> = { bramblewarden: 1.6, kilnback: 1.4, gloam: 1.2 };

export function makeBoss(id: number, kind: BossKind, x: number, z: number): Boss {
  return {
    id,
    kind,
    x,
    z,
    y: kind === 'gloam' ? 2.2 : 0,
    facing: Math.PI * 0,
    hp: BOSS_HP[kind],
    maxHp: BOSS_HP[kind],
    radius: BOSS_RADIUS[kind],
    state: kind === 'bramblewarden' ? 'shield' : kind === 'kilnback' ? 'walk' : 'float',
    t: 0,
    hurt: 0,
    hitsThisOpening: 0,
    awake: false,
    alive: true,
    cool: 2,
    summoned: 0,
    vx: 0,
    vz: 0,
    aimX: x,
    aimZ: z,
    slamT: 0,
  };
}

/** Kilnback's eye is open (and can be hit by an ember) part of the time it walks. */
export function eyeOpen(b: Boss): boolean {
  return b.kind === 'kilnback' && b.state === 'walk' && b.t % 3.5 > 2.0;
}

/** The Gloam is veiled (cannot be hurt) unless two or more fires burn. */
export function veiled(b: Boss, ctx: Pick<WorldCtx, 'burningCount'>): boolean {
  return b.kind === 'gloam' && b.state !== 'down' && ctx.burningCount() < 2;
}

/** Whether the hero bumps into the boss's body. */
export function bossSolid(b: Boss): boolean {
  if (!b.alive) return false;
  if (b.kind === 'gloam') return false;
  return true;
}

function damage(b: Boss, ctx: WorldCtx, n: number): void {
  b.hp -= n;
  b.hurt = 0.4;
  b.hitsThisOpening++;
  ctx.sound('boss-hurt');
  if (b.hp <= 0) {
    b.hp = 0;
    b.alive = false;
    b.state = 'dead';
  }
}

/** Gloam: the spots it moves between, around the centre of its hall. */
function gloamSpot(b: Boss, ctx: WorldCtx): { x: number; z: number } {
  const c = ctx.area.centre(ctx.area.bossCell);
  const spots = [
    { x: c.x, z: c.z },
    { x: c.x - 9, z: c.z - 3 },
    { x: c.x + 9, z: c.z - 3 },
    { x: c.x - 9, z: c.z + 3 },
    { x: c.x + 9, z: c.z + 3 },
  ];
  let pick = spots[Math.floor(ctx.rng() * spots.length)];
  if (dist(pick.x, pick.z, b.x, b.z) < 1) pick = spots[(spots.indexOf(pick) + 1) % spots.length];
  return pick;
}

export function updateBoss(b: Boss, ctx: WorldCtx, dt: number): void {
  if (!b.alive || !b.awake) return;
  const h = ctx.hero;
  b.t += dt;
  b.hurt = Math.max(0, b.hurt - dt);
  b.cool -= dt;
  const toHero = headingOf(h.x - b.x, h.z - b.z);
  const d = dist(b.x, b.z, h.x, h.z);

  // An aimed slam lands where the shadow was shown.
  if (b.slamT > 0) {
    b.slamT -= dt;
    if (b.slamT <= 0) {
      b.slamT = 0;
      ctx.sound('slam');
      ctx.effect({ kind: 'poof', x: b.aimX, z: b.aimZ, a: 0, ttl: 0.5, r: 1.8 });
      if (dist(h.x, h.z, b.aimX, b.aimZ) < 1.8) ctx.hurtHero(2, b.aimX, b.aimZ);
    }
  }

  switch (b.kind) {
    case 'bramblewarden': {
      b.facing = toHero;
      if (b.state === 'open' && b.t > 4.5) {
        b.state = 'shield';
        b.t = 0;
        ctx.sound('close');
      }
      if (b.hp <= 3 && b.summoned === 0) {
        b.summoned = 1;
        ctx.spawnEnemy('gloomling', b.x - 4, b.z + 3);
        ctx.spawnEnemy('gloomling', b.x + 4, b.z + 3);
      }
      if (b.cool <= 0 && b.slamT <= 0) {
        b.cool = b.state === 'open' ? 3.2 : 2.4;
        if (ctx.rng() < 0.5 || d < 3) {
          b.aimX = h.x;
          b.aimZ = h.z;
          b.slamT = 1.1;
          ctx.effect({ kind: 'slam', x: h.x, z: h.z, a: 0, ttl: 1.1, r: 1.8 });
          ctx.sound('rustle');
        } else {
          for (let k = -2; k <= 2; k++) {
            const a = toHero + k * 0.22;
            ctx.shoot({
              owner: 'foe',
              kind: 'seed',
              x: b.x + Math.sin(a) * 1.8,
              z: b.z + Math.cos(a) * 1.8,
              vx: Math.sin(a) * 6.5,
              vz: Math.cos(a) * 6.5,
              ttl: 3,
              dmg: 1,
              homing: false,
            });
          }
          ctx.sound('seed');
        }
      }
      break;
    }
    case 'kilnback': {
      if (b.state === 'walk') {
        b.facing = toHero;
        const sp = 2.4;
        const m = moveCircle(ctx.area, b.x, b.z, Math.sin(toHero) * sp * dt, Math.cos(toHero) * sp * dt, b.radius);
        b.x = m.x;
        b.z = m.z;
        if (b.t > 5.2) {
          b.t = 0;
          if (ctx.rng() < 0.6) {
            b.state = 'windup';
            ctx.sound('growl');
          } else {
            b.state = 'spit';
          }
        }
      } else if (b.state === 'windup') {
        b.facing = toHero;
        if (b.t > 0.8) {
          b.state = 'charge';
          b.t = 0;
          ctx.sound('charge');
        }
      } else if (b.state === 'charge') {
        const sp = 11;
        const m = moveCircle(ctx.area, b.x, b.z, Math.sin(b.facing) * sp * dt, Math.cos(b.facing) * sp * dt, b.radius);
        b.x = m.x;
        b.z = m.z;
        if (m.bumped || b.t > 1.6) {
          b.state = 'dazed';
          b.t = 0;
          if (m.bumped) {
            ctx.sound('thud');
            ctx.effect({ kind: 'poof', x: b.x + Math.sin(b.facing) * 1.4, z: b.z + Math.cos(b.facing) * 1.4, a: 0, ttl: 0.5, r: 1.4 });
          }
        }
      } else if (b.state === 'dazed') {
        if (b.t > 1.3) {
          b.state = 'walk';
          b.t = 0;
        }
      } else if (b.state === 'spit') {
        if (b.t > 0.5 && b.cool <= 0) {
          const n = b.hp <= 3 ? 8 : 6;
          for (let k = 0; k < n; k++) {
            const a = toHero + (k / n) * Math.PI * 2;
            ctx.shoot({
              owner: 'foe',
              kind: 'fire',
              x: b.x + Math.sin(a) * 1.6,
              z: b.z + Math.cos(a) * 1.6,
              vx: Math.sin(a) * 6,
              vz: Math.cos(a) * 6,
              ttl: 2.5,
              dmg: 1,
              homing: false,
            });
          }
          ctx.sound('fire');
          b.cool = 1;
        }
        if (b.t > 1.2) {
          b.state = 'walk';
          b.t = 0;
        }
      } else if (b.state === 'topple') {
        if (b.t > 4 || b.hitsThisOpening >= 3) {
          b.state = 'walk';
          b.t = 0;
          ctx.sound('growl');
        }
      }
      if ((b.state === 'walk' || b.state === 'charge') && d < b.radius + 0.5) {
        ctx.hurtHero(2, b.x, b.z);
      }
      break;
    }
    case 'gloam': {
      const phase2 = b.hp <= 4;
      if (b.hp <= 6 && b.summoned === 0) {
        b.summoned = 1;
        ctx.spawnEnemy('duskwing', b.x - 3, b.z);
        ctx.spawnEnemy('duskwing', b.x + 3, b.z);
      }
      if (b.hp <= 3 && b.summoned === 1) {
        b.summoned = 2;
        ctx.spawnEnemy('duskwing', b.x, b.z - 3);
        ctx.spawnEnemy('duskwing', b.x, b.z + 3);
      }
      if (b.state === 'float') {
        b.y = 2.2 + Math.sin(b.t * 2) * 0.3;
        b.facing = toHero;
        if (b.cool <= 0) {
          b.cool = phase2 ? 2.0 : 2.6;
          const shots = phase2 ? [-0.35, 0.35] : [0];
          for (const off of shots) {
            const a = toHero + off;
            ctx.shoot({
              owner: 'foe',
              kind: 'orb',
              x: b.x + Math.sin(a),
              z: b.z + Math.cos(a),
              vx: Math.sin(a) * 4.5,
              vz: Math.cos(a) * 4.5,
              ttl: 4,
              dmg: 1,
              homing: true,
            });
          }
          ctx.sound('orb');
        }
        if (phase2 && b.t > 7 && ctx.burningCount() > 0 && ctx.rng() < dt * 0.5) {
          ctx.snuffOne();
          ctx.sound('snuff');
        }
        if (b.t > 6) {
          b.state = 'fade';
          b.t = 0;
        }
      } else if (b.state === 'fade') {
        if (b.t > 0.6) {
          const s = gloamSpot(b, ctx);
          b.x = s.x;
          b.z = s.z;
          b.state = 'float';
          b.t = 0;
          ctx.sound('blink');
        }
      } else if (b.state === 'down') {
        b.y = Math.max(0.5, b.y - dt * 6);
        if (b.t > 3.5 || b.hitsThisOpening >= 3) {
          b.state = 'fade';
          b.t = 0;
        }
      }
      break;
    }
  }
}

export type BossHit = 'hit' | 'clang' | 'none';

/** A sword swing reached the boss. */
export function bossSword(b: Boss, ctx: WorldCtx): BossHit {
  if (!b.alive || !b.awake) return 'none';
  switch (b.kind) {
    case 'bramblewarden':
      if (b.state === 'open') {
        damage(b, ctx, 1);
        if (b.alive && b.hitsThisOpening >= 3) {
          b.state = 'shield';
          b.t = 0;
        }
        return 'hit';
      }
      return 'clang';
    case 'kilnback':
      if (b.state === 'topple') {
        damage(b, ctx, 1);
        return 'hit';
      }
      return 'clang';
    case 'gloam':
      if (b.state === 'down') {
        damage(b, ctx, 1);
        return 'hit';
      }
      return b.y < 1.5 ? 'clang' : 'none';
  }
}

/** A gust from the Gale Lantern reached the boss. */
export function bossGust(b: Boss, ctx: WorldCtx): boolean {
  if (!b.alive || !b.awake) return false;
  if (b.kind === 'bramblewarden' && b.state === 'shield') {
    b.state = 'open';
    b.t = 0;
    b.hitsThisOpening = 0;
    ctx.sound('open');
    return true;
  }
  if (b.kind === 'kilnback' && b.state === 'charge') {
    b.state = 'dazed';
    b.t = 0;
    return true;
  }
  if (b.kind === 'gloam' && b.state === 'float' && !veiled(b, ctx)) {
    b.state = 'down';
    b.t = 0;
    b.hitsThisOpening = 0;
    ctx.sound('thud');
    return true;
  }
  return false;
}

/** A thrown ember reached the boss. Returns true if the ember did something. */
export function bossEmber(b: Boss, ctx: WorldCtx): BossHit {
  if (!b.alive || !b.awake) return 'none';
  switch (b.kind) {
    case 'bramblewarden':
      if (b.state === 'open') {
        damage(b, ctx, 1);
        return 'hit';
      }
      return 'clang';
    case 'kilnback':
      if (eyeOpen(b)) {
        b.state = 'topple';
        b.t = 0;
        b.hitsThisOpening = 0;
        ctx.sound('topple');
        return 'hit';
      }
      return 'clang';
    case 'gloam':
      if (veiled(b, ctx)) return 'none';
      if (b.state === 'float') {
        damage(b, ctx, 1);
        return 'hit';
      }
      return 'none';
  }
}
