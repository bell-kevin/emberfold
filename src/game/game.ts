// The game itself, with no drawing and no sound: it takes the controls for a
// frame, moves everything, and reports what happened as a list of events. The
// 3D view, the sounds and the on-screen panels all read from it.

import { AREAS } from './areas/index.ts';
import { AreaState } from './area.ts';
import { moveCircle } from './collision.ts';
import { ENEMY_STATS, hurtEnemy, makeEnemy, shieldBlocks, updateEnemy } from './enemies.ts';
import { BOSS_NAMES, bossEmber, bossGust, bossSolid, bossSword, makeBoss, updateBoss, veiled } from './bosses.ts';
import type { Boss, Effect, Enemy, Hero, Pickup, Projectile, WorldCtx } from './entities.ts';
import { beaconCount, newProgress } from './progress.ts';
import type { AreaProgress, Progress } from './progress.ts';
import { CELL } from './tiles.ts';
import type { EnemyKind } from './tiles.ts';
import type { AreaId, ItemId, ToolId } from './types.ts';
import { angleDiff, clamp, dirOf, dist, headingOf, makeRng, turnToward } from './vec.ts';

export const HERO_RADIUS = 0.45;
const WALK_SPEED = 6;
const ROLL_SPEED = 10.5;
const ROLL_TIME = 0.42;
const SWING_TIME = 0.34;
const SWORD_REACH = 2.4;
const GUST_REACH = 14;
const EMBER_SPEED = 18;

export interface InputFrame {
  /** Stick or keys: x is right, y is forward. Each -1..1. */
  moveX: number;
  moveY: number;
  /** Turn the camera by this many radians this frame. */
  turn: number;
  /** Buttons pressed this frame (not held). */
  attack: boolean;
  roll: boolean;
  focus: boolean;
  item: boolean;
  swap: boolean;
}

export const NO_INPUT: InputFrame = {
  moveX: 0,
  moveY: 0,
  turn: 0,
  attack: false,
  roll: false,
  focus: false,
  item: false,
  swap: false,
};

export type GameEventType =
  | 'swing'
  | 'hit'
  | 'clang'
  | 'hurt'
  | 'defeat'
  | 'pickup'
  | 'chest'
  | 'door'
  | 'locked'
  | 'solve'
  | 'crystal'
  | 'gust'
  | 'sling'
  | 'light'
  | 'wheel'
  | 'push'
  | 'roll'
  | 'boss-start'
  | 'boss-defeat'
  | 'beacon'
  | 'down'
  | 'area'
  | 'ending'
  | 'save'
  | 'focus'
  | 'unfocus'
  | 'toast'
  | 'sound';

export interface GameEvent {
  type: GameEventType;
  text?: string;
  /** For 'sound': which sound. */
  sound?: string;
}

export interface Dialog {
  pages: string[];
  page: number;
  /** What happens when the last page is closed. */
  then?: 'warp-home' | 'ending';
}

const ITEM_TEXT: Record<ItemId, string[]> = {
  key: ['You found a sanctum key.', 'It opens one locked door in this sanctum.'],
  seal: ['You found the Warden Seal!', "It opens the great door to the sanctum's heart."],
  chart: ['You found the Chart!', 'Every room of this sanctum now shows on your map. Press Map to look.'],
  lodestone: ['You found the Lodestone!', "Your map now marks the chests and the warden's lair."],
  gale: [
    'You got the Gale Lantern!',
    'Press Item to send out a gust. Gusts push blocks from afar, turn wind wheels and knock foes off balance.',
  ],
  sling: [
    'You got the Ember Sling!',
    'Press Item to throw a burning ember. Embers light braziers and strike crystals from afar.',
    'Press Swap to switch between your tools.',
  ],
  vessel: ['You found a Glow Vessel!', 'Your light grows by one flame.'],
};

const BEACON_TEXT = [
  ['The Rootdeep beacon blazes to life!', 'Your light grows by one flame.', 'The lamp keeper in the village may know where to go next.'],
  ['The Cinder beacon roars to life!', 'Your light grows by one flame.', 'With two beacons lit, the spire gate north of the river should open.'],
  [
    'The last beacon flares, and the dusk breaks apart.',
    'Light pours down the spire and across Emberfold Valley.',
  ],
];

export class Game {
  progress: Progress;
  area!: AreaState;
  hero: Hero;
  enemies: Enemy[] = [];
  boss: Boss | null = null;
  projectiles: Projectile[] = [];
  pickups: Pickup[] = [];
  effects: Effect[] = [];
  /** Heading the camera looks along. */
  camYaw = Math.PI;
  /** Id of the enemy or boss the hero is focused on. */
  focusId: number | null = null;
  dialog: Dialog | null = null;
  /** 0..1 fade to black while walking between areas. */
  fade = 0;
  /** True once the hero's light has gone out. */
  down = false;
  /** Seconds since the area was entered, for the name banner. */
  areaTime = 0;
  /** Seconds of time of day in the valley. */
  clock = 60;
  events: GameEvent[] = [];
  private nextId = 1;
  private rng: () => number;
  private camIdle = 0;
  private pendingExit: number | null = null;
  private crystalCool = 0;
  private bossAnnounced = false;
  private ctx: WorldCtx;

