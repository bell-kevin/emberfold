import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NO_INPUT } from '../src/game/game.ts';
import { makeEnemy } from '../src/game/enemies.ts';
import { eyeOpen } from '../src/game/bosses.ts';
import { newProgress, parseProgress, serializeProgress } from '../src/game/progress.ts';
import { DT, EAST, NORTH, SOUTH, besideBoss, clearEnemies, gameIn, place, press, run } from './helpers.ts';

test('a new game starts in the valley with three flames and no tools', () => {
  const g = gameIn('valley');
  assert.equal(g.area.def.id, 'valley');
  assert.equal(g.hero.glow, 6);
  assert.deepEqual(g.progress.tools, []);
  const start = g.area.centre(g.area.start);
  assert.equal(g.hero.x, start.x);
  assert.equal(g.hero.z, start.z);
});

test('pushing the stick forward walks the way the camera looks', () => {
  const g = gameIn('valley');
  clearEnemies(g);
  g.camYaw = NORTH;
  const x0 = g.hero.x;
  run(g, 0.4, { moveX: 1 });
  assert.ok(g.hero.x > x0 + 1.5, 'right of north is east');
  const z0 = g.hero.z;
  run(g, 0.5, { moveY: 1 });
  assert.ok(g.hero.z < z0 - 2, 'moved north');
});

test('walls stop the hero', () => {
  const g = gameIn('grove');
  clearEnemies(g);
  place(g, 33, 11, NORTH);
  g.camYaw = -Math.PI / 2; // looking west, into the wall
  run(g, 1, { moveY: 1 });
  assert.ok(g.hero.x > 11 * 2 + 0.44, 'did not pass into the wall');
});

test('two sword strikes beat a gloomling', () => {
  const g = gameIn('valley');
  clearEnemies(g);
  const e = makeEnemy(900, 'gloomling', g.hero.x, g.hero.z - 1.6, -1);
  e.stun = 10;
  g.enemies.push(e);
  g.hero.facing = NORTH;
  press(g, 'attack', 0.5);
  assert.equal(e.hp, 1);
  press(g, 'attack', 0.5);
  assert.equal(e.alive, false);
  assert.ok(g.drainEvents().some((ev) => ev.type === 'defeat'));
});

test("a thornback's shield turns the sword until a gust knocks it aside", () => {
  const g = gameIn('valley', ['gale']);
  clearEnemies(g);
  g.hero.facing = NORTH;
  const e = makeEnemy(901, 'thornback', g.hero.x, g.hero.z - 1.8, -1);
  e.facing = SOUTH;
  g.enemies.push(e);
  g.hero.invuln = 99;
  press(g, 'attack', 0.4);
  assert.equal(e.hp, 3, 'blocked from the front');
  place(g, g.area.cellAt(g.hero.x, g.hero.z).r, g.area.cellAt(g.hero.x, g.hero.z).c, NORTH);
  e.x = g.hero.x;
  e.z = g.hero.z - 1.8;
  e.vx = e.vz = 0;
  g.hero.facing = NORTH;
  press(g, 'item', 0.3);
  assert.ok(e.open > 0, 'shield knocked aside');
  e.x = g.hero.x;
  e.z = g.hero.z - 1.8;
  e.vx = e.vz = 0;
  press(g, 'attack', 0.4);
  assert.ok(e.hp < 3, 'struck once the shield was down');
});

test('focus picks the foe in view, not the one behind', () => {
  const g = gameIn('valley');
  clearEnemies(g);
  g.camYaw = NORTH;
  const ahead = makeEnemy(910, 'gloomling', g.hero.x, g.hero.z - 5, -1);
  const behind = makeEnemy(911, 'gloomling', g.hero.x, g.hero.z + 3, -1);
  ahead.stun = behind.stun = 10;
  g.enemies.push(ahead, behind);
  press(g, 'focus', 0.1);
  assert.equal(g.focusId, 910);
  press(g, 'focus', 0.1);
  assert.equal(g.focusId, null);
});

test('leaning on a block pushes it onto a plate, which opens a gate', () => {
  const g = gameIn('grove');
  clearEnemies(g);
  place(g, 28, 14, NORTH);
  assert.equal(g.area.solid(25, 20), true, 'east gate starts shut');
  run(g, 6, { moveY: 1 });
  assert.ok(g.area.blocks.has(g.area.idx(23, 14)), 'block reached the plate and stayed');
  assert.ok(g.area.solved.has(2));
  assert.equal(g.area.solid(25, 20), false, 'east gate is open');
});

