import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { View } from '../src/render/view.ts';
import type { RendererLike } from '../src/render/view.ts';
import { NO_INPUT } from '../src/game/game.ts';
import { DT, gameIn, run } from './helpers.ts';
import type { AreaId } from '../src/game/types.ts';

// The 3D view can't draw without a browser, but it can still build every area
// and follow a game around, which catches mistakes in the scene code.
function stubRenderer(): RendererLike & { frames: number } {
  return {
    frames: 0,
    setPixelRatio() {},
    setSize() {},
    render(scene: THREE.Scene) {
      this.frames++;
      scene.updateMatrixWorld();
    },
    dispose() {},
  };
}

for (const id of ['valley', 'grove', 'ember', 'spire'] as AreaId[]) {
  test(`the 3D view builds ${id} and follows play there`, () => {
    const g = gameIn(id, ['gale', 'sling']);
    const r = stubRenderer();
    const view = new View(null, { lowPower: true }, r);
    view.resize(412, 860);
    for (let i = 0; i < 240; i++) {
      g.update(DT, { ...NO_INPUT, moveY: i < 90 ? 1 : 0, attack: i % 40 === 0, item: i % 50 === 25, roll: i === 100, focus: i === 120 });
      view.render(g, DT);
    }
    assert.equal(r.frames, 240);
    assert.ok(view.scene.children.length > 3);
    let meshes = 0;
    view.scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++;
    });
    assert.ok(meshes > 20, `${id} has things to see`);
  });
}

test('the 3D view keeps up through a boss fight and a move between areas', () => {
  const g = gameIn('grove', ['gale']);
  const view = new View(null, { lowPower: true }, stubRenderer());
  const c = g.area.centre(g.area.idx(7, 15));
  g.hero.x = c.x;
  g.hero.z = c.z;
  g.hero.invuln = 999;
  for (let i = 0; i < 600; i++) {
    g.hero.invuln = 999;
    g.update(DT, { ...NO_INPUT, item: i % 30 === 0, attack: i % 30 === 15 });
    view.render(g, DT);
  }
  assert.ok(g.boss?.awake);
  run(g, 0.1);
  g.enter('valley', 1);
  view.render(g, DT);
  assert.equal(g.area.def.id, 'valley');
});