  constructor(progress: Progress = newProgress(), seed = Date.now()) {
    this.progress = progress;
    this.rng = makeRng(seed);
    this.hero = {
      x: 0,
      z: 0,
      facing: Math.PI,
      glow: progress.maxGlow,
      invuln: 0,
      kx: 0,
      kz: 0,
      action: 'idle',
      actionT: 0,
      rollX: 0,
      rollZ: 1,
      struck: new Set(),
      pushT: 0,
      pushCell: -1,
      moving: false,
      itemCool: 0,
      animT: 0,
    };
    this.ctx = this.makeCtx();
    this.enter(progress.area, progress.exit);
  }

  // ---------- Areas ----------

  get saved(): AreaProgress {
    return this.progress.areas[this.area.def.id];
  }

  /** Walks into an area, arriving at the given exit (-1 for the valley start). */
  enter(id: AreaId, exit: number): void {
    const def = AREAS[id];
    this.area = new AreaState(def, this.progress.areas[id]);
    this.progress.area = id;
    this.progress.exit = exit;
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.effects = [];
    this.focusId = null;
    this.bossAnnounced = false;
    this.areaTime = 0;
    const a = this.area;
    let spot = exit >= 0 && a.exits[exit] ? a.exits[exit].arrive : a.start;
    if (spot < 0) spot = a.start >= 0 ? a.start : a.exits[0]?.arrive ?? 0;
    const p = a.centre(spot);
    this.hero.x = p.x;
    this.hero.z = p.z;
    if (exit >= 0 && a.exits[exit]) {
      const e = a.centre(a.exits[exit].cell);
      this.hero.facing = headingOf(p.x - e.x, p.z - e.z);
    } else {
      this.hero.facing = Math.PI;
    }
    this.camYaw = this.hero.facing;
    this.hero.action = 'idle';
    this.hero.kx = this.hero.kz = 0;
    // Enemies come back each visit, except in rooms already cleared.
    for (const s of a.spawns) {
      if (this.inSolvedClearRoom(s.cell)) continue;
      const c = a.centre(s.cell);
      this.enemies.push(makeEnemy(this.nextId++, s.kind, c.x, c.z, s.cell));
    }
    this.boss = null;
    const saved = this.saved;
    if (def.boss && a.bossCell >= 0) {
      const c = a.centre(a.bossCell);
      if (!saved.bossBeaten) {
        this.boss = makeBoss(this.nextId++, def.boss, c.x, c.z);
      } else if (def.beacon !== undefined && !this.progress.beacons[def.beacon]) {
        this.pickups.push({ id: this.nextId++, kind: 'beacon', x: c.x, z: c.z, t: 0 });
      }
    }
    this.markRoom();
    this.emit({ type: 'area', text: def.name });
    this.save();
  }

  private inSolvedClearRoom(cell: number): boolean {
    for (const [k, g] of Object.entries(this.area.def.groups)) {
      if (g && g.kind === 'clear' && g.region && this.area.solved.has(Number(k)) && this.area.inRegion(cell, g.region)) {
        return true;
      }
    }
    return false;
  }

  /** Writes the area's live state back into the progress record. */
  private syncSaved(): void {
    const a = this.area;
    const s = this.saved;
    s.doors = [...a.doors];
    s.solved = [...a.solved];
    s.chests = [...a.opened];
    s.braziers = [...a.lit.entries()].filter(([, t]) => t === Infinity).map(([i]) => i);
    s.crystal = a.crystal;
  }

  save(): void {
    this.syncSaved();
    this.emit({ type: 'save' });
  }

  roomAt(x: number, z: number): number {
    const { r, c } = this.area.cellAt(x, z);
    if (r < 0 || c < 0 || r >= this.area.rows || c >= this.area.cols) return -1;
    return this.area.roomOf[this.area.idx(r, c)];
  }

  private markRoom(): void {
    const room = this.roomAt(this.hero.x, this.hero.z);
    if (room >= 0 && !this.saved.rooms.includes(room)) this.saved.rooms.push(room);
  }

  // ---------- Events ----------

  private emit(e: GameEvent): void {
    this.events.push(e);
  }

  private sound(s: string): void {
    this.emit({ type: 'sound', sound: s });
  }

  drainEvents(): GameEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  private say(pages: string[], then?: Dialog['then']): void {
    this.dialog = { pages, page: 0, then };
  }

  // ---------- Helpers for enemies and bosses ----------

  private makeCtx(): WorldCtx {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    return {
      get area() {
        return self.area;
      },
      hero: this.hero,
      rng: () => this.rng(),
      sameRoom: (x, z) => this.sameRoom(x, z),
      hurtHero: (dmg, fx, fz) => this.hurtHero(dmg, fx, fz),
      shoot: (p) => this.projectiles.push({ ...p, id: this.nextId++ }),
      spawnEnemy: (kind, x, z) => this.spawnEnemy(kind, x, z),
      effect: (e) => this.effects.push({ ...e, id: this.nextId++, t: 0 }),
      sound: (s) => this.sound(s),
      burningCount: () => this.burningCount(),
      snuffOne: () => this.snuffOne(),
      enemyCount: () => this.enemies.filter((e) => e.alive).length,
    };
  }

  sameRoom(x: number, z: number): boolean {
    if (this.area.def.kind === 'overworld') return true;
    const a = this.roomAt(x, z);
    const b = this.roomAt(this.hero.x, this.hero.z);
    return a === b || a < 0 || b < 0;
  }

