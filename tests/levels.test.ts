import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AREAS, AREA_IDS } from '../src/game/areas/index.ts';
import { AreaState } from '../src/game/area.ts';
import { newAreaProgress } from '../src/game/progress.ts';
import { groupDigit } from '../src/game/tiles.ts';
import type { AreaId, ItemId, ToolId } from '../src/game/types.ts';

const count = (rows: string[], ch: string) => rows.join('').split(ch).length - 1;

test('every map is a rectangle with closed edges', () => {
  for (const id of AREA_IDS) {
    const { rows } = AREAS[id];
    const w = rows[0].length;
    for (const [i, row] of rows.entries()) assert.equal(row.length, w, `${id} row ${i}`);
    const edge = (ch: string) => ch === '#' || ch === '^' || ch === 'e' || ch === 'T';
    for (let c = 0; c < w; c++) {
      assert.ok(edge(rows[0][c]), `${id} top edge at ${c}`);
      assert.ok(edge(rows[rows.length - 1][c]), `${id} bottom edge at ${c}`);
    }
    for (let r = 0; r < rows.length; r++) {
      assert.ok(edge(rows[r][0]), `${id} left edge at ${r}`);
      assert.ok(edge(rows[r][w - 1]), `${id} right edge at ${r}`);
    }
  }
});

test('chests, exits and signs match their lists', () => {
  for (const id of AREA_IDS) {
    const d = AREAS[id];
    assert.equal(count(d.rows, 'c'), d.chests.length, `${id} chests`);
    assert.equal(count(d.rows, 'e'), d.exits.length, `${id} exits`);
    assert.equal(count(d.rows, 's'), d.signs.length, `${id} signs`);
  }
});

test('every way out leads back the way it came', () => {
  for (const id of AREA_IDS) {
    const d = AREAS[id];
    const a = new AreaState(d, newAreaProgress());
    d.exits.forEach((ex, i) => {
      const back = AREAS[ex.to].exits[ex.exit];
      assert.ok(back, `${id} exit ${i} points at a missing exit`);
      assert.equal(back.to, id, `${id} exit ${i}`);
      assert.equal(back.exit, i, `${id} exit ${i}`);
      assert.ok(a.exits[i].arrive >= 0, `${id} exit ${i} has nowhere to arrive`);
    });
  }
});

test('every gate and bridge digit has a puzzle group, and every group is used', () => {
  for (const id of AREA_IDS) {
    const d = AREAS[id];
    const digits = new Set<number>();
    for (const row of d.rows) for (const ch of row) {
      const n = groupDigit(ch);
      if (n !== null) digits.add(n);
    }
    for (const n of digits) assert.ok(d.groups[n], `${id} digit ${n} has no group`);
    for (const k of Object.keys(d.groups)) assert.ok(digits.has(Number(k)), `${id} group ${k} opens nothing`);
  }
});

test('each sanctum has one warden, one great door and enough keys', () => {
  for (const id of AREA_IDS) {
    const d = AREAS[id];
    if (d.kind !== 'sanctum') continue;
    assert.equal(count(d.rows, 'B'), 1, `${id} boss`);
    assert.equal(count(d.rows, 'W'), 1, `${id} great door`);
    assert.ok(d.chests.includes('seal'), `${id} seal`);
    assert.ok(d.chests.includes('chart'), `${id} chart`);
    assert.ok(d.chests.includes('lodestone'), `${id} lodestone`);
    const keys = d.chests.filter((c) => c === 'key').length;
    assert.ok(keys >= count(d.rows, 'D'), `${id} has more locked doors than keys`);
  }
});

// ---------------------------------------------------------------------------
// A rough playthrough on paper. Starting from the valley with nothing, it
// floods every reachable cell, opens whatever can be opened with what the
// hero holds, and repeats until nothing changes. If the game can be finished,
// all three beacons end up lit.

interface Kit {
  tools: Set<ToolId>;
  beacons: number;
}

const BOSS_NEEDS: Record<string, ToolId[]> = {
  grove: ['gale'],
  ember: ['sling'],
  spire: ['gale', 'sling'],
};

