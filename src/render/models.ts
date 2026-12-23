// Low-poly models built from simple shapes, so the game needs no model files
// and loads quickly. Every look here is Emberfold's own.

import * as THREE from 'three';

const mats = new Map<string, THREE.MeshLambertMaterial>();

/** A shared flat-coloured material. */
export function mat(color: number, emissive = 0, opts: { transparent?: boolean; opacity?: number } = {}): THREE.MeshLambertMaterial {
  const key = `${color}-${emissive}-${opts.transparent ? opts.opacity : 1}`;
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({
      color,
      emissive,
      flatShading: true,
      transparent: !!opts.transparent,
      opacity: opts.opacity ?? 1,
      depthWrite: !opts.transparent,
    });
    mats.set(key, m);
  }
  return m;
}

/** A material of its own, for things that flash or fade. */
export function ownMat(color: number, emissive = 0): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color, emissive, flatShading: true });
}

function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  return o;
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt: number, rb: number, h: number, s = 8) => new THREE.CylinderGeometry(rt, rb, h, s);
const ball = (r: number, d = 1) => new THREE.IcosahedronGeometry(r, d);

const blobGeo = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2);
const blobMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });

/** A soft round shadow on the ground. */
export function blobShadow(r: number): THREE.Mesh {
  const m = new THREE.Mesh(blobGeo, blobMat);
  m.scale.set(r, 1, r);
  m.position.y = 0.03;
  m.renderOrder = 1;
  return m;
}

/** Sword angle at rest: held low in front, tip toward the ground. */
export const SWORD_REST = 1.75;
/** Sword angle mid-swing: straight out from the arm. */
export const SWORD_SWING = Math.PI;

export interface HeroModel {
  root: THREE.Group;
  body: THREE.Group;
  armR: THREE.Group;
  armL: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  sword: THREE.Group;
  lantern: THREE.Mesh;
  tunic: THREE.MeshLambertMaterial;
}

/**
 * Pell the lamplighter: slate-blue coat, a long orange scarf, a brass lantern
 * at the hip and a short straight blade.
 */
export function heroModel(): HeroModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.add(blobShadow(0.55));
  const tunic = ownMat(0x3c5f9e);
  const skin = mat(0xe8b48a);
  const boot = mat(0x4a3424);
  const scarf = mat(0xe8742a);
  const hair = mat(0x2d1d16);
  const legL = mesh(box(0.2, 0.55, 0.22), boot, -0.14, 0.28, 0);
  const legR = mesh(box(0.2, 0.55, 0.22), boot, 0.14, 0.28, 0);
  body.add(legL, legR);
  const coat = mesh(cyl(0.3, 0.42, 0.75, 7), tunic, 0, 0.85, 0);
  body.add(coat);
  const belt = mesh(cyl(0.33, 0.33, 0.08, 7), mat(0x5b3b22), 0, 0.68, 0);
  body.add(belt);
  const scarfRing = mesh(new THREE.TorusGeometry(0.22, 0.07, 5, 10).rotateX(Math.PI / 2), scarf, 0, 1.24, 0);
  const scarfTail = mesh(box(0.12, 0.5, 0.05), scarf, 0.08, 1.0, -0.28);
  scarfTail.rotation.x = 0.25;
  body.add(scarfRing, scarfTail);
  const head = mesh(ball(0.25, 1), skin, 0, 1.5, 0);
  const cap = mesh(new THREE.SphereGeometry(0.27, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), hair, 0, 1.54, -0.02);
  const fringe = mesh(box(0.42, 0.1, 0.1), hair, 0, 1.68, 0.17);
  body.add(head, cap, fringe);
  const eyeM = mat(0x1a1a22);
  body.add(mesh(box(0.05, 0.07, 0.02), eyeM, -0.08, 1.52, 0.235), mesh(box(0.05, 0.07, 0.02), eyeM, 0.08, 1.52, 0.235));
  const lantern = mesh(cyl(0.08, 0.1, 0.18, 6), mat(0xffd27a, 0xffa33a), -0.33, 0.62, 0.08);
  const lanternCap = mesh(cyl(0.02, 0.1, 0.06, 6), mat(0x8a6a2a), -0.33, 0.74, 0.08);
  body.add(lantern, lanternCap);
  const arm = (side: number) => {
    const g = new THREE.Group();
    g.position.set(0.38 * side, 1.12, 0);
    g.add(mesh(box(0.14, 0.5, 0.14), tunic, 0, -0.22, 0));
    g.add(mesh(ball(0.08, 0), skin, 0, -0.5, 0));
    body.add(g);
    return g;
  };
  const armR = arm(1);
  const armL = arm(-1);
  // The sword's grip sits at its own origin, so placing the sword at the hand
  // keeps it in Pell's fist. The blade runs along the sword's +y.
  const sword = new THREE.Group();
  sword.add(mesh(box(0.07, 0.2, 0.07), mat(0x5b3b22), 0, 0, 0));
  sword.add(mesh(box(0.3, 0.06, 0.09), mat(0x8a6a2a), 0, 0.12, 0));
  sword.add(mesh(box(0.06, 0.9, 0.12), mat(0xdfe6ee, 0x222831), 0, 0.6, 0));
  sword.position.set(0, -0.5, 0);
  sword.rotation.x = SWORD_REST;
  armR.add(sword);
  // Pitch first, then turn, so a swing sweeps the arm round in front of Pell.
  armR.rotation.order = 'YXZ';
  return { root, body, armR, armL, legL, legR, sword, lantern, tunic };
}