  private spawnEnemy(kind: EnemyKind, x: number, z: number): void {
    const m = moveCircle(this.area, x, z, 0, 0, ENEMY_STATS[kind].radius);
    const e = makeEnemy(this.nextId++, kind, m.x, m.z, -1);
    e.stun = 0.4;
    this.enemies.push(e);
    this.effects.push({ id: this.nextId++, kind: 'poof', x: m.x, z: m.z, a: 0, t: 0, ttl: 0.5, r: 1 });
  }

  private burnCells(): number[] {
    const reg = this.area.def.burningRegion;
    return reg ? this.area.cellsInRegion(reg, 'f') : [];
  }

  burningCount(): number {
    return this.burnCells().filter((i) => this.area.lit.has(i)).length;
  }

  private snuffOne(): void {
    const lit = this.burnCells().filter((i) => this.area.lit.has(i));
    if (!lit.length) return;
    const i = lit[Math.floor(this.rng() * lit.length)];
    this.area.lit.delete(i);
    const c = this.area.centre(i);
    this.effects.push({ id: this.nextId++, kind: 'poof', x: c.x, z: c.z, a: 0, t: 0, ttl: 0.6, r: 1 });
  }

  // ---------- The hero ----------

  hurtHero(dmg: number, fromX: number, fromZ: number): void {
    const h = this.hero;
    if (this.down || h.invuln > 0 || h.action === 'roll' || this.dialog) return;
    h.glow = Math.max(0, h.glow - dmg);
    h.invuln = 1.1;
    const a = headingOf(h.x - fromX, h.z - fromZ);
    h.kx = Math.sin(a) * 9;
    h.kz = Math.cos(a) * 9;
    if (h.action === 'swing') h.action = 'idle';
    this.emit({ type: 'hurt' });
    if (h.glow <= 0) {
      this.down = true;
      this.focusId = null;
      this.emit({ type: 'down' });
    }
  }

  /** Brings the hero back after their light went out, at the last way in. */
  revive(): void {
    this.down = false;
    this.hero.glow = this.progress.maxGlow;
    this.hero.invuln = 1.5;
    this.dialog = null;
    this.enter(this.progress.area, this.progress.exit);
  }

  healHero(n: number): void {
    this.hero.glow = Math.min(this.progress.maxGlow, this.hero.glow + n);
  }

  /** The cell just in front of the hero. */
  private frontCell(reach = 1.3): { r: number; c: number; i: number } {
    const d = dirOf(this.hero.facing);
    const { r, c } = this.area.cellAt(this.hero.x + d.x * reach, this.hero.z + d.z * reach);
    return { r, c, i: this.area.idx(r, c) };
  }

  /** Signs, the keeper, chests and doors: things the attack button talks to. */
  private tryInteract(): boolean {
    const a = this.area;
    for (const reach of [1.2, 1.8]) {
      const f = this.frontCell(reach);
      const ch = a.charAt(f.r, f.c);
      if (ch === null) continue;
      if (ch === 's') {
        this.say(a.signs.get(f.i) ?? ['...']);
        return true;
      }
      if (ch === 'n') {
        this.say(this.keeperLines());
        this.healHero(this.progress.maxGlow);
        return true;
      }
      if (ch === 'L') {
        this.say([this.progress.beacons.some(Boolean) ? 'A beacon stone. Some of them burn again.' : 'A cold beacon stone. Three of them once lit the valley.']);
        return true;
      }
      if (ch === 'c' && !a.opened.has(f.i)) {
        this.openChest(f.i);
        return true;
      }
      if ((ch === 'D' || ch === 'W') && !a.doors.has(f.i)) {
        this.tryDoor(f.i, ch, true);
        return true;
      }
    }
    return false;
  }

  keeperLines(): string[] {
    const p = this.progress;
    const n = beaconCount(p);
    if (p.finished || n === 3) return ['The valley is bright again, Pell. Thank you.', 'Rest a while. Your light is full.'];
    if (n === 2)
      return [
        'Two beacons burn! The spire gate north of the river should open to their light now.',
        'The Gloam hides in the dark. Keep the fires of its hall burning. I have refilled your light.',
      ];
    if (n === 1)
      return [
        'One beacon burns again! Next is the Cinder Sanctum, past the east canyon.',
        'The canyon gate is worked by an old wind wheel. Your Gale Lantern might turn it. I have refilled your light.',
      ];
    if (p.tools.includes('gale'))
      return ['That lantern breathes wind! I would wager the warden of Rootdeep fears it.', 'I have refilled your light.'];
    return [
      'Pell! The Gloam swallowed our three beacons, and the dusk creeps closer every night.',
      'Rootdeep Sanctum lies in the west woods, past the river. Its beacon is the closest.',
      'Come back to me whenever your light runs low.',
    ];
  }

  private openChest(i: number): void {
    const a = this.area;
    const chest = a.chests.get(i);
    if (!chest) return;
    a.opened.add(i);
    const s = this.saved;
    const item = chest.item;
    switch (item) {
      case 'key':
        s.keys++;
        break;
      case 'seal':
        s.seal = true;
        break;
      case 'chart':
        s.chart = true;
        break;
      case 'lodestone':
        s.lodestone = true;
        break;
      case 'vessel':
        this.progress.maxGlow += 2;
        this.hero.glow = this.progress.maxGlow;
        break;
      case 'gale':
      case 'sling':
        if (!this.progress.tools.includes(item)) this.progress.tools.push(item);
        this.progress.equipped = item;
        break;
    }
    this.emit({ type: 'chest', text: item });
    this.say(ITEM_TEXT[item]);
    this.save();
  }

