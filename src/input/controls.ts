// Gathers the controls from the keyboard, the mouse, a gamepad and the
// on-screen touch controls into one InputFrame for each game frame.

import type { InputFrame } from '../game/game.ts';

export type Button = 'attack' | 'roll' | 'focus' | 'item' | 'swap';
export type MenuButton = 'pause' | 'map';

/** Shared with the touch controls, which write into it. */
export interface TouchState {
  stickX: number;
  stickY: number;
  /** Camera turn from dragging, in radians, not yet used. */
  turn: number;
  pressed: Set<Button>;
}

export function newTouchState(): TouchState {
  return { stickX: 0, stickY: 0, turn: 0, pressed: new Set() };
}

const KEY_BUTTONS: Record<string, Button> = {
  KeyJ: 'attack',
  Enter: 'attack',
  KeyK: 'roll',
  Space: 'roll',
  ShiftLeft: 'roll',
  KeyF: 'focus',
  KeyL: 'focus',
  Tab: 'focus',
  KeyE: 'item',
  KeyI: 'item',
  KeyQ: 'swap',
};

const KEY_MENU: Record<string, MenuButton> = {
  Escape: 'pause',
  KeyP: 'pause',
  KeyM: 'map',
};

export interface ControlsOptions {
  /** Called when a menu key or gamepad button is pressed. */
  onMenu: (b: MenuButton) => void;
  /** Turn speed multiplier for mouse and stick. */
  sensitivity: () => number;
  invert: () => boolean;
}

export class Controls {
  private down = new Set<string>();
  private pressed = new Set<Button>();
  private mouseTurn = 0;
  private padPrev: boolean[] = [];
  readonly touch: TouchState;
  private canvas: HTMLCanvasElement;
  private opts: ControlsOptions;
  private cleanup: (() => void)[] = [];
  /** True once the game is being played with a keyboard or mouse. */
  usedKeyboard = false;
  usedPad = false;

  constructor(canvas: HTMLCanvasElement, opts: ControlsOptions, touch: TouchState = newTouchState()) {
    this.touch = touch;
    this.canvas = canvas;
    this.opts = opts;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      this.usedKeyboard = true;
      const menu = KEY_MENU[e.code];
      if (menu && !e.repeat) {
        this.opts.onMenu(menu);
        e.preventDefault();
        return;
      }
      const b = KEY_BUTTONS[e.code];
      if (b) {
        if (!e.repeat) this.pressed.add(b);
        e.preventDefault();
      }
      if (e.code.startsWith('Arrow') || ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyC'].includes(e.code)) e.preventDefault();
      this.down.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => this.down.delete(e.code);
    const onBlur = () => this.down.clear();
    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement === this.canvas) this.mouseTurn -= e.movementX * 0.0035 * this.opts.sensitivity();
    };
    const onMouseDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      this.usedKeyboard = true;
      if (document.pointerLockElement !== this.canvas) {
        // The first click captures the mouse for looking around.
        void this.canvas.requestPointerLock?.();
        return;
      }
      if (e.button === 0) this.pressed.add('attack');
      if (e.button === 2) this.pressed.add('focus');
      if (e.button === 1) this.pressed.add('item');
    };
    const onContext = (e: Event) => e.preventDefault();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('pointerdown', onMouseDown);
    canvas.addEventListener('contextmenu', onContext);
    this.cleanup.push(
      () => window.removeEventListener('keydown', onKeyDown),
      () => window.removeEventListener('keyup', onKeyUp),
      () => window.removeEventListener('blur', onBlur),
      () => window.removeEventListener('mousemove', onMouseMove),
      () => canvas.removeEventListener('pointerdown', onMouseDown),
      () => canvas.removeEventListener('contextmenu', onContext),
    );
  }

  dispose(): void {
    for (const f of this.cleanup) f();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  /** Drops any presses made while the game was paused. */
  flush(): void {
    this.pressed.clear();
    this.touch.pressed.clear();
    this.touch.turn = 0;
    this.mouseTurn = 0;
  }

  /** Reads everything for this frame and clears the one-shot presses. */
  read(dt: number): InputFrame {
    const k = (c: string) => (this.down.has(c) ? 1 : 0);
    let mx = k('KeyD') - k('KeyA');
    let my = k('KeyW') - k('KeyS');
    let turn = (k('ArrowLeft') + k('KeyZ') - k('ArrowRight') - k('KeyC')) * 2.6 * dt;
    if (!this.down.has('KeyW') && !this.down.has('KeyS')) my += k('ArrowUp') - k('ArrowDown');
    const pressed = new Set(this.pressed);
    this.pressed.clear();

    // Gamepad.
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = Array.from(pads ?? []).find((p) => p && p.connected);
    if (pad) {
      const dz = (v: number) => (Math.abs(v) < 0.18 ? 0 : v);
      const ax = dz(pad.axes[0] ?? 0);
      const ay = dz(pad.axes[1] ?? 0);
      const rx = dz(pad.axes[2] ?? 0);
      if (ax || ay || rx) this.usedPad = true;
      mx += ax;
      my -= ay;
      turn -= rx * 2.8 * dt * this.opts.sensitivity();
      const map: [number, Button | MenuButton][] = [
        [0, 'attack'],
        [1, 'roll'],
        [2, 'item'],
        [3, 'swap'],
        [4, 'focus'],
        [5, 'focus'],
        [6, 'focus'],
        [7, 'focus'],
        [9, 'pause'],
        [8, 'map'],
      ];
      for (const [i, b] of map) {
        const now = !!pad.buttons[i]?.pressed;
        if (now && !this.padPrev[i]) {
          this.usedPad = true;
          if (b === 'pause' || b === 'map') this.opts.onMenu(b);
          else pressed.add(b);
        }
        this.padPrev[i] = now;
      }
      // D-pad moves too.
      if (pad.buttons[12]?.pressed) my += 1;
      if (pad.buttons[13]?.pressed) my -= 1;
      if (pad.buttons[14]?.pressed) mx -= 1;
      if (pad.buttons[15]?.pressed) mx += 1;
    }

    // Touch.
    mx += this.touch.stickX;
    my += this.touch.stickY;
    turn += this.touch.turn;
    this.touch.turn = 0;
    for (const b of this.touch.pressed) pressed.add(b);
    this.touch.pressed.clear();

    turn += this.mouseTurn;
    this.mouseTurn = 0;
    if (this.opts.invert()) turn = -turn;

    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    return {
      moveX: mx,
      moveY: my,
      turn,
      attack: pressed.has('attack'),
      roll: pressed.has('roll'),
      focus: pressed.has('focus'),
      item: pressed.has('item'),
      swap: pressed.has('swap'),
    };
  }
}
