import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SWORD_REST, SWORD_SWING, heroModel } from '../src/render/models.ts';

// Pell's sword must stay in Pell's hand in every pose.
function worldOf(o: THREE.Object3D, local = new THREE.Vector3()): THREE.Vector3 {
  o.updateWorldMatrix(true, false);
  return local.applyMatrix4(o.matrixWorld);
}

function check(pose: string, setup: (m: ReturnType<typeof heroModel>) => void) {
  const m = heroModel();
  setup(m);
  m.root.updateMatrixWorld(true);
  const hand = worldOf(m.armR.children[1]);
  const grip = worldOf(m.sword.children[0]);
  const tip = worldOf(m.sword, new THREE.Vector3(0, 1.05, 0));
  assert.ok(hand.distanceTo(grip) < 0.12, `${pose}: grip is ${hand.distanceTo(grip).toFixed(2)} from the hand`);
  return { hand, grip, tip };
}

test('the sword stays in the hand at rest, walking and mid-swing', () => {
  const rest = check('rest', (m) => {
    m.sword.rotation.x = SWORD_REST;
  });
  assert.ok(rest.tip.z > 0.6, 'at rest the blade points ahead of Pell');
  assert.ok(rest.tip.y > 0, 'and stays above the ground');
  check('walking', (m) => {
    m.armR.rotation.set(0.5, 0, 0);
    m.sword.rotation.x = SWORD_REST;
  });
  const starts: number[] = [];
  for (const k of [0, 0.5, 1]) {
    const s = check(`swing ${k}`, (m) => {
      m.armR.rotation.set(-1.4, 1.3 - k * 2.8, 0);
      m.sword.rotation.x = SWORD_SWING;
    });
    assert.ok(Math.abs(s.tip.y - s.hand.y) < 0.4, `swing ${k}: blade held level`);
    starts.push(s.tip.x);
  }
  // The blade sweeps from one side of Pell to the other.
  assert.ok(starts[0] > 0.8 && starts[2] < -0.8, `sweep runs from ${starts[0].toFixed(2)} to ${starts[2].toFixed(2)}`);
});