test('a gust pushes a block across water and raises a bridge', () => {
  const g = gameIn('grove', ['gale']);
  clearEnemies(g);
  place(g, 13, 23, EAST);
  assert.equal(g.area.solid(15, 24), true);
  press(g, 'item', 0.2);
  assert.ok(g.area.blocks.has(g.area.idx(13, 27)));
  assert.ok(g.area.solved.has(5));
  assert.equal(g.area.solid(15, 24), false, 'bridge is up');
});

test('a chest key opens a locked door, and only one', () => {
  const g = gameIn('grove');
  clearEnemies(g);
  place(g, 24, 5, NORTH);
  press(g, 'attack', 0.1);
  assert.ok(g.dialog, 'item text is shown');
  assert.equal(g.keys, 1);
  while (g.dialog) press(g, 'attack', 0.05);
  place(g, 21, 15, NORTH);
  press(g, 'attack', 0.1);
  assert.equal(g.keys, 0);
  assert.equal(g.area.solid(20, 15), false, 'door is open');
  assert.ok(g.saved.doors.includes(g.area.idx(20, 15)), 'and stays open');
});

test('striking a crystal swaps which pillars stand', () => {
  const g = gameIn('grove');
  clearEnemies(g);
  place(g, 25, 22, EAST);
  assert.equal(g.area.solid(22, 27), true, 'red pillar up');
  assert.equal(g.area.solid(28, 21), false, 'blue pillar down');
  press(g, 'attack', 0.4);
  assert.equal(g.area.crystal, 1);
  assert.equal(g.area.solid(22, 27), false);
  assert.equal(g.area.solid(28, 21), true);
});

test('embers light braziers from afar, and two fires open the gate', () => {
  const g = gameIn('ember', ['gale', 'sling']);
  clearEnemies(g);
  place(g, 15, 12, NORTH);
  press(g, 'item', 0.5);
  assert.ok(g.area.lit.has(g.area.idx(12, 12)));
  place(g, 15, 18, SOUTH);
  press(g, 'item', 0.5);
  assert.ok(g.area.solved.has(6));
  assert.equal(g.area.solid(15, 20), false);
});

test('an ember strikes a crystal across lava', () => {
  const g = gameIn('ember', ['sling']);
  clearEnemies(g);
  place(g, 15, 25, NORTH);
  press(g, 'item', 0.5);
  assert.equal(g.area.crystal, 1);
  assert.equal(g.area.solid(18, 28), false, 'pillars by the seal chest are down');
});

test('a gust turns the wind wheel that works the canyon gate', () => {
  const g = gameIn('valley', ['gale']);
  clearEnemies(g);
  place(g, 16, 37, NORTH);
  assert.equal(g.area.solid(16, 40), true);
  press(g, 'item', 0.2);
  assert.ok(g.area.solved.has(1));
  assert.equal(g.area.solid(16, 40), false);
});

test('the spire gate opens once two beacons burn', () => {
  const g = gameIn('valley', [], (p) => {
    p.beacons = [true, true, false];
  });
  run(g, 0.1);
  assert.ok(g.area.solved.has(2));
  assert.equal(g.area.solid(5, 23), false);
});

test('stepping on a way out leads to the other area', () => {
  const g = gameIn('grove');
  clearEnemies(g);
  place(g, 39, 15, SOUTH);
  for (let i = 0; i < 200 && g.area.def.id === 'grove'; i++) g.update(DT, { ...NO_INPUT, moveY: 1 });
  assert.equal(g.area.def.id, 'valley');
  const arrive = g.area.centre(g.area.exits[1].arrive);
  assert.ok(Math.abs(g.hero.x - arrive.x) < 0.01 && Math.abs(g.hero.z - arrive.z) < 0.01);
});

test('when the light goes out the hero starts again at the last way in', () => {
  const g = gameIn('grove');
  clearEnemies(g);
  place(g, 33, 15);
  for (let i = 0; i < 10 && !g.down; i++) {
    g.hero.invuln = 0;
    g.hurtHero(1, g.hero.x, g.hero.z + 1);
  }
  assert.equal(g.down, true);
  g.revive();
  assert.equal(g.down, false);
  assert.equal(g.hero.glow, g.progress.maxGlow);
  assert.equal(g.area.def.id, 'grove');
});

