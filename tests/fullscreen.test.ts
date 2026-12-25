import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeController } from '../src/lib/fullscreen.ts';

// A pretend phone: it can be turned, and its browser may or may not allow
// full screen from a rotation without a touch.
function phone(allowOnTurn: boolean) {
  const p = {
    sideways: false,
    full: false,
    touching: false,
    turning: false,
    asks: 0,
    c: null as unknown as ReturnType<typeof makeController>,
  };
  p.c = makeController({
    sideways: () => p.sideways,
    isFull: () => p.full,
    enter: async () => {
      p.asks++;
      const ok = p.touching || (allowOnTurn && p.turning);
      if (ok) {
        p.full = true;
        queueMicrotask(() => p.c.onChange());
      }
      return ok;
    },
    leave: async () => {
      p.full = false;
      queueMicrotask(() => p.c.onChange());
    },
  });
  return p;
}

const settle = () => new Promise((r) => setTimeout(r, 0));

async function turn(p: ReturnType<typeof phone>, sideways: boolean) {
  p.sideways = sideways;
  p.turning = true;
  p.c.onTurn();
  p.c.onTurn(); // Browsers send more than one event for one turn.
  p.turning = false;
  await settle();
}

async function touch(p: ReturnType<typeof phone>) {
  p.touching = true;
  p.c.onTouch();
  p.touching = false;
  await settle();
}

test('turning sideways goes full screen where the browser allows it, and upright leaves it', async () => {
  const p = phone(true);
  await turn(p, true);
  assert.equal(p.full, true);
  assert.equal(p.asks, 1, 'asks once, even with two rotation events');
  await turn(p, false);
  assert.equal(p.full, false);
});

test('where turning alone is refused, the first touch sideways goes full screen', async () => {
  const p = phone(false);
  await turn(p, true);
  assert.equal(p.full, false);
  await touch(p);
  assert.equal(p.full, true);
  await turn(p, false);
  assert.equal(p.full, false);
});

test('touches while upright never go full screen', async () => {
  const p = phone(false);
  await touch(p);
  assert.equal(p.full, false);
  assert.equal(p.asks, 0);
});

test('a player who leaves full screen sideways is left alone until they turn again', async () => {
  const p = phone(false);
  await turn(p, true);
  await touch(p);
  assert.equal(p.full, true);
  // The player swipes out of full screen.
  p.full = false;
  p.c.onChange();
  await touch(p);
  assert.equal(p.full, false, 'not forced back in');
  await turn(p, false);
  await turn(p, true);
  await touch(p);
  assert.equal(p.full, true, 'a fresh turn sideways goes full screen again');
});

test('the pause menu button switches full screen either way', async () => {
  const p = phone(false);
  p.sideways = true;
  p.touching = true; // The button press is a touch.
  p.c.toggle();
  await settle();
  assert.equal(p.full, true);
  p.c.toggle();
  await settle();
  assert.equal(p.full, false);
  p.touching = false;
  await touch(p);
  assert.equal(p.full, false, 'leaving by the button counts as a choice');
});

test('full screen chosen by the button stays when the phone turns upright', async () => {
  const p = phone(false);
  p.touching = true;
  p.c.toggle();
  p.touching = false;
  await settle();
  assert.equal(p.full, true);
  await turn(p, false);
  assert.equal(p.full, true);
});
