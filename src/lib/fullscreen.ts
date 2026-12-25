// Full screen for phones.
//
// On a phone, the tap that starts, continues or resumes the game goes full
// screen, upright or sideways, and full screen stays when the phone turns.
// Turning a phone sideways also asks: the Fullscreen standard lets a page ask
// while the user is rotating the device. Where a browser refuses that, the
// first tap after turning sideways asks again as the finger lifts (browsers
// only count a touch as the player's own action once it ends), and the tap
// still reaches the game. A player who leaves full screen is left alone until
// they turn the phone or start playing again. The pause menu has a button.
//
// iPhone Safari has no full screen for pages (only for videos), so there
// nothing happens; adding the game to the Home Screen hides Safari's bars.
//
// The visible height is published as --app-h whether or not full screen is
// allowed, because some phone browsers (DuckDuckGo on Android among them)
// report 100dvh taller than what is actually on screen.

/** What the rules need from the browser; tests pass a stand-in. */
export interface FullscreenEnv {
  phone: () => boolean;
  sideways: () => boolean;
  isFull: () => boolean;
  enter: () => Promise<boolean>;
  leave: () => Promise<void>;
}

export interface FullscreenController {
  /** The phone turned (sideways or upright). Full screen stays either way. */
  onTurn: () => void;
  /** A tap ended. */
  onTouch: () => void;
  /** The tap that starts, continues or resumes the game. */
  onStart: () => void;
  /** The browser entered or left full screen. */
  onChange: () => void;
  /** The pause menu's button. */
  toggle: () => void;
}

export function makeController(env: FullscreenEnv): FullscreenController {
  // Set when the player left full screen: don't fight them.
  let declined = false;
  // Set while a request is on its way, so two events don't both ask, and the
  // full screen change it brings isn't taken for the player leaving.
  let asking = false;

  const ask = () => {
    if (asking || declined || env.isFull() || !env.phone()) return;
    asking = true;
    void env.enter().then(() => {
      asking = false;
    });
  };

  return {
    onTurn() {
      declined = false;
      if (env.sideways()) ask();
    },
    onTouch() {
      if (env.sideways()) ask();
    },
    onStart() {
      declined = false;
      ask();
    },
    onChange() {
      if (!env.isFull() && !asking) declined = true;
    },
    toggle() {
      if (env.isFull()) {
        declined = true;
        void env.leave();
      } else {
        declined = false;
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

/** Call from the tap that starts, continues or resumes the game. */
export function startFullscreen(): void {
  controller?.onStart();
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
  // Phones only: a finger for a pointer and a short side of 600 px or less.
  const coarse = window.matchMedia('(any-pointer: coarse)');
  const landscape = window.matchMedia('(orientation: landscape)');
  // The orientation itself, so the rotation event doesn't wait for the
  // media query to catch up with the new size.
  const turnedSideways = () => {
    const type = screen.orientation?.type;
    return type ? type.startsWith('landscape') : landscape.matches;
  };

  controller = makeController({
    phone: () => Math.min(screen.width, screen.height) <= 600 && coarse.matches,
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
  landscape.addEventListener('change', () => c.onTurn());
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