  private tryDoor(i: number, ch: string, speak: boolean): void {
    const a = this.area;
    const s = this.saved;
    if (ch === 'D') {
      if (s.keys > 0) {
        s.keys--;
        a.doors.add(i);
        this.emit({ type: 'door' });
        this.save();
      } else if (speak) {
        this.emit({ type: 'locked' });
        this.say(['It is locked. A sanctum key would open it.']);
      }
    } else if (ch === 'W') {
      if (s.seal) {
        a.doors.add(i);
        this.emit({ type: 'door' });
        this.save();
      } else if (speak) {
        this.emit({ type: 'locked' });
        this.say(['A great door, sealed tight. Somewhere in this sanctum is the Warden Seal that opens it.']);
      }
    }
  }

  // ---------- Focus ----------

  private targets(): { id: number; x: number; z: number }[] {
    const out = this.enemies.filter((e) => e.alive).map((e) => ({ id: e.id, x: e.x, z: e.z }));
    if (this.boss && this.boss.alive && this.boss.awake) out.push({ id: this.boss.id, x: this.boss.x, z: this.boss.z });
    return out;
  }

  focusTarget(): { id: number; x: number; z: number } | null {
    if (this.focusId === null) return null;
    return this.targets().find((t) => t.id === this.focusId) ?? null;
  }

  /** Picks what to focus on: whatever is closest to where the camera looks. */
  pickFocus(): number | null {
    const h = this.hero;
    let best: number | null = null;
    let bestScore = Infinity;
    for (const t of this.targets()) {
      const d = dist(h.x, h.z, t.x, t.z);
      if (d > 16 || !this.sameRoom(t.x, t.z)) continue;
      const off = Math.abs(angleDiff(this.camYaw, headingOf(t.x - h.x, t.z - h.z)));
      const score = d + off * 6;
      if (off < 1.3 || d < 6) {
        if (score < bestScore) {
          bestScore = score;
          best = t.id;
        }
      }
    }
    return best;
  }

  // ---------- Tools ----------

  private aimHeading(): number {
    const t = this.focusTarget();
    return t ? headingOf(t.x - this.hero.x, t.z - this.hero.z) : this.hero.facing;
  }

  private useTool(tool: ToolId): void {
    const h = this.hero;
    if (h.itemCool > 0) return;
    h.action = 'item';
    h.actionT = 0;
    h.animT = 0;
    const aim = this.aimHeading();
    h.facing = aim;
    if (tool === 'gale') {
      h.itemCool = 0.8;
      this.gust(aim);
    } else {
      h.itemCool = 0.45;
      const d = dirOf(aim);
      this.projectiles.push({
        id: this.nextId++,
        owner: 'hero',
        kind: 'ember',
        x: h.x + d.x * 0.7,
        z: h.z + d.z * 0.7,
        vx: d.x * EMBER_SPEED,
        vz: d.z * EMBER_SPEED,
        ttl: 1.3,
        dmg: 1,
        homing: false,
      });
      this.emit({ type: 'sling' });
    }
  }

