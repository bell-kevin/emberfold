// Draws the game with three.js. The game rules know nothing about this file:
// each frame the view reads the game's state and moves its models to match.

import * as THREE from 'three';
import type { Game } from '../game/game.ts';
import type { AreaState } from '../game/area.ts';
import { CELL, groupDigit } from '../game/tiles.ts';
import { eyeOpen } from '../game/bosses.ts';
import type { Theme } from '../game/types.ts';
import { SWORD_REST, SWORD_SWING, blobShadow, bossModel, enemyModel, heroModel, keeperModel, mat, ownMat } from './models.ts';
import type { BossModel, CreatureModel, HeroModel } from './models.ts';

interface Palette {
  ground: number;
  path: number;
  wall: number;
  wallTop: number;
  liquid: number;
  liquidGlow: number;
  fog: number;
  sky: number;
  hemiSky: number;
  hemiGround: number;
  sun: number;
  fogNear: number;
  fogFar: number;
}

const PALETTES: Record<Theme, Palette> = {
  valley: {
    ground: 0x6c9e4c,
    path: 0xc8ae7c,
    wall: 0x8b8173,
    wallTop: 0x9c9384,
    liquid: 0x3c8fd2,
    liquidGlow: 0x0a2440,
    fog: 0xa8d4ef,
    sky: 0xa8d4ef,
    hemiSky: 0xdff0ff,
    hemiGround: 0x5a6a3a,
    sun: 0xfff1d6,
    fogNear: 30,
    fogFar: 80,
  },
  grove: {
    ground: 0x56684a,
    path: 0x6a7a58,
    wall: 0x45543c,
    wallTop: 0x5d7448,
    liquid: 0x2f6e7a,
    liquidGlow: 0x06202a,
    fog: 0x1b2618,
    sky: 0x1b2618,
    hemiSky: 0xc8e0b0,
    hemiGround: 0x2a3322,
    sun: 0xe8f0d0,
    fogNear: 16,
    fogFar: 46,
  },
  ember: {
    ground: 0x5c4034,
    path: 0x6a4a3a,
    wall: 0x40261f,
    wallTop: 0x5a3328,
    liquid: 0xff6a1a,
    liquidGlow: 0xff4a00,
    fog: 0x2a120c,
    sky: 0x2a120c,
    hemiSky: 0xffd2b0,
    hemiGround: 0x3a1a10,
    sun: 0xffd9b8,
    fogNear: 16,
    fogFar: 46,
  },
  spire: {
    ground: 0x433b58,
    path: 0x4d4566,
    wall: 0x2c2640,
    wallTop: 0x3e3558,
    liquid: 0x22385a,
    liquidGlow: 0x0a1428,
    fog: 0x120e1c,
    sky: 0x120e1c,
    hemiSky: 0xc8c0f0,
    hemiGround: 0x1c1628,
    sun: 0xd8d0ff,
    fogNear: 14,
    fogFar: 42,
  },
};

function hash(i: number): number {
  let x = (i * 2654435761) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}

function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}

interface TileObj {
  obj: THREE.Object3D;
  update: (game: Game, t: number, dt: number) => void;
}

export interface ViewOptions {
  lowPower: boolean;
}

/** The parts of three.js's WebGL renderer the view uses (tests pass a stand-in). */
export interface RendererLike {
  setPixelRatio(r: number): void;
  setSize(w: number, h: number, updateStyle?: boolean): void;
  render(scene: THREE.Scene, camera: THREE.Camera): void;
  dispose(): void;
}

