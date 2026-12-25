// Full screen for phones held sideways.
//
// Turning a phone sideways asks for full screen straight away: the Fullscreen
// standard lets a page ask while the user is rotating the device, and Chrome
// on Android allows it from the orientation change. Where a browser refuses
// that, the first tap after turning sideways asks again, as the finger lifts
// (browsers only count a touch as the player's own action once it ends); that
// tap still reaches the game. Turning the phone upright leaves full screen again. A
// player who leaves full screen while still sideways is left alone until they
// turn the phone upright and back.
//
// iPhone Safari has no full screen for pages (only for videos), so there
// nothing happens; adding the game to the Home Screen hides Safari's bars.
//
// The visible height is published as --app-h whether or not full screen is
// allowed, because some phone browsers (DuckDuckGo on Android among them)
// report 100dvh taller than what is actually on screen.

/** What the rules need from the browser; tests pass a stand-in. */
export interface FullscreenEnv {
  sideways: () => boolean;
  isFull: () => boolean;
  enter: () => Promise<boolean>;
  leave: () => Promise<void>;
}

export interface FullscreenController {
  /** The phone turned (sideways or upright). */
  onTurn: () => void;
  /** A finger touched the screen. */
  onTouch: () => void;
  /** The browser entered or left full screen. */
  onChange: () => void;
  /** The pause menu's button. */
  toggle: () => void;
}

export function makeController(env: FullscreenEnv): FullscreenController {
  // Set while full screen is ours, so turning upright only leaves what we entered.
  let automatic = false;
  // Set when the player left full screen while sideways: don't fight them.
  let declined = false;
  // Set while a request is on its way, so two events don't both ask.
  let asking = false;

  const ask = () => {
    if (asking || declined || env.isFull() || !env.sideways()) return;
    asking = true;
    automatic = true;
    void env.enter().then((ok) => {
      asking = false;
      if (!ok && !env.isFull()) automatic = false;
    });
  };

  return {
    onTurn() {
      if (env.sideways()) {
        ask();
      } else {
        declined = false;
        if (automatic && env.isFull()) void env.leave();
        automatic = false;
      }
    },
    onTouch() {
      ask();
    },
    onChange() {
      if (!env.isFull() && automatic && !asking) {
        automatic = false;
        if (env.sideways()) declined = true;
      }
    },
    toggle() {
      if (env.isFull()) {
        automatic = false;
        if (env.sideways()) declined = true;
        void env.leave();
      } else {
        declined = false;
        automatic = false;
        void env.enter();
      }
    },
  };
}

type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };
type FsEl = HTMLElement & { webkitRequestFullscreen?: (opts?: FullscreenOptions) => Promise<void> | void };

/** True where this browser lets a page go full screen (not iPhone Safari). */
export function fullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const root = document.documentElement as FsEl;
  const doc = document as FsDoc;
  return (typeof root.requestFullscreen === 'function' || typeof root.webkitRequestFullscreen === 'function') && doc.fullscreenEnabled !== false;
}

export function isFullscreen(): boolean {
  const doc = document as FsDoc;
  return !!(doc.fullscreenElement ?? doc.webkitFullscreenElement);
}

let controller: FullscreenController | null = null;

/** The pause menu's full screen button calls this. */
export function toggleFullscreen(): void {
  controller?.toggle();
}

/** Starts watching for the phone turning. Call once, when the page loads. */
export function setupFullscreen(): void {
  const root = document.documentElement as FsEl;
  const doc = document as FsDoc;

  const setHeight = () => {
    const h = window.visualViewport?.height ?? window.innerHeight;
    root.style.setProperty('--app-h', `${Math.round(h)}px`);
  };
  setHeight();
  window.addEventListener('resize', setHeight);
  window.visualViewport?.addEventListener('resize', setHeight);
  window.addEventListener('orientationchange', () => setTimeout(setHeight, 300));
  document.addEventListener('fullscreenchange', setHeight);

  if (!fullscreenSupported()) return;
  // Phones only: a coarse pointer and a short side when held sideways.
  const sideways = window.matchMedia('(orientation: landscape) and (max-height: 600px) and (any-pointer: coarse)');
  // The orientation itself, so the rotation event doesn't wait for the
  // media query to catch up with the new size.
  const turnedSideways = () => {
    const type = screen.orientation?.type;
    if (type) return type.startsWith('landscape') && Math.min(screen.width, screen.height) <= 600 && window.matchMedia('(any-pointer: coarse)').matches;
    return sideways.matches;
  };

  controller = makeController({
    sideways: turnedSideways,
    isFull: isFullscreen,
    enter: async () => {
      try {
        if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' });
        else await root.webkitRequestFullscreen?.();
        return true;
      } catch {
        return false;
      }
    },
    leave: async () => {
      try {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else await doc.webkitExitFullscreen?.();
      } catch {
        // Already out.
      }
    },
  });
  const c = controller;
  // Ask during the rotation itself, from both the newer and the older event.
  screen.orientation?.addEventListener('change', () => c.onTurn());
  window.addEventListener('orientationchange', () => c.onTurn());
  sideways.addEventListener('change', () => c.onTurn());
  // The first tap after turning sideways, if the rotation wasn't enough. It
  // listens as the finger lifts, because a browser lets a page go full screen
  // only once a touch has ended, not when it starts. Capture phase, and it
  // doesn't stop the touch reaching the game.
  const onLift = (e: Event) => {
    if (e instanceof PointerEvent && e.pointerType === 'mouse') return;
    // The full screen button decides for itself.
    if (e.target instanceof Element && e.target.closest('[data-fullscreen-toggle]')) return;
    c.onTouch();
  };
  window.addEventListener('pointerup', onLift, true);
  window.addEventListener('touchend', onLift, true);
  document.addEventListener('fullscreenchange', () => c.onChange());
  document.addEventListener('webkitfullscreenchange', () => c.onChange());
}