test('a roll dodges harm', () => {
  const g = gameIn('valley');
  clearEnemies(g);
  g.update(DT, { ...NO_INPUT, roll: true });
  g.hurtHero(2, g.hero.x, g.hero.z + 1);
  assert.equal(g.hero.glow, 6);
});

test('saves read back the same, and damaged saves are refused', () => {
  const g = gameIn('grove', ['gale']);
  g.saved.keys = 2;
  g.save();
  const text = serializeProgress(g.progress);
  const back = parseProgress(text);
  assert.deepEqual(back, g.progress);
  assert.equal(parseProgress('{not json'), null);
  assert.equal(parseProgress(JSON.stringify({ ...newProgress(), version: 99 })), null);
  assert.equal(parseProgress(JSON.stringify({ ...newProgress(), area: 'moon' })), null);
});

test('Bramblewarden falls to gusts and the sword, and its beacon sends the hero home', () => {
  const g = gameIn('grove', ['gale']);
  clearEnemies(g);
  place(g, 7, 15, NORTH);
  g.hero.z -= 1.4;
  run(g, 0.1);
  const b = g.boss!;
  assert.ok(b.awake, 'warden wakes when the hero walks in');
  for (let i = 0; i < 400 && b.alive; i++) {
    g.hero.invuln = 99;
    besideBoss(g);
    g.enemies.forEach((e) => (e.alive = false));
    press(g, b.state === 'shield' ? 'item' : 'attack', 0.3);
    run(g, 0.5);
  }
  assert.equal(b.alive, false);
  assert.ok(g.saved.bossBeaten);
  const beacon = g.pickups.find((p) => p.kind === 'beacon')!;
  g.hero.x = beacon.x;
  g.hero.z = beacon.z;
  run(g, 0.1);
  assert.ok(g.progress.beacons[0]);
  assert.equal(g.progress.maxGlow, 8);
  while (g.dialog) press(g, 'attack', 0.05);
  run(g, 1);
  assert.equal(g.area.def.id, 'valley');
});

test('Kilnback topples when an ember finds its open eye', () => {
  const g = gameIn('ember', ['gale', 'sling']);
  clearEnemies(g);
  place(g, 8, 15, NORTH);
  run(g, 0.1);
  const b = g.boss!;
  assert.ok(b.awake);
  let toppled = false;
  for (let i = 0; i < 6000 && b.alive; i++) {
    g.hero.invuln = 99;
    besideBoss(g);
    g.progress.equipped = 'sling';
    if (b.state === 'topple') {
      toppled = true;
      press(g, 'attack', 0.05);
    } else if (eyeOpen(b) && g.hero.itemCool <= 0) {
      press(g, 'item', 0.05);
    } else {
      run(g, 0.05);
    }
  }
  assert.ok(toppled);
  assert.equal(b.alive, false);
});

test('the Gloam cannot be hurt in the dark, but falls with the fires lit', () => {
  const g = gameIn('spire', ['gale', 'sling']);
  clearEnemies(g);
  place(g, 8, 15, NORTH);
  run(g, 0.1);
  const b = g.boss!;
  assert.ok(b.awake);
  assert.ok(g.bossVeiled(), 'veiled with every fire out');
  const fires = [g.area.idx(2, 2), g.area.idx(2, 28), g.area.idx(8, 2), g.area.idx(8, 28)];
  for (let i = 0; i < 3000 && b.alive; i++) {
    g.hero.invuln = 99;
    g.enemies.forEach((e) => (e.alive = false));
    for (const f of fires) g.lightBrazier(f);
    besideBoss(g);
    if (b.state === 'down') press(g, 'attack', 0.05);
    else if (b.state === 'float' && g.hero.itemCool <= 0) {
      g.progress.equipped = 'gale';
      press(g, 'item', 0.05);
    } else run(g, 0.05);
  }
  assert.equal(b.alive, false);
  const beacon = g.pickups.find((p) => p.kind === 'beacon')!;
  g.hero.x = beacon.x;
  g.hero.z = beacon.z;
  run(g, 0.1);
  assert.ok(g.progress.finished);
  g.drainEvents();
  while (g.dialog) press(g, 'attack', 0.05);
  assert.ok(g.drainEvents().some((e) => e.type === 'ending'));
});