function solveArea(id: AreaId, kit: Kit, a: AreaState, keys: { n: number }, got: Set<ItemId>): { beacon: boolean; exits: Set<number> } {
  const reach = new Set<number>();
  const exits = new Set<number>();
  let beacon = false;
  const passable = (r: number, c: number) => {
    const ch = a.charAt(r, c);
    if (ch === null) return false;
    if (ch === 'r' || ch === 'u') return a.crystal === 2 || !a.pillarUp(ch);
    return !a.solid(r, c) || a.blocks.has(a.idx(r, c));
  };
  for (let changed = true; changed; ) {
    changed = false;
    // Flood from every way in.
    reach.clear();
    const stack = a.exits.map((e) => e.arrive).concat(a.start >= 0 ? [a.start] : []);
    for (const s of stack) reach.add(s);
    while (stack.length) {
      const i = stack.pop()!;
      const { r, c } = a.cellOf(i);
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = a.idx(r + dr, c + dc);
        if (reach.has(j) || !passable(r + dr, c + dc)) continue;
        reach.add(j);
        stack.push(j);
      }
    }
    const touching = (i: number) => {
      const { r, c } = a.cellOf(i);
      return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dr, dc]) => reach.has(a.idx(r + dr, c + dc)));
    };
    const regionReached = (reg: [number, number, number, number]) => [...reach].some((i) => a.inRegion(i, reg));
    // Chests.
    for (const [i, chest] of a.chests) {
      if (a.opened.has(i) || !touching(i)) continue;
      a.opened.add(i);
      got.add(chest.item);
      if (chest.item === 'key') keys.n++;
      if (chest.item === 'gale' || chest.item === 'sling') kit.tools.add(chest.item);
      changed = true;
    }
    // Locked doors and the great door.
    for (let i = 0; i < a.rows * a.cols; i++) {
      const { r, c } = a.cellOf(i);
      const ch = a.charAt(r, c);
      if ((ch !== 'D' && ch !== 'W') || a.doors.has(i) || !touching(i)) continue;
      if (ch === 'D' && keys.n > 0) {
        keys.n--;
        a.doors.add(i);
        changed = true;
      } else if (ch === 'W' && got.has('seal')) {
        a.doors.add(i);
        changed = true;
      }
    }
    // Crystals: once one can be struck, both sets of pillars can be lowered.
    for (const { r, c } of findAll(a, 'x')) {
      const i = a.idx(r, c);
      const near = touching(i) || (kit.tools.has('sling') && regionReached([r - 4, c - 4, r + 4, c + 4]));
      if (near && a.crystal !== 2) {
        a.crystal = 2 as 0;
        changed = true;
      }
    }
    // Puzzle groups.
    for (const [k, g] of Object.entries(a.def.groups)) {
      const n = Number(k);
      if (!g || a.solved.has(n)) continue;
      const reg = g.region;
      let ok = false;
      if (g.kind === 'clear') ok = !!reg && regionReached(reg);
      if (g.kind === 'plates') {
        const blocks = reg ? [...a.blocks].filter((b) => a.inRegion(b, reg)) : [];
        ok = blocks.length > 0 && (blocks.every((b) => touching(b) || reach.has(b)) || kit.tools.has('gale')) && !!reg && regionReached(reg);
      }
      if (g.kind === 'braziers') ok = kit.tools.has('sling') && !!reg && regionReached(reg);
      if (g.kind === 'wheels') ok = kit.tools.has('gale') && !!reg && regionReached(reg);
      if (g.kind === 'beacons') ok = kit.beacons >= (g.count ?? 3);
      if (ok) {
        a.solved.add(n);
        changed = true;
      }
    }
  }
  // The warden.
  if (a.bossCell >= 0 && reach.has(a.bossCell)) {
    beacon = (BOSS_NEEDS[id] ?? []).every((t) => kit.tools.has(t));
  }
  a.exits.forEach((e, n) => {
    if (reach.has(e.arrive)) exits.add(n);
  });
  return { beacon, exits };
}

function findAll(a: AreaState, ch: string) {
  const out: { r: number; c: number }[] = [];
  for (let r = 0; r < a.rows; r++) for (let c = 0; c < a.cols; c++) if (a.charAt(r, c) === ch) out.push({ r, c });
  return out;
}

test('the whole game can be finished, one sanctum after another', () => {
  const kit: Kit = { tools: new Set(), beacons: 0 };
  const states = Object.fromEntries(AREA_IDS.map((id) => [id, new AreaState(AREAS[id], newAreaProgress())])) as Record<AreaId, AreaState>;
  const keys = Object.fromEntries(AREA_IDS.map((id) => [id, { n: 0 }])) as Record<AreaId, { n: number }>;
  const got = Object.fromEntries(AREA_IDS.map((id) => [id, new Set<ItemId>()])) as Record<AreaId, Set<ItemId>>;
  const lit = new Set<AreaId>();
  const order: AreaId[] = [];
  for (let round = 0; round < 10; round++) {
    const valley = solveArea('valley', kit, states.valley, keys.valley, got.valley);
    for (const n of valley.exits) {
      const to = AREAS.valley.exits[n].to;
      if (lit.has(to)) continue;
      const res = solveArea(to, kit, states[to], keys[to], got[to]);
      if (res.beacon) {
        lit.add(to);
        kit.beacons++;
        order.push(to);
      }
    }
  }
  assert.deepEqual(order, ['grove', 'ember', 'spire']);
  assert.ok(got.valley.has('vessel'), 'the hidden glow vessel can be reached');
});