export interface CreatureModel {
  root: THREE.Group;
  body: THREE.Group;
  flash: THREE.MeshLambertMaterial;
  wings?: THREE.Mesh[];
  shield?: THREE.Mesh;
}

/** Shadow creatures: dark purple-blue bodies with glowing amber eyes. */
export function enemyModel(kind: string): CreatureModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const eye = mat(0xffc65a, 0xffa020);
  if (kind === 'gloomling') {
    const flash = ownMat(0x3a2f5c, 0x0d0820);
    const blob = mesh(new THREE.SphereGeometry(0.55, 8, 6), flash, 0, 0.45, 0);
    blob.scale.y = 0.8;
    body.add(blob);
    body.add(mesh(ball(0.09, 0), eye, -0.18, 0.6, 0.45), mesh(ball(0.09, 0), eye, 0.18, 0.6, 0.45));
    body.add(mesh(new THREE.ConeGeometry(0.12, 0.35, 5), flash, 0, 0.95, 0));
    root.add(blobShadow(0.55));
    return { root, body, flash };
  }
  if (kind === 'duskwing') {
    const flash = ownMat(0x2a2240, 0x10081c);
    body.add(mesh(ball(0.28, 0), flash, 0, 0, 0));
    body.add(mesh(ball(0.06, 0), eye, -0.1, 0.06, 0.24), mesh(ball(0.06, 0), eye, 0.1, 0.06, 0.24));
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.2, 0.9, 0.1, 0, 0, 0, -0.25, 0.6, -0.05, -0.3], 3));
    wingGeo.setIndex([0, 1, 2, 2, 1, 3]);
    wingGeo.computeVertexNormals();
    const wm = new THREE.MeshLambertMaterial({ color: 0x3e3260, side: THREE.DoubleSide, flatShading: true });
    const wl = new THREE.Mesh(wingGeo, wm);
    const wr = new THREE.Mesh(wingGeo, wm);
    wr.scale.x = -1;
    body.add(wl, wr);
    root.add(blobShadow(0.35));
    return { root, body, flash, wings: [wl, wr] };
  }
  if (kind === 'thornback') {
    const flash = ownMat(0x3a3326, 0x0a0805);
    const shell = mesh(new THREE.SphereGeometry(0.75, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), flash, 0, 0.25, 0);
    body.add(shell);
    const thorn = mat(0x6e5a3a);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const t = mesh(new THREE.ConeGeometry(0.1, 0.4, 4), thorn, Math.sin(a) * 0.45, 0.75, Math.cos(a) * 0.45);
      t.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
      body.add(t);
    }
    body.add(mesh(ball(0.07, 0), eye, -0.2, 0.45, 0.62), mesh(ball(0.07, 0), eye, 0.2, 0.45, 0.62));
    const shield = mesh(box(1.1, 0.9, 0.15), mat(0x7a5a32), 0, 0.5, 0.82);
    body.add(shield);
    for (const s of [-1, 1]) {
      for (const f of [-1, 1]) body.add(mesh(box(0.12, 0.25, 0.12), flash, s * 0.5, 0.12, f * 0.35));
    }
    root.add(blobShadow(0.75));
    return { root, body, flash, shield };
  }
  // emberwisp
  const flash = ownMat(0xff8a3a, 0xff5a10);
  body.add(mesh(ball(0.3, 1), flash, 0, 0, 0));
  body.add(mesh(new THREE.ConeGeometry(0.22, 0.6, 6), mat(0xffd06a, 0xffa020), 0, 0.42, 0));
  body.add(mesh(ball(0.05, 0), mat(0x2a1208), -0.1, 0.05, 0.27), mesh(ball(0.05, 0), mat(0x2a1208), 0.1, 0.05, 0.27));
  root.add(blobShadow(0.35));
  return { root, body, flash };
}

export interface BossModel {
  root: THREE.Group;
  body: THREE.Group;
  flash: THREE.MeshLambertMaterial;
  parts: Record<string, THREE.Object3D>;
}