  /** Sends a gust along heading `aim`: pushes the first block or wheel it meets. */
  gust(aim: number): void {
    const h = this.hero;
    const a = this.area;
    const d = dirOf(aim);
    this.effects.push({ id: this.nextId++, kind: 'gust', x: h.x, z: h.z, a: aim, t: 0, ttl: 0.5, r: 0 });
    this.emit({ type: 'gust' });
    // Tiles along the way.
    let reach = GUST_REACH;
    for (let s = 0.5; s <= GUST_REACH; s += 0.25) {
      const { r, c } = a.cellAt(h.x + d.x * s, h.z + d.z * s);
      if (!a.tall(r, c)) continue;
      reach = s;
      const i = a.idx(r, c);
      const ch = a.charAt(r, c);
      if (a.blocks.has(i)) {
        // Push along whichever grid direction is closest to the gust.
        const [dr, dc] = Math.abs(d.x) > Math.abs(d.z) ? [0, Math.sign(d.x)] : [Math.sign(d.z), 0];
        this.pushBlock(i, dr, dc);
      } else if (ch === 'w' && !a.spun.has(i)) {
        a.spun.add(i);
        this.emit({ type: 'wheel' });
      }
      break;
    }
    // Enemies in a cone.
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const ed = dist(h.x, h.z, e.x, e.z);
      if (ed > Math.min(8, reach + 0.5)) continue;
      if (Math.abs(angleDiff(aim, headingOf(e.x - h.x, e.z - h.z))) > 0.6) continue;
      e.vx = d.x * 11;
      e.vz = d.z * 11;
      e.stun = Math.max(e.stun, 1.4);
      if (e.kind === 'thornback') e.open = 2.8;
    }
    const b = this.boss;
    if (b && b.alive && b.awake) {
      const bd = dist(h.x, h.z, b.x, b.z);
      if (bd < Math.min(10, reach + b.radius) && Math.abs(angleDiff(aim, headingOf(b.x - h.x, b.z - h.z))) < 0.7) {
        bossGust(b, this.ctx);
      }
    }
  }

  /** Slides a block one cell. Returns true if it moved. */
  pushBlock(i: number, dr: number, dc: number): boolean {
    const a = this.area;
    const { r, c } = a.cellOf(i);
    // A block that has found its plate stays put.
    if (a.charAt(r, c) === 'p') return false;
    if (!a.blockCanEnter(r + dr, c + dc)) return false;
    // Keep blocks from landing on anyone standing there.
    const dest = a.centre(a.idx(r + dr, c + dc));
    if (dist(dest.x, dest.z, this.hero.x, this.hero.z) < CELL / 2 + HERO_RADIUS - 0.1) return false;
    a.blocks.delete(i);
    a.blocks.add(a.idx(r + dr, c + dc));
    this.emit({ type: 'push' });
    return true;
  }

  toggleCrystal(): void {
    if (this.crystalCool > 0) return;
    this.crystalCool = 0.4;
    const a = this.area;
    a.crystal = a.crystal === 0 ? 1 : 0;
    this.emit({ type: 'crystal' });
    // Anyone caught by a rising pillar is nudged out of it.
    const m = moveCircle(a, this.hero.x, this.hero.z, 0, 0, HERO_RADIUS);
    this.hero.x = m.x;
    this.hero.z = m.z;
    this.save();
  }

  lightBrazier(i: number): void {
    const a = this.area;
    if (a.lit.has(i)) return;
    const reg = a.def.burningRegion;
    a.lit.set(i, reg && a.inRegion(i, reg) ? 15 : Infinity);
    this.emit({ type: 'light' });
  }

  // ---------- The frame ----------

  update(dt: number, input: InputFrame): void {
    dt = Math.min(dt, 1 / 20);
    this.areaTime += dt;
    if (this.area.def.kind === 'overworld') this.clock = (this.clock + dt) % 360;

    if (this.fade > 0 || this.pendingExit !== null) {
      this.updateFade(dt);
      return;
    }
    if (this.dialog) {
      if (input.attack || input.roll || input.item) this.advanceDialog();
      return;
    }
    if (this.down) return;
    this.progress.time += dt;
    this.crystalCool = Math.max(0, this.crystalCool - dt);

    this.updateCamera(dt, input);
    this.updateHero(dt, input);
    for (const e of this.enemies) updateEnemy(e, this.ctx, dt);
    this.updateBossState(dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.updateEffects(dt);
    this.updateBraziers(dt);
    this.checkGroups();
    this.cleanupDead();
    this.markRoom();
    this.checkExits();
  }

  advanceDialog(): void {
    const d = this.dialog;
    if (!d) return;
    d.page++;
    if (d.page < d.pages.length) return;
    this.dialog = null;
    if (d.then === 'warp-home') {
      const def = this.area.def;
      this.pendingExit = -1;
      this.fade = 0.0001;
      this.warpTo = def.exits[0];
    } else if (d.then === 'ending') {
      this.emit({ type: 'ending' });
    }
  }

  private warpTo: { to: AreaId; exit: number } | null = null;

  private updateFade(dt: number): void {
    if (this.pendingExit !== null) {
      this.fade = Math.min(1, this.fade + dt * 3);
      if (this.fade >= 1) {
        let target: { to: AreaId; exit: number } | null = this.warpTo;
        if (!target && this.pendingExit >= 0) target = this.area.def.exits[this.pendingExit] ?? null;
        this.pendingExit = null;
        this.warpTo = null;
        if (target) this.enter(target.to, target.exit);
      }
    } else {
      this.fade = Math.max(0, this.fade - dt * 3);
    }
  }

  private updateCamera(dt: number, input: InputFrame): void {
    const h = this.hero;
    const t = this.focusTarget();
    if (this.focusId !== null && !t) {
      this.focusId = null;
      this.emit({ type: 'unfocus' });
    }
    if (input.turn !== 0) {
      this.camYaw += input.turn;
      this.camIdle = 0;
    } else {
      this.camIdle += dt;
    }
    if (t) {
      this.camYaw = turnToward(this.camYaw, headingOf(t.x - h.x, t.z - h.z), dt * 5);
    } else if (this.camIdle > 1.2 && h.moving && h.action !== 'roll') {
      // Swing gently round behind the hero while they run.
      const diff = Math.abs(angleDiff(this.camYaw, h.facing));
      if (diff < 2.4) this.camYaw = turnToward(this.camYaw, h.facing, dt * 1.1 * (diff / 2.4));
    }
  }

  private updateHero(dt: number, input: InputFrame): void {
    const h = this.hero;
    const a = this.area;
    h.invuln = Math.max(0, h.invuln - dt);
    h.itemCool = Math.max(0, h.itemCool - dt);
    h.animT += dt;

    // Focus on and off.
    if (input.focus) {
      if (this.focusId !== null) {
        this.focusId = null;
        this.emit({ type: 'unfocus' });
      } else {
        const id = this.pickFocus();
        if (id !== null) {
          this.focusId = id;
          this.emit({ type: 'focus' });
        } else {
          // Nothing to focus on: snap the camera behind the hero.
          this.camYaw = h.facing;
        }
      }
    }
    if (input.swap && this.progress.tools.length > 1) {
      const i = this.progress.tools.indexOf(this.progress.equipped ?? this.progress.tools[0]);
      this.progress.equipped = this.progress.tools[(i + 1) % this.progress.tools.length];
      this.emit({ type: 'toast', text: this.progress.equipped === 'gale' ? 'Gale Lantern' : 'Ember Sling' });
    }

    // Which way the stick points, in the world.
    const f = dirOf(this.camYaw);
    let mx = f.x * input.moveY - f.z * input.moveX;
    let mz = f.z * input.moveY + f.x * input.moveX;
    const mag = Math.min(1, Math.hypot(mx, mz));
    if (mag > 0.01) {
      const n = Math.hypot(mx, mz);
      mx = (mx / n) * mag;
      mz = (mz / n) * mag;
    }
    const target = this.focusTarget();

    // Start actions.
    if (h.action === 'idle' || (h.action === 'item' && h.actionT > 0.2)) {
      if (input.attack && !this.tryInteract()) {
        h.action = 'swing';
        h.actionT = 0;
        h.animT = 0;
        h.struck.clear();
        if (target) h.facing = headingOf(target.x - h.x, target.z - h.z);
        else if (mag > 0.2) h.facing = headingOf(mx, mz);
        this.emit({ type: 'swing' });
      } else if (input.roll) {
        h.action = 'roll';
        h.actionT = 0;
        const rd = mag > 0.2 ? { x: mx / mag, z: mz / mag } : dirOf(h.facing);
        h.rollX = rd.x;
        h.rollZ = rd.z;
        if (!target) h.facing = headingOf(rd.x, rd.z);
        this.emit({ type: 'roll' });
      } else if (input.item && this.progress.equipped) {
        this.useTool(this.progress.equipped);
      }
    }

    // Movement.
    let vx: number;
    let vz: number;
    h.actionT += dt;
    if (h.action === 'roll') {
      vx = h.rollX * ROLL_SPEED;
      vz = h.rollZ * ROLL_SPEED;
      if (h.actionT >= ROLL_TIME) h.action = 'idle';
    } else {
      const slow = h.action === 'swing' ? 0.25 : h.action === 'item' ? 0.4 : target ? 0.85 : 1;
      vx = mx * WALK_SPEED * slow;
      vz = mz * WALK_SPEED * slow;
      if (target) h.facing = turnToward(h.facing, headingOf(target.x - h.x, target.z - h.z), dt * 12);
      else if (mag > 0.15 && h.action === 'idle') h.facing = turnToward(h.facing, headingOf(mx, mz), dt * 14);
      if (h.action === 'swing') {
        this.swingHits();
        if (h.actionT >= SWING_TIME) h.action = 'idle';
      } else if (h.action === 'item' && h.actionT >= 0.3) {
        h.action = 'idle';
      }
    }
    h.moving = Math.hypot(vx, vz) > 0.5;
    vx += h.kx;
    vz += h.kz;
    const decay = Math.exp(-dt * 9);
    h.kx *= decay;
    h.kz *= decay;

    const before = { x: h.x, z: h.z };
    let m = moveCircle(a, h.x, h.z, vx * dt, vz * dt, HERO_RADIUS);
    // Keep out of the boss's body.
    const b = this.boss;
    if (b && bossSolid(b)) {
      const d = dist(m.x, m.z, b.x, b.z);
      const min = b.radius + HERO_RADIUS;
      if (d < min && d > 1e-4) {
        const push = min - d;
        m = moveCircle(a, m.x, m.z, ((m.x - b.x) / d) * push, ((m.z - b.z) / d) * push, HERO_RADIUS);
      }
    }
    h.x = m.x;
    h.z = m.z;

    // Leaning into a block slides it; leaning into a locked door tries a key.
    if (h.action === 'idle' && mag > 0.6 && m.bumped) {
      const fc = this.frontCell(0.9);
      const ch = a.charAt(fc.r, fc.c);
      const moved = dist(before.x, before.z, h.x, h.z) / dt;
      if (moved < 2.5 && (a.blocks.has(fc.i) || ch === 'D' || ch === 'W')) {
        if (h.pushCell !== fc.i) {
          h.pushCell = fc.i;
          h.pushT = 0;
        }
        h.pushT += dt;
        if (h.pushT > 0.35) {
          h.pushT = 0;
          if (a.blocks.has(fc.i)) {
            const d = dirOf(h.facing);
            const [dr, dc] = Math.abs(d.x) > Math.abs(d.z) ? [0, Math.sign(d.x)] : [Math.sign(d.z), 0];
            this.pushBlock(fc.i, dr, dc);
          } else if (ch) {
            this.tryDoor(fc.i, ch, false);
          }
        }
      } else {
        h.pushT = 0;
      }
    } else {
      h.pushT = 0;
    }
  }

  private swingHits(): void {
    const h = this.hero;
    if (h.actionT < 0.05 || h.actionT > 0.22) return;
    const inArc = (x: number, z: number, extra: number) => {
      const d = dist(h.x, h.z, x, z);
      if (d > SWORD_REACH + extra) return false;
      return d < extra + 0.6 || Math.abs(angleDiff(h.facing, headingOf(x - h.x, z - h.z))) < 1.35;
    };
    for (const e of this.enemies) {
      if (!e.alive || h.struck.has(e.id)) continue;
      if (e.kind === 'duskwing' && e.y > 2.2) continue;
      if (!inArc(e.x, e.z, e.radius)) continue;
      h.struck.add(e.id);
      if (shieldBlocks(e, h.x, h.z)) {
        this.emit({ type: 'clang' });
        this.effects.push({ id: this.nextId++, kind: 'clang', x: e.x, z: e.z, a: 0, t: 0, ttl: 0.3, r: 0.6 });
        const a = headingOf(h.x - e.x, h.z - e.z);
        h.kx = Math.sin(a) * 6;
        h.kz = Math.cos(a) * 6;
        continue;
      }
      this.emit({ type: 'hit' });
      if (hurtEnemy(e, 1, h.x, h.z)) this.onEnemyDefeated(e);
    }
    const b = this.boss;
    if (b && b.alive && b.awake && !h.struck.has(b.id) && inArc(b.x, b.z, b.radius)) {
      h.struck.add(b.id);
      const res = bossSword(b, this.ctx);
      if (res === 'hit') this.emit({ type: 'hit' });
      else if (res === 'clang') {
        this.emit({ type: 'clang' });
        this.effects.push({ id: this.nextId++, kind: 'clang', x: b.x, z: b.z, a: 0, t: 0, ttl: 0.3, r: 0.8 });
      }
      if (!b.alive) this.onBossDefeated(b);
    }
    // A crystal within reach.
    if (!h.struck.has(-1)) {
      for (const reach of [1.2, 2.0]) {
        const f = this.frontCell(reach);
        if (this.area.charAt(f.r, f.c) === 'x') {
          h.struck.add(-1);
          this.toggleCrystal();
          break;
        }
      }
    }
  }

  private onEnemyDefeated(e: Enemy): void {
    this.emit({ type: 'defeat' });
    this.effects.push({ id: this.nextId++, kind: 'poof', x: e.x, z: e.z, a: 0, t: 0, ttl: 0.5, r: 1 });
    if (e.spawn >= 0) this.area.beaten.add(e.spawn);
    if (this.rng() < 0.35) this.pickups.push({ id: this.nextId++, kind: 'mote', x: e.x, z: e.z, t: 0 });
    if (this.focusId === e.id) {
      this.focusId = null;
      this.emit({ type: 'unfocus' });
    }
  }

  private onBossDefeated(b: Boss): void {
    this.saved.bossBeaten = true;
    this.focusId = null;
    for (const e of this.enemies) e.alive = false;
    this.projectiles = [];
    this.emit({ type: 'boss-defeat', text: BOSS_NAMES[b.kind] });
    this.effects.push({ id: this.nextId++, kind: 'poof', x: b.x, z: b.z, a: 0, t: 0, ttl: 1.2, r: 3 });
    const c = this.area.centre(this.area.bossCell);
    this.pickups.push({ id: this.nextId++, kind: 'beacon', x: c.x, z: c.z, t: 0 });
    this.save();
  }

  private updateBossState(dt: number): void {
    const b = this.boss;
    if (!b) return;
    b.hurt = Math.max(0, b.hurt - (b.awake ? 0 : dt));
    if (!b.awake && b.alive) {
      const room = this.area.roomOf[this.area.bossCell];
      if (this.roomAt(this.hero.x, this.hero.z) === room) {
        b.awake = true;
        if (!this.bossAnnounced) {
          this.bossAnnounced = true;
          this.emit({ type: 'boss-start', text: BOSS_NAMES[b.kind] });
        }
      }
    }
    updateBoss(b, this.ctx, dt);
  }

  private updateProjectiles(dt: number): void {
    const a = this.area;
    const h = this.hero;
    for (const p of this.projectiles) {
      p.ttl -= dt;
      if (p.homing && p.owner === 'foe') {
        const want = headingOf(h.x - p.x, h.z - p.z);
        const cur = headingOf(p.vx, p.vz);
        const sp = Math.hypot(p.vx, p.vz);
        const nh = turnToward(cur, want, dt * 1.4);
        p.vx = Math.sin(nh) * sp;
        p.vz = Math.cos(nh) * sp;
      }
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      const { r, c } = a.cellAt(p.x, p.z);
      const ch = a.charAt(r, c);
      const i = a.idx(r, c);
      if (p.owner === 'hero') {
        if (ch === 'x') {
          this.toggleCrystal();
          p.ttl = 0;
        } else if (ch === 'f') {
          this.lightBrazier(i);
          p.ttl = 0;
        }
      }
      if (p.ttl > 0 && a.tall(r, c)) {
        p.ttl = 0;
        this.effects.push({ id: this.nextId++, kind: 'spark', x: p.x, z: p.z, a: 0, t: 0, ttl: 0.3, r: 0.4 });
      }
      if (p.ttl <= 0) continue;
      if (p.owner === 'foe') {
        if (dist(p.x, p.z, h.x, h.z) < 0.6) {
          this.hurtHero(p.dmg, p.x - p.vx, p.z - p.vz);
          p.ttl = 0;
        }
      } else {
        for (const e of this.enemies) {
          if (!e.alive || dist(p.x, p.z, e.x, e.z) > e.radius + 0.3) continue;
          p.ttl = 0;
          this.emit({ type: 'hit' });
          if (hurtEnemy(e, p.dmg, p.x - p.vx, p.z - p.vz, 4)) this.onEnemyDefeated(e);
          break;
        }
        const b = this.boss;
        if (p.ttl > 0 && b && b.alive && b.awake && dist(p.x, p.z, b.x, b.z) < b.radius + 0.3) {
          const res = bossEmber(b, this.ctx);
          if (res !== 'none') {
            p.ttl = 0;
            this.emit({ type: res === 'hit' ? 'hit' : 'clang' });
            if (!b.alive) this.onBossDefeated(b);
          }
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.ttl > 0);
  }

  private updatePickups(dt: number): void {
    const h = this.hero;
    for (const p of this.pickups) {
      p.t += dt;
      const d = dist(p.x, p.z, h.x, h.z);
      if (p.kind === 'mote' && d < 2.5 && d > 0.01) {
        p.x += ((h.x - p.x) / d) * dt * 6;
        p.z += ((h.z - p.z) / d) * dt * 6;
      }
      if (d < 0.9) {
        if (p.kind === 'mote') {
          this.healHero(2);
          this.emit({ type: 'pickup' });
          p.t = -1;
        } else if (p.kind === 'beacon') {
          p.t = -1;
          this.lightBeacon();
        }
      }
      if (p.kind === 'mote' && p.t > 12) p.t = -1;
    }
    this.pickups = this.pickups.filter((p) => p.t >= 0);
  }

  private lightBeacon(): void {
    const n = this.area.def.beacon;
    if (n === undefined) return;
    this.progress.beacons[n] = true;
    this.progress.maxGlow += n === 2 ? 0 : 2;
    this.hero.glow = this.progress.maxGlow;
    this.emit({ type: 'beacon' });
    if (n === 2) {
      this.progress.finished = true;
      this.save();
      this.say(BEACON_TEXT[2], 'ending');
    } else {
      this.save();
      this.say(BEACON_TEXT[n], 'warp-home');
    }
  }

  private updateEffects(dt: number): void {
    for (const e of this.effects) e.t += dt;
    this.effects = this.effects.filter((e) => e.t < e.ttl);
  }

  private updateBraziers(dt: number): void {
    for (const [i, t] of this.area.lit) {
      if (t === Infinity) continue;
      const left = t - dt;
      if (left <= 0) this.area.lit.delete(i);
      else this.area.lit.set(i, left);
    }
  }

  /** Checks every unsolved puzzle group in the area. */
  checkGroups(): void {
    const a = this.area;
    for (const [k, g] of Object.entries(a.def.groups)) {
      const n = Number(k);
      if (!g || a.solved.has(n)) continue;
      let done = false;
      const reg = g.region;
      switch (g.kind) {
        case 'clear': {
          const inRoom = a.spawns.filter((s) => reg && a.inRegion(s.cell, reg));
          done = inRoom.length > 0 && inRoom.every((s) => a.beaten.has(s.cell));
          break;
        }
        case 'plates': {
          const plates = reg ? a.cellsInRegion(reg, 'p') : [];
          done = plates.length > 0 && plates.every((i) => a.blocks.has(i));
          break;
        }
        case 'braziers': {
          const fires = reg ? a.cellsInRegion(reg, 'f') : [];
          done = fires.length > 0 && fires.every((i) => a.lit.has(i));
          if (done) for (const i of fires) a.lit.set(i, Infinity);
          break;
        }
        case 'wheels': {
          const wheels = reg ? a.cellsInRegion(reg, 'w') : [];
          done = wheels.length > 0 && wheels.every((i) => a.spun.has(i));
          break;
        }
        case 'beacons':
          done = beaconCount(this.progress) >= (g.count ?? 3);
          break;
      }
      if (done) {
        a.solved.add(n);
        // Wheels keep turning once their gate is open.
        if (g.kind === 'wheels' && reg) for (const i of a.cellsInRegion(reg, 'w')) a.spun.add(i);
        this.emit({ type: 'solve', text: this.areaTime < 0.1 ? undefined : g.solved });
        this.save();
      }
    }
  }

  private cleanupDead(): void {
    if (this.enemies.length > 24 || this.enemies.some((e) => !e.alive)) {
      this.enemies = this.enemies.filter((e) => e.alive);
    }
  }

  private checkExits(): void {
    const a = this.area;
    const { r, c } = a.cellAt(this.hero.x, this.hero.z);
    if (a.charAt(r, c) !== 'e') return;
    const i = a.idx(r, c);
    const n = a.exits.findIndex((e) => e.cell === i);
    if (n < 0 || !a.def.exits[n]) return;
    this.pendingExit = n;
    this.fade = 0.0001;
  }

  // ---------- Read-outs for the screen ----------

  get keys(): number {
    return this.saved.keys;
  }

  bossVeiled(): boolean {
    return this.boss ? veiled(this.boss, this.ctx) : false;
  }

  /** A 0..1 daylight level for the valley's sky. */
  get daylight(): number {
    if (this.area.def.kind !== 'overworld') return 0.5;
    const t = this.clock / 360;
    const lit = beaconCount(this.progress);
    const base = 0.5 + 0.5 * Math.cos((t - 0.25) * Math.PI * 2);
    return clamp(0.25 + base * 0.6 + lit * 0.05, 0.2, 1);
  }
}