export class View {
  readonly renderer: RendererLike;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);
  private hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.2);
  private sun = new THREE.DirectionalLight(0xffffff, 1.6);
  private areaRoot = new THREE.Group();
  private areaId = '';
  private tiles: TileObj[] = [];
  private liquidMat: THREE.MeshLambertMaterial | null = null;
  private hero: HeroModel;
  private enemies = new Map<number, CreatureModel>();
  private boss: BossModel | null = null;
  private bossId = -1;
  private things = new Map<number, THREE.Object3D>();
  private blocks: { mesh: THREE.Mesh; cell: number; x: number; z: number }[] = [];
  private focusMark: THREE.Mesh;
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private camReady = false;
  private time = 0;
  private palette: Palette = PALETTES.valley;

  constructor(canvas: HTMLCanvasElement | null, opts: ViewOptions, renderer?: RendererLike) {
    if (renderer || !canvas) {
      this.renderer = renderer!;
    } else {
      const gl = new THREE.WebGLRenderer({ canvas, antialias: !opts.lowPower, powerPreference: 'high-performance' });
      gl.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer = gl;
    }
    const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
    this.renderer.setPixelRatio(Math.min(dpr, opts.lowPower ? 1.25 : 2));
    this.scene.add(this.hemi, this.sun, this.sun.target, this.areaRoot);
    this.sun.position.set(20, 40, 10);
    this.hero = heroModel();
    this.scene.add(this.hero.root);
    this.focusMark = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 4), mat(0xffcf4a, 0xffa000));
    this.focusMark.rotation.x = Math.PI;
    this.focusMark.visible = false;
    this.scene.add(this.focusMark);
  }

  resize(w: number, h: number): void {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    // Phones held upright see less to the sides, so widen the view a little.
    this.camera.fov = this.camera.aspect < 0.8 ? 68 : 55;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.renderer.dispose();
  }

  // ---------- Building an area ----------

  private build(game: Game): void {
    const a = game.area;
    this.areaId = a.def.id;
    this.areaRoot.clear();
    this.tiles = [];
    this.blocks = [];
    for (const m of this.enemies.values()) this.scene.remove(m.root);
    this.enemies.clear();
    if (this.boss) this.scene.remove(this.boss.root);
    this.boss = null;
    this.bossId = -1;
    for (const o of this.things.values()) this.scene.remove(o);
    this.things.clear();
    this.camReady = false;

    const p = (this.palette = PALETTES[a.def.theme]);
    this.scene.background = new THREE.Color(p.sky);
    this.scene.fog = new THREE.Fog(p.fog, p.fogNear, p.fogFar);
    this.hemi.color.set(p.hemiSky);
    this.hemi.groundColor.set(p.hemiGround);
    this.sun.color.set(p.sun);

    this.buildGround(a);
    this.buildWalls(a);
    this.buildTiles(game);
  }

  private buildGround(a: AreaState): void {
    const p = this.palette;
    const pos: number[] = [];
    const col: number[] = [];
    const lpos: number[] = [];
    const c1 = new THREE.Color();
    const quad = (out: number[], x: number, z: number, y: number) => {
      const x1 = x + CELL;
      const z1 = z + CELL;
      out.push(x, y, z, x, y, z1, x1, y, z, x1, y, z, x, y, z1, x1, y, z1);
    };
    for (let r = 0; r < a.rows; r++) {
      for (let c = 0; c < a.cols; c++) {
        const ch = a.charAt(r, c)!;
        const i = a.idx(r, c);
        const x = c * CELL;
        const z = r * CELL;
        const g = a.groupOf(ch);
        const liquid = ch === '~' || ch === '%' || (g?.style === 'bridge');
        if (liquid) {
          quad(lpos, x, z, -0.35);
          continue;
        }
        if (ch === '#' || ch === '^') continue;
        quad(pos, x, z, 0);
        const base = ch === ',' || ch === 'e' ? p.path : p.ground;
        c1.set(base);
        const j = 0.9 + hash(i) * 0.18;
        c1.multiplyScalar(j);
        for (let k = 0; k < 6; k++) col.push(c1.r, c1.g, c1.b);
      }
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    gg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    gg.computeVertexNormals();
    const ground = new THREE.Mesh(gg, new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.areaRoot.add(ground);
    if (lpos.length) {
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(lpos, 3));
      lg.computeVertexNormals();
      this.liquidMat = new THREE.MeshLambertMaterial({ color: p.liquid, emissive: p.liquidGlow });
      this.areaRoot.add(new THREE.Mesh(lg, this.liquidMat));
      // A darker bed beneath the surface, seen at the edges.
      const bed = new THREE.Mesh(lg, mat(0x101018));
      bed.position.y = -0.9;
      this.areaRoot.add(bed);
    } else {
      this.liquidMat = null;
    }
  }

  private buildWalls(a: AreaState): void {
    const p = this.palette;
    const isWall = (ch: string | null) => ch === null || ch === '#' || ch === '^';
    const cells: { r: number; c: number; ch: string }[] = [];
    for (let r = 0; r < a.rows; r++) {
      for (let c = 0; c < a.cols; c++) {
        const ch = a.charAt(r, c)!;
        if (!isWall(ch)) continue;
        let edge = false;
        for (let dr = -1; dr <= 1 && !edge; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const n = a.charAt(r + dr, c + dc);
            if (n !== null && !isWall(n)) {
              edge = true;
              break;
            }
          }
        }
        if (edge) cells.push({ r, c, ch });
      }
    }
    const valley = a.def.theme === 'valley';
    const geo = new THREE.BoxGeometry(CELL, 1, CELL);
    geo.translate(0, 0.5, 0);
    const m = new THREE.MeshLambertMaterial({ flatShading: true });
    const inst = new THREE.InstancedMesh(geo, m, cells.length);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    cells.forEach((w, k) => {
      const h = hash(a.idx(w.r, w.c));
      let height = 3.2;
      if (valley && w.ch === '^') height = 2.4 + h * 2.6;
      if (valley && w.ch === '#') height = 2.2;
      dummy.position.set(w.c * CELL + CELL / 2, 0, w.r * CELL + CELL / 2);
      dummy.scale.set(1, height, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(k, dummy.matrix);
      color.set(valley && w.ch === '#' ? 0xd8c8a4 : p.wall).multiplyScalar(0.88 + h * 0.2);
      inst.setColorAt(k, color);
    });
    this.areaRoot.add(inst);
    // Roofs for the village houses: one over the middle of each 3 by 3 house.
    if (valley) {
      for (let r = 1; r < a.rows - 1; r++) {
        for (let c = 1; c < a.cols - 1; c++) {
          let all = true;
          for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (a.charAt(r + dr, c + dc) !== '#') all = false;
          if (!all) continue;
          const roof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.4, 4), mat(0xa4482e));
          roof.position.set(c * CELL + CELL / 2, 2.2 + 1.2, r * CELL + CELL / 2);
          roof.rotation.y = Math.PI / 4;
          this.areaRoot.add(roof);
          const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.2, 0.5), mat(0x6a5a4a));
          chimney.position.set(c * CELL + 2.4, 4.2, r * CELL + 0.6);
          this.areaRoot.add(chimney);
        }
      }
    }
    // Trees, all in two instanced meshes.
    const trees: { x: number; z: number; h: number }[] = [];
    for (let r = 0; r < a.rows; r++) {
      for (let c = 0; c < a.cols; c++) {
        if (a.charAt(r, c) === 'T') trees.push({ x: c * CELL + CELL / 2, z: r * CELL + CELL / 2, h: hash(a.idx(r, c)) });
      }
    }
    if (trees.length) {
      const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 1.6, 6);
      trunkGeo.translate(0, 0.8, 0);
      const crownGeo = new THREE.IcosahedronGeometry(1.25, 0);
      crownGeo.translate(0, 2.5, 0);
      const trunks = new THREE.InstancedMesh(trunkGeo, mat(0x6b4a2f), trees.length);
      const crowns = new THREE.InstancedMesh(crownGeo, new THREE.MeshLambertMaterial({ flatShading: true }), trees.length);
      const tint = a.def.theme === 'valley' ? 0x3f7a36 : a.def.theme === 'grove' ? 0x2f5a2e : 0x4a3a5a;
      trees.forEach((t, k) => {
        const s = 0.85 + t.h * 0.4;
        dummy.position.set(t.x, 0, t.z);
        dummy.scale.set(s, s, s);
        dummy.rotation.y = t.h * 6;
        dummy.updateMatrix();
        trunks.setMatrixAt(k, dummy.matrix);
        crowns.setMatrixAt(k, dummy.matrix);
        color.set(tint).multiplyScalar(0.85 + t.h * 0.35);
        crowns.setColorAt(k, color);
      });
      this.areaRoot.add(trunks, crowns);
    }
  }

  private buildTiles(game: Game): void {
    const a = game.area;
    let beaconN = 0;
    for (let r = 0; r < a.rows; r++) {
      for (let c = 0; c < a.cols; c++) {
        const ch = a.charAt(r, c)!;
        const i = a.idx(r, c);
        const x = c * CELL + CELL / 2;
        const z = r * CELL + CELL / 2;
        const t = this.makeTile(game, ch, i, x, z, r, c, ch === 'L' ? beaconN++ : 0);
        if (t) {
          t.obj.position.x += x;
          t.obj.position.z += z;
          this.areaRoot.add(t.obj);
          this.tiles.push(t);
        }
      }
    }
    for (const cell of a.blocks) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(CELL * 0.92, 1.6, CELL * 0.92), mat(a.def.theme === 'grove' ? 0x6f8a5a : a.def.theme === 'ember' ? 0x8a5a44 : 0x6a6080));
      const c = a.centre(cell);
      mesh.position.set(c.x, 0.8, c.z);
      // A carved ring so blocks read as things to push.
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.07, 4, 12), mat(0xe8d8a0, 0x403010));
      ring.position.set(0, 0, CELL * 0.47);
      mesh.add(ring);
      const ring2 = ring.clone();
      ring2.position.set(0, 0, -CELL * 0.47);
      mesh.add(ring2);
      this.scene.add(mesh);
      this.things.set(-1000 - this.blocks.length, mesh);
      this.blocks.push({ mesh, cell, x: c.x, z: c.z });
    }
  }

  private makeTile(game: Game, ch: string, i: number, _x: number, _z: number, r: number, c: number, beaconN: number): TileObj | null {
    const a = game.area;
    const p = this.palette;
    const g = new THREE.Group();
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      g.add(o);
      return o;
    };
    const digit = groupDigit(ch);
    if (ch === 'D' || ch === 'W') {
      const great = ch === 'W';
      const door = new THREE.Group();
      const slab = new THREE.Mesh(new THREE.BoxGeometry(CELL, 3.2, CELL * 0.5), mat(great ? 0x5a3a6a : 0x6a4a2a));
      slab.position.y = 1.6;
      door.add(slab);
      const emblem = new THREE.Mesh(great ? new THREE.OctahedronGeometry(0.45) : new THREE.TorusGeometry(0.3, 0.08, 4, 10), mat(great ? 0xffcf4a : 0xd8c080, great ? 0x805000 : 0x302000));
      emblem.position.set(0, 1.7, CELL * 0.26);
      door.add(emblem);
      const emblem2 = emblem.clone();
      emblem2.position.z = -CELL * 0.26;
      door.add(emblem2);
      // Doors in a wall that runs north-south turn to fit.
      if (a.charAt(r - 1, c) === '#' && a.charAt(r + 1, c) === '#') door.rotation.y = Math.PI / 2;
      g.add(door);
      return {
        obj: g,
        update: (game) => {
          const open = game.area.doors.has(i);
          door.position.y = lerp(door.position.y, open ? -3.3 : 0, 0.12);
          door.visible = door.position.y > -3.2;
        },
      };
    }
    if (digit !== null) {
      const grp = a.def.groups[digit];
      if (grp?.style === 'bridge') {
        const slab = add(new THREE.BoxGeometry(CELL, 0.5, CELL), mat(a.def.theme === 'ember' ? 0x3a2a24 : 0x7a7a6a), 0, -1.2, 0);
        return {
          obj: g,
          update: (game) => {
            slab.position.y = lerp(slab.position.y, game.area.solved.has(digit) ? -0.25 : -1.2, 0.06);
          },
        };
      }
      const bars = new THREE.Group();
      const barM = mat(a.def.theme === 'valley' ? 0x6a5a48 : 0x8a8a96);
      for (let k = -2; k <= 2; k++) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3, 5), barM);
        b.position.set(k * 0.38, 1.5, 0);
        bars.add(b);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(CELL, 0.2, 0.25), barM);
      rail.position.y = 2.6;
      bars.add(rail);
      const barrier = (ch2: string | null) => ch2 === null || ch2 === '#' || ch2 === '^' || ch2 === ch;
      if (barrier(a.charAt(r - 1, c)) && barrier(a.charAt(r + 1, c))) bars.rotation.y = Math.PI / 2;
      g.add(bars);
      return {
        obj: g,
        update: (game) => {
          bars.position.y = lerp(bars.position.y, game.area.solved.has(digit) ? -3.1 : 0, 0.08);
          bars.visible = bars.position.y > -3;
        },
      };
    }
    switch (ch) {
      case 'r':
      case 'u': {
        const col = ch === 'r' ? 0xd0443a : 0x3a7ad8;
        const pillar = add(new THREE.CylinderGeometry(0.75, 0.8, 2.4, 8), mat(col, ch === 'r' ? 0x401008 : 0x081a40), 0, 1.2, 0);
        add(new THREE.CylinderGeometry(0.85, 0.85, 0.06, 8), mat(0x302838), 0, 0.03, 0);
        return {
          obj: g,
          update: (game) => {
            const up = game.area.pillarUp(ch);
            pillar.position.y = lerp(pillar.position.y, up ? 1.2 : -1.25, 0.15);
          },
        };
      }
      case 'x': {
        add(new THREE.CylinderGeometry(0.5, 0.65, 0.6, 6), mat(0x605868), 0, 0.3, 0);
        const red = ownMat(0xff5a4a, 0x801810);
        const gem = add(new THREE.OctahedronGeometry(0.55), red, 0, 1.3, 0);
        return {
          obj: g,
          update: (game, t) => {
            gem.rotation.y = t * 1.5;
            gem.position.y = 1.3 + Math.sin(t * 2) * 0.1;
            const blue = game.area.crystal === 1;
            red.color.set(blue ? 0x5a9aff : 0xff5a4a);
            red.emissive.set(blue ? 0x103080 : 0x801810);
          },
        };
      }
      case 'f': {
        add(new THREE.CylinderGeometry(0.15, 0.25, 0.9, 6), mat(0x504840), 0, 0.45, 0);
        add(new THREE.CylinderGeometry(0.6, 0.35, 0.4, 8), mat(0x6a5a4a), 0, 1.05, 0);
        const flame = add(new THREE.ConeGeometry(0.4, 1.1, 6), mat(0xffb03a, 0xff7010), 0, 1.7, 0);
        return {
          obj: g,
          update: (game, t) => {
            const left = game.area.lit.get(i);
            flame.visible = left !== undefined && (left === Infinity || left > 2 || Math.sin(t * 20) > 0);
            const s = 0.85 + Math.sin(t * 13 + i) * 0.12;
            flame.scale.set(s, 1 + Math.sin(t * 9 + i) * 0.15, s);
          },
        };
      }
      case 'w': {
        add(new THREE.BoxGeometry(0.4, 2.4, 0.4), mat(0x6a5a48), 0, 1.2, 0);
        const hub = new THREE.Group();
        hub.position.set(0, 2.2, 0);
        const bladeM = mat(0xd8c8a0);
        for (let k = 0; k < 4; k++) {
          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.5, 0.06), bladeM);
          blade.position.y = 0.75;
          const arm = new THREE.Group();
          arm.rotation.z = (k / 4) * Math.PI * 2;
          arm.add(blade);
          hub.add(arm);
        }
        // Face the wheel toward open ground.
        const face = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].find(([dr, dc]) => !a.solid(r + dr, c + dc));
        if (face) hub.rotation.y = Math.atan2(face[1], face[0]);
        g.add(hub);
        let spin = 0;
        return {
          obj: g,
          update: (game, _t, dt) => {
            const on = game.area.spun.has(i);
            spin = lerp(spin, on ? 6 : 0.15, 0.05);
            for (const arm of hub.children) arm.rotation.z += spin * dt;
          },
        };
      }
      case 'c': {
        const wood = mat(a.def.kind === 'sanctum' ? 0x7a4a2a : 0x8a5a32);
        const trim = mat(0xd8b44a, 0x402a00);
        add(new THREE.BoxGeometry(1.3, 0.75, 0.95), wood, 0, 0.38, 0);
        add(new THREE.BoxGeometry(1.34, 0.12, 0.99), trim, 0, 0.7, 0);
        const lid = new THREE.Group();
        lid.position.set(0, 0.76, -0.47);
        const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.3, 0.95), wood);
        lidMesh.position.set(0, 0.15, 0.47);
        lid.add(lidMesh);
        g.add(lid);
        const face = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].find(([dr, dc]) => !a.solid(r + dr, c + dc) || a.charAt(r + dr, c + dc) === 'r' || a.charAt(r + dr, c + dc) === 'u');
        if (face) g.rotation.y = Math.atan2(face[1], face[0]);
        return {
          obj: g,
          update: (game) => {
            lid.rotation.x = lerp(lid.rotation.x, game.area.opened.has(i) ? -1.9 : 0, 0.15);
          },
        };
      }
      case 'p': {
        const plate = add(new THREE.BoxGeometry(CELL * 0.8, 0.14, CELL * 0.8), ownMat(0xa89a70, 0x201a08), 0, 0.07, 0);
        return {
          obj: g,
          update: (game) => {
            const on = game.area.blocks.has(i);
            plate.position.y = on ? 0.02 : 0.07;
            (plate.material as THREE.MeshLambertMaterial).emissive.set(on ? 0x806010 : 0x201a08);
          },
        };
      }
      case 's': {
        add(new THREE.BoxGeometry(0.18, 1.2, 0.18), mat(0x6b4a2f), 0, 0.6, 0);
        const board = add(new THREE.BoxGeometry(1.3, 0.75, 0.12), mat(0xc8a06a), 0, 1.3, 0);
        board.rotation.y = hash(i) * 0.4 - 0.2;
        return { obj: g, update: () => {} };
      }
      case 'n': {
        const k = keeperModel();
        g.add(k);
        return {
          obj: g,
          update: (game) => {
            k.rotation.y = Math.atan2(game.hero.x - (c * CELL + CELL / 2), game.hero.z - (r * CELL + CELL / 2));
          },
        };
      }
      case 'L': {
        add(new THREE.CylinderGeometry(0.6, 0.8, 2.2, 6), mat(0x8a8496), 0, 1.1, 0);
        add(new THREE.CylinderGeometry(0.75, 0.6, 0.3, 6), mat(0x6a6478), 0, 2.35, 0);
        const flame = add(new THREE.OctahedronGeometry(0.5), mat(0xfff0a0, 0xffc040), 0, 3.1, 0);
        return {
          obj: g,
          update: (game, t) => {
            flame.visible = game.progress.beacons[beaconN] === true;
            flame.rotation.y = t;
            flame.scale.setScalar(1 + Math.sin(t * 4) * 0.1);
          },
        };
      }
      case 'e': {
        // A dark doorway in the rock or wall.
        const dark = add(new THREE.PlaneGeometry(CELL, 3), new THREE.MeshBasicMaterial({ color: 0x050308 }), 0, 1.5, 0);
        const frameM = mat(a.def.theme === 'valley' ? 0x7a6a58 : p.wallTop);
        const postL = add(new THREE.BoxGeometry(0.3, 3.2, 0.5), frameM, -CELL / 2, 1.6, 0);
        const postR = add(new THREE.BoxGeometry(0.3, 3.2, 0.5), frameM, CELL / 2, 1.6, 0);
        add(new THREE.BoxGeometry(CELL + 0.6, 0.4, 0.6), frameM, 0, 3.2, 0);
        const ex = a.exits.find((e) => e.cell === i);
        if (ex) {
          const ar = a.cellOf(ex.arrive);
          const dr = ar.r - r;
          const dc = ar.c - c;
          g.rotation.y = Math.atan2(dc, dr);
          // Push the doorway back to the far edge of its cell.
          dark.position.z = -CELL * 0.45;
          postL.position.z = postR.position.z = -CELL * 0.3;
        }
        return { obj: g, update: () => {} };
      }
    }
    return null;
  }

  // ---------- Each frame ----------

  render(game: Game, dt: number): void {
    if (game.area.def.id !== this.areaId) this.build(game);
    this.time += dt;
    const t = this.time;
    for (const tile of this.tiles) tile.update(game, t, dt);
    if (this.liquidMat) {
      const k = 0.85 + Math.sin(t * 1.5) * 0.15;
      this.liquidMat.emissive.set(this.palette.liquidGlow).multiplyScalar(k);
    }
    this.updateLight(game);
    this.updateBlocks(game);
    this.updateHero(game);
    this.updateEnemies(game);
    this.updateBoss(game);
    this.updateThings(game);
    this.updateFocus(game);
    this.updateCamera(game, dt);
    this.renderer.render(this.scene, this.camera);
  }

  private updateLight(game: Game): void {
    const p = this.palette;
    if (game.area.def.kind === 'overworld') {
      const d = game.daylight;
      const night = new THREE.Color(0x1a2240);
      const day = new THREE.Color(p.sky);
      const sky = night.clone().lerp(day, d);
      (this.scene.background as THREE.Color).copy(sky);
      (this.scene.fog as THREE.Fog).color.copy(sky);
      this.hemi.intensity = 0.55 + d * 0.9;
      this.sun.intensity = 0.3 + d * 1.6;
      const ang = (game.clock / 360) * Math.PI * 2;
      this.sun.position.set(game.hero.x + Math.cos(ang) * 30, 40, game.hero.z + Math.sin(ang) * 20);
    } else {
      this.hemi.intensity = 1.25;
      this.sun.intensity = 0.9;
      this.sun.position.set(game.hero.x + 10, 30, game.hero.z + 6);
    }
    this.sun.target.position.set(game.hero.x, 0, game.hero.z);
  }

  private updateBlocks(game: Game): void {
    const a = game.area;
    const cells = new Set(a.blocks);
    for (const b of this.blocks) if (cells.has(b.cell)) cells.delete(b.cell);
    for (const b of this.blocks) {
      if (a.blocks.has(b.cell)) continue;
      // This block moved: find the free block cell next to where it was.
      const from = a.cellOf(b.cell);
      for (const cell of cells) {
        const to = a.cellOf(cell);
        if (Math.abs(to.r - from.r) + Math.abs(to.c - from.c) === 1) {
          b.cell = cell;
          cells.delete(cell);
          break;
        }
      }
    }
    for (const b of this.blocks) {
      const c = a.centre(b.cell);
      b.x = lerp(b.x, c.x, 0.2);
      b.z = lerp(b.z, c.z, 0.2);
      b.mesh.position.set(b.x, 0.8, b.z);
    }
  }

  private updateHero(game: Game): void {
    const h = game.hero;
    const m = this.hero;
    m.root.position.set(h.x, 0, h.z);
    m.root.rotation.y = h.facing;
    m.root.visible = !(h.invuln > 0 && Math.floor(h.invuln * 14) % 2 === 0 && h.action !== 'roll');
    const walk = h.moving ? Math.sin(this.time * 14) : 0;
    m.legL.rotation.x = walk * 0.7;
    m.legR.rotation.x = -walk * 0.7;
    m.armL.rotation.x = -walk * 0.5;
    m.body.position.y = h.moving ? Math.abs(Math.sin(this.time * 14)) * 0.06 : 0;
    m.body.rotation.x = 0;
    m.armR.rotation.set(walk * 0.5, 0, 0);
    m.sword.visible = true;
    m.sword.rotation.x = h.action === 'swing' ? SWORD_SWING : SWORD_REST;
    if (h.action === 'swing') {
      // A wide sweep from the right side across to the left.
      const k = Math.min(1, h.actionT / 0.24);
      m.armR.rotation.set(-1.4, 1.3 - k * 2.8, 0);
    } else if (h.action === 'roll') {
      const k = Math.min(1, h.actionT / 0.42);
      m.body.rotation.x = k * Math.PI * 2;
      m.body.position.y = Math.sin(k * Math.PI) * 0.35;
    } else if (h.action === 'item') {
      m.armL.rotation.x = -1.4;
    }
    m.tunic.emissive.set(game.down ? 0x000000 : h.invuln > 0.8 ? 0x802020 : 0x000000);
    (m.lantern.material as THREE.MeshLambertMaterial).emissive.set(game.progress.equipped === 'sling' ? 0xff5a10 : 0xffa33a);
    if (game.down) {
      m.body.rotation.x = -Math.PI / 2.2;
      m.body.position.y = 0.3;
    }
  }

  private updateEnemies(game: Game): void {
    const seen = new Set<number>();
    for (const e of game.enemies) {
      if (!e.alive) continue;
      seen.add(e.id);
      let m = this.enemies.get(e.id);
      if (!m) {
        m = enemyModel(e.kind);
        this.enemies.set(e.id, m);
        this.scene.add(m.root);
      }
      m.root.position.set(e.x, 0, e.z);
      m.body.position.y = e.y;
      m.root.rotation.y = e.facing;
      m.flash.emissive.set(e.hurt > 0 ? 0xff3030 : e.stun > 0 ? 0x303060 : 0x0d0820);
      if (e.kind === 'gloomling') {
        const s = 1 + Math.sin(this.time * 6 + e.id) * 0.06;
        m.body.scale.set(s, 2 - s, s);
      }
      if (m.wings) {
        const flap = Math.sin(this.time * 18 + e.id) * 0.7;
        m.wings[0].rotation.z = flap;
        m.wings[1].rotation.z = -flap;
      }
      if (m.shield) {
        m.shield.rotation.x = lerp(m.shield.rotation.x, e.open > 0 || e.stun > 0 ? -1.3 : 0, 0.2);
        m.shield.position.y = e.open > 0 ? 0.2 : 0.5;
      }
      if (e.kind === 'emberwisp') m.body.rotation.y = this.time * 3;
    }
    for (const [id, m] of this.enemies) {
      if (!seen.has(id)) {
        this.scene.remove(m.root);
        this.enemies.delete(id);
      }
    }
  }

  private updateBoss(game: Game): void {
    const b = game.boss;
    if (!b || !b.alive) {
      if (this.boss) {
        this.scene.remove(this.boss.root);
        this.boss = null;
      }
      return;
    }
    if (!this.boss || this.bossId !== b.id) {
      if (this.boss) this.scene.remove(this.boss.root);
      this.boss = bossModel(b.kind);
      this.bossId = b.id;
      this.scene.add(this.boss.root);
    }
    const m = this.boss;
    m.root.position.set(b.x, 0, b.z);
    m.root.rotation.y = b.facing;
    m.body.position.y = b.y;
    m.flash.emissive.set(b.hurt > 0 ? 0xff3030 : b.kind === 'gloam' ? 0x120a26 : 0x080500);
    if (b.kind === 'bramblewarden') {
      const open = b.state === 'open';
      const leaves = m.parts.leaves;
      for (const pivot of leaves.children) {
        const leaf = pivot.children[0];
        leaf.rotation.x = lerp(leaf.rotation.x, open ? -1.2 : -0.15, 0.15);
      }
      m.body.rotation.z = Math.sin(this.time * 1.3) * 0.04;
      m.parts.heart.scale.setScalar(open ? 1 + Math.sin(this.time * 10) * 0.1 : 0.7);
    } else if (b.kind === 'kilnback') {
      const open = eyeOpen(b);
      m.parts.lid.visible = !open && b.state !== 'topple';
      m.body.rotation.z = lerp(m.body.rotation.z, b.state === 'topple' ? Math.PI * 0.95 : 0, 0.15);
      m.body.position.y = b.state === 'topple' ? 1.2 : b.state === 'windup' ? Math.abs(Math.sin(this.time * 30)) * 0.1 : 0;
      if (b.state === 'dazed') m.body.rotation.y = Math.sin(this.time * 20) * 0.1;
      else m.body.rotation.y = 0;
    } else {
      const veiled = game.bossVeiled();
      const fading = b.state === 'fade' ? Math.min(1, b.t / 0.6) : 0;
      m.flash.opacity = (veiled ? 0.35 : 0.95) * (1 - fading);
      m.parts.crown.rotation.y = this.time;
      m.parts.shadow.position.y = 0.03 - b.y;
      m.body.rotation.x = b.state === 'down' ? 0.5 : 0;
    }
  }

  private thing(id: number, make: () => THREE.Object3D): THREE.Object3D {
    let o = this.things.get(id);
    if (!o) {
      o = make();
      this.things.set(id, o);
      this.scene.add(o);
    }
    return o;
  }

  private updateThings(game: Game): void {
    const live = new Set<number>();
    for (const [id] of this.things) if (id <= -1000) live.add(id);
    for (const p of game.projectiles) {
      live.add(p.id);
      const color = p.kind === 'ember' ? 0xffa030 : p.kind === 'fire' ? 0xff5a1a : p.kind === 'seed' ? 0x8ad04a : 0x8a6aff;
      const o = this.thing(p.id, () => new THREE.Mesh(new THREE.IcosahedronGeometry(p.kind === 'orb' ? 0.4 : 0.25, 0), mat(color, color)));
      o.position.set(p.x, p.kind === 'orb' ? 1.4 : 1.0, p.z);
      o.rotation.y += 0.3;
    }
    for (const p of game.pickups) {
      live.add(p.id);
      const o = this.thing(p.id, () => {
        if (p.kind === 'beacon') {
          const g = new THREE.Group();
          g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.8), mat(0xfff0a0, 0xffc040)));
          g.add(blobShadow(0.8));
          return g;
        }
        return new THREE.Mesh(new THREE.OctahedronGeometry(0.22), mat(0xffe08a, 0xffb030));
      });
      o.position.set(p.x, (p.kind === 'beacon' ? 1.6 : 0.6) + Math.sin(p.t * 4) * 0.15, p.z);
      o.rotation.y = p.t * 2;
      o.visible = p.kind === 'beacon' || p.t < 9 || Math.floor(p.t * 8) % 2 === 0;
    }
    for (const e of game.effects) {
      live.add(e.id);
      const k = e.t / e.ttl;
      if (e.kind === 'gust') {
        const o = this.thing(e.id, () => {
          const geo = new THREE.ConeGeometry(2.2, 9, 10, 1, true);
          geo.rotateX(-Math.PI / 2);
          geo.translate(0, 0, 4.5);
          const m = new THREE.MeshBasicMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
          return new THREE.Mesh(geo, m);
        }) as THREE.Mesh;
        o.position.set(game.hero.x, 1.0, game.hero.z);
        o.rotation.y = e.a;
        o.scale.set(0.4 + k, 0.4 + k, 0.5 + k);
        (o.material as THREE.MeshBasicMaterial).opacity = 0.35 * (1 - k);
      } else if (e.kind === 'slam') {
        const o = this.thing(e.id, () => {
          const m = new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.4, depthWrite: false });
          const ring = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), m);
          return ring;
        }) as THREE.Mesh;
        o.position.set(e.x, 0.05, e.z);
        o.scale.setScalar(e.r * (0.4 + k * 0.6));
        (o.material as THREE.MeshBasicMaterial).opacity = 0.25 + Math.sin(e.t * 20) * 0.15;
      } else {
        const color = e.kind === 'poof' ? 0x2a2040 : e.kind === 'clang' ? 0xffffff : 0xffd080;
        const o = this.thing(e.id, () => new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false }))) as THREE.Mesh;
        o.position.set(e.x, e.kind === 'poof' ? 0.6 : 1.1, e.z);
        o.scale.setScalar(e.r * (0.4 + k));
        (o.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - k);
      }
    }
    for (const [id, o] of this.things) {
      if (!live.has(id)) {
        this.scene.remove(o);
        this.things.delete(id);
      }
    }
  }

  private updateFocus(game: Game): void {
    const t = game.focusTarget();
    this.focusMark.visible = !!t;
    if (!t) return;
    const b = game.boss && game.boss.id === t.id ? game.boss : null;
    const top = b ? (b.kind === 'gloam' ? b.y + 3.2 : 3.8) : 2.4;
    this.focusMark.position.set(t.x, top + Math.sin(this.time * 6) * 0.15, t.z);
    this.focusMark.rotation.y = this.time * 3;
  }

  /** How far the camera can sit behind the hero before a wall gets in the way. */
  private clearDistance(game: Game, yaw: number, want: number): number {
    const a = game.area;
    const back = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
    for (let s = 0.6; s <= want; s += 0.25) {
      const { r, c } = a.cellAt(game.hero.x + back.x * s, game.hero.z + back.z * s);
      const ch = a.charAt(r, c);
      if (ch === null || ch === '#' || ch === '^') return Math.max(1.6, s - 0.6);
    }
    return want;
  }

  private updateCamera(game: Game, dt: number): void {
    const h = game.hero;
    const yaw = game.camYaw;
    const focus = game.focusTarget();
    const want = focus ? 8.5 : 7.5;
    const d = this.clearDistance(game, yaw, want);
    const height = 2.4 + d * 0.32;
    const look = new THREE.Vector3(h.x, 1.1, h.z);
    if (focus) {
      look.x = lerp(h.x, focus.x, 0.35);
      look.z = lerp(h.z, focus.z, 0.35);
    }
    const pos = new THREE.Vector3(h.x - Math.sin(yaw) * d, height, h.z - Math.cos(yaw) * d);
    if (!this.camReady) {
      this.camPos.copy(pos);
      this.camLook.copy(look);
      this.camReady = true;
    }
    const k = 1 - Math.exp(-dt * 10);
    this.camPos.lerp(pos, k);
    this.camLook.lerp(look, k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }
}