export function bossModel(kind: string): BossModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const parts: Record<string, THREE.Object3D> = {};
  if (kind === 'bramblewarden') {
    const flash = ownMat(0x4a3a24, 0x080500);
    body.add(mesh(cyl(1.0, 1.5, 2.6, 8), flash, 0, 1.3, 0));
    const heart = mesh(ball(0.55, 1), mat(0xff4f7a, 0xa0103a), 0, 1.6, 0.9);
    body.add(heart);
    parts.heart = heart;
    // A ring of broad leaves that close over the heart.
    const leaves = new THREE.Group();
    const leafM = mat(0x2f6a34);
    for (let k = 0; k < 6; k++) {
      const leaf = mesh(new THREE.ConeGeometry(0.7, 2.2, 4), leafM, 0, 0, 0);
      const pivot = new THREE.Group();
      pivot.rotation.y = (k / 6) * Math.PI * 2;
      leaf.position.set(0, 1.4, 1.2);
      leaf.rotation.x = -0.15;
      pivot.add(leaf);
      leaves.add(pivot);
    }
    body.add(leaves);
    parts.leaves = leaves;
    const crown = mat(0x6b3a5a);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const t = mesh(new THREE.ConeGeometry(0.18, 1.2, 4), crown, Math.sin(a) * 0.7, 3.0, Math.cos(a) * 0.7);
      t.rotation.set(Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4);
      body.add(t);
    }
    const eye = mat(0xffc65a, 0xffa020);
    body.add(mesh(ball(0.12, 0), eye, -0.35, 2.4, 0.95), mesh(ball(0.12, 0), eye, 0.35, 2.4, 0.95));
    root.add(blobShadow(1.8));
    return { root, body, flash, parts };
  }
  if (kind === 'kilnback') {
    const flash = ownMat(0x4a3a34, 0x100404);
    const shell = mesh(new THREE.SphereGeometry(1.4, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), flash, 0, 0.5, 0);
    shell.scale.set(1, 0.9, 1.15);
    body.add(shell);
    const vents = mat(0xff7a2a, 0xff4a00);
    for (let k = 0; k < 4; k++) body.add(mesh(box(0.25, 0.15, 0.6), vents, -0.6 + k * 0.4, 1.7, -0.2));
    const belly = mesh(cyl(1.1, 1.1, 0.25, 10), mat(0xc9a27a), 0, 0.35, 0);
    body.add(belly);
    parts.belly = belly;
    const eyeLid = mesh(ball(0.32, 1), mat(0x2a1c18), 0, 1.0, 1.45);
    const eyeBall = mesh(ball(0.3, 1), mat(0xffe27a, 0xffa020), 0, 1.0, 1.42);
    body.add(eyeBall, eyeLid);
    parts.lid = eyeLid;
    parts.eye = eyeBall;
    for (const s of [-1, 1]) {
      for (const f of [-0.7, 0.1, 0.8]) {
        const leg = mesh(box(0.22, 0.5, 0.22), flash, s * 1.35, 0.25, f);
        leg.rotation.z = s * 0.5;
        body.add(leg);
      }
      const claw = mesh(new THREE.ConeGeometry(0.25, 0.8, 4), mat(0x6a4a3a), s * 0.9, 0.6, 1.5);
      claw.rotation.x = Math.PI / 2;
      body.add(claw);
    }
    root.add(blobShadow(1.6));
    return { root, body, flash, parts };
  }
  // The Gloam: a tall hooded shape of dusk with a crown of pale lights.
  const flash = new THREE.MeshLambertMaterial({ color: 0x1c1530, emissive: 0x120a26, transparent: true, opacity: 0.95, flatShading: true });
  const robe = mesh(new THREE.ConeGeometry(1.2, 3.2, 7, 1, true), flash, 0, 0, 0);
  body.add(robe);
  const hood = mesh(ball(0.7, 1), flash, 0, 1.7, 0);
  body.add(hood);
  const eye = mat(0xd8f0ff, 0x9ad0ff);
  body.add(mesh(ball(0.12, 0), eye, -0.25, 1.7, 0.55), mesh(ball(0.12, 0), eye, 0.25, 1.7, 0.55));
  const crown = new THREE.Group();
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2;
    crown.add(mesh(ball(0.1, 0), eye, Math.sin(a) * 0.9, 2.5, Math.cos(a) * 0.9));
  }
  body.add(crown);
  parts.crown = crown;
  const shadow = blobShadow(1.4);
  root.add(shadow);
  parts.shadow = shadow;
  return { root, body, flash, parts };
}

/** The lamp keeper of Emberfold village. */
export function keeperModel(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(cyl(0.32, 0.5, 1.2, 7), mat(0x7a4e8a), 0, 0.6, 0));
  g.add(mesh(ball(0.26, 1), mat(0xd9a47c), 0, 1.45, 0));
  g.add(mesh(new THREE.ConeGeometry(0.34, 0.5, 7), mat(0xe0d6c4), 0, 1.75, 0));
  g.add(mesh(cyl(0.03, 0.03, 1.8, 4), mat(0x5b3b22), 0.45, 0.9, 0.1));
  g.add(mesh(cyl(0.1, 0.12, 0.2, 6), mat(0xffd27a, 0xffa33a), 0.45, 1.85, 0.1));
  g.add(blobShadow(0.55));
  return g;
}
