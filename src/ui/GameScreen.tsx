import { useCallback, useEffect, useRef, useState } from 'react';
import { CircleHelp, Flame, KeyRound, Map as MapIcon, Pause, Play, House, Volume2, VolumeX, Music, Wind } from 'lucide-react';
import { Game } from '../game/game.ts';
import type { GameEvent } from '../game/game.ts';
import type { Progress } from '../game/progress.ts';
import { beaconCount } from '../game/progress.ts';
import { BOSS_NAMES } from '../game/bosses.ts';
import { View } from '../render/view.ts';
import { Controls, newTouchState } from '../input/controls.ts';
import type { MenuButton, TouchState } from '../input/controls.ts';
import { playMusic, playSfx, setMusic, setSound, unlockAudio } from '../audio/sound.ts';
import { isTouchDevice, lowPowerDevice, saveGame } from '../lib/storage.ts';
import type { Settings } from '../lib/storage.ts';
import TouchControls from './TouchControls.tsx';
import MapView from './MapView.tsx';
import HowTo from './HowTo.tsx';
import { FlameIcon } from './icons.tsx';
import { fullscreenSupported, isFullscreen, startFullscreen, toggleFullscreen } from '../lib/fullscreen.ts';

interface Props {
  initial: Progress;
  settings: Settings;
  onSettings: (s: Settings) => void;
  onQuit: () => void;
}

interface Hud {
  glow: number;
  maxGlow: number;
  sanctum: boolean;
  keys: number;
  seal: boolean;
  equipped: Progress['equipped'];
  toolCount: number;
  focused: boolean;
  dialog: string | null;
  dialogMore: boolean;
  boss: { name: string; hp: number; max: number; veiled: boolean } | null;
  fade: number;
}

const SOUNDS = new Set([
  'swing',
  'hit',
  'clang',
  'hurt',
  'defeat',
  'pickup',
  'chest',
  'door',
  'locked',
  'solve',
  'crystal',
  'gust',
  'sling',
  'light',
  'wheel',
  'push',
  'roll',
  'focus',
  'unfocus',
  'boss-start',
  'boss-defeat',
  'beacon',
  'down',
]);

function hudOf(g: Game): Hud {
  const b = g.boss;
  return {
    glow: g.hero.glow,
    maxGlow: g.progress.maxGlow,
    sanctum: g.area.def.kind === 'sanctum',
    keys: g.keys,
    seal: g.saved.seal,
    equipped: g.progress.equipped,
    toolCount: g.progress.tools.length,
    focused: g.focusId !== null,
    dialog: g.dialog ? g.dialog.pages[g.dialog.page] : null,
    dialogMore: g.dialog ? g.dialog.page < g.dialog.pages.length - 1 : false,
    boss: b && b.awake && b.alive ? { name: BOSS_NAMES[b.kind], hp: b.hp, max: b.maxHp, veiled: g.bossVeiled() } : null,
    fade: Math.round(g.fade * 20) / 20,
  };
}

function formatTime(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

export default function GameScreen({ initial, settings, onSettings, onQuit }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [game] = useState(() => new Game(initial));
  const touchRef = useRef<TouchState>(newTouchState());
  const settingsRef = useRef(settings);
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<{ text: string; key: number } | null>(null);
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null);
  const [paused, setPaused] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [down, setDown] = useState(false);
  const [ending, setEnding] = useState(false);
  const blockedRef = useRef(false);
  const showTouch = settings.touch === 'on' || (settings.touch === 'auto' && isTouchDevice());

  useEffect(() => {
    settingsRef.current = settings;
    setSound(settings.sound);
    setMusic(settings.music);
  }, [settings]);

  const blocked = paused || mapOpen || help || down || ending;
  useEffect(() => {
    blockedRef.current = blocked;
  }, [blocked]);

  const onMenu = useCallback((b: MenuButton) => {
    if (b === 'pause') {
      setMapOpen(false);
      setHelp(false);
      setPaused((p) => !p);
    } else {
      setMapOpen((m) => !m);
    }
  }, []);

  // Start the game, the 3D view and the controls once, and run the frame loop.
  useEffect(() => {
    const canvas = canvasRef.current!;
    const view = new View(canvas, { lowPower: lowPowerDevice(settingsRef.current) });
    const controls = new Controls(canvas, {
      onMenu,
      sensitivity: () => settingsRef.current.sensitivity,
      invert: () => settingsRef.current.invert,
    }, touchRef.current);

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      view.resize(Math.max(1, Math.floor(r.width)), Math.max(1, Math.floor(r.height)));
    };
    resize();
    window.addEventListener('resize', resize);
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let lastHud = '';
    let bannerKey = 0;
    let saveTimer: ReturnType<typeof setTimeout> | null = null;
    const STEP = 1 / 60;

    const musicFor = () => {
      const b = game.boss;
      if (b && b.awake && b.alive) return 'boss';
      if (game.area.def.kind === 'overworld') return 'valley';
      if (game.saved.bossBeaten) return 'calm';
      return game.area.def.theme;
    };

    const handle = (e: GameEvent) => {
      if (e.type === 'sound' && e.sound) playSfx(e.sound);
      else if (SOUNDS.has(e.type)) playSfx(e.type);
      switch (e.type) {
        case 'area':
          bannerKey++;
          setBanner({ text: e.text ?? '', key: bannerKey });
          break;
        case 'solve':
        case 'toast':
          if (e.text) {
            bannerKey++;
            setToast({ text: e.text, key: bannerKey });
          }
          break;
        case 'boss-defeat':
          bannerKey++;
          setToast({ text: `${e.text} is beaten!`, key: bannerKey });
          break;
        case 'save':
          if (saveTimer) clearTimeout(saveTimer);
          saveTimer = setTimeout(() => saveGame(game.progress), 250);
          break;
        case 'down':
          setTimeout(() => setDown(true), 1100);
          break;
        case 'ending':
          saveGame(game.progress);
          setEnding(true);
          break;
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!blockedRef.current) {
        acc += dt;
        let steps = 0;
        while (acc >= STEP && steps < 5) {
          const input = controls.read(STEP);
          game.update(STEP, input);
          acc -= STEP;
          steps++;
        }
        if (steps === 5) acc = 0;
        for (const e of game.drainEvents()) handle(e);
      } else {
        controls.flush();
        acc = 0;
      }
      playMusic(musicFor());
      view.render(game, blockedRef.current ? 0 : dt);
      const h = hudOf(game);
      const key = JSON.stringify(h);
      if (key !== lastHud) {
        lastHud = key;
        setHud(h);
      }
    };
    raf = requestAnimationFrame(frame);

    const onHide = () => {
      if (document.hidden) {
        setPaused(true);
        saveGame(game.progress);
      }
    };
    const onLock = () => {
      if (!document.pointerLockElement && !blockedRef.current && controls.usedKeyboard) setPaused(true);
    };
    document.addEventListener('visibilitychange', onHide);
    document.addEventListener('pointerlockchange', onLock);
    const onUnload = () => saveGame(game.progress);
    window.addEventListener('pagehide', onUnload);

    return () => {
      cancelAnimationFrame(raf);
      if (saveTimer) clearTimeout(saveTimer);
      saveGame(game.progress);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pagehide', onUnload);
      document.removeEventListener('visibilitychange', onHide);
      document.removeEventListener('pointerlockchange', onLock);
      ro.disconnect();
      controls.dispose();
      view.dispose();
      playMusic('');
    };
    // The game starts once; later changes to `initial` don't restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (paused && document.pointerLockElement) document.exitPointerLock();
  }, [paused]);

  const advance = () => {
    unlockAudio();
    game.advanceDialog();
    playSfx('text');
  };

  const flames = [];
  if (hud) {
    for (let i = 0; i < hud.maxGlow / 2; i++) {
      const left = hud.glow - i * 2;
      flames.push(<FlameIcon key={i} fill={left >= 2 ? 'full' : left === 1 ? 'half' : 'empty'} size={26} />);
    }
  }

  return (
    <div className="screen touch-none" onPointerDown={unlockAudio}>
      <canvas ref={canvasRef} className="block h-full w-full" />

      {/* Fade between areas */}
      <div className="pointer-events-none fixed inset-0 bg-black" style={{ opacity: hud?.fade ?? 1 }} />

      {hud && (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-2 safe sm:p-3">
          <div className="min-w-0">
            <div className="flex max-w-[60vw] flex-wrap gap-0.5" aria-label={`Glow ${hud.glow / 2} of ${hud.maxGlow / 2} flames`}>
              {flames}
            </div>
            <div className="hud-text mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-bold">
              {hud.equipped && (
                <span className="inline-flex items-center gap-1">
                  {hud.equipped === 'gale' ? <Wind size={16} /> : <Flame size={16} />}
                  {hud.equipped === 'gale' ? 'Gale Lantern' : 'Ember Sling'}
                </span>
              )}
              {hud.sanctum && (
                <span className="inline-flex items-center gap-1">
                  <KeyRound size={16} /> {hud.keys}
                  {hud.seal ? ' and the Warden Seal' : ''}
                </span>
              )}
            </div>
          </div>
          <div className="pointer-events-auto flex shrink-0 gap-2">
            <button className="btn !min-h-11 !px-3" aria-label="Map" onClick={() => setMapOpen(true)}>
              <MapIcon size={20} />
            </button>
            <button className="btn !min-h-11 !px-3" aria-label="Pause" onClick={() => setPaused(true)}>
              <Pause size={20} />
            </button>
          </div>
        </div>
      )}

      {hud?.boss && (
        <div className="pointer-events-none fixed inset-x-0 top-[4.6rem] z-20 flex justify-center px-3 sm:top-4">
          <div className="w-full max-w-sm text-center">
            <div className="hud-text mb-1 text-sm font-extrabold tracking-wide">
              {hud.boss.name}
              {hud.boss.veiled ? ' (hidden in the dark)' : ''}
            </div>
            <div className="h-3 overflow-hidden rounded-full border border-white/40 bg-black/50">
              <div className="h-full bg-gradient-to-r from-[#ff4a5a] to-[#ff9a3a] transition-all" style={{ width: `${(hud.boss.hp / hud.boss.max) * 100}%` }} />
            </div>
          </div>
        </div>
      )}

      {banner && (
        <div key={banner.key} className="pointer-events-none fixed inset-x-0 top-[34%] z-10 flex justify-center px-4">
          <div className="hud-text text-center text-3xl font-extrabold tracking-wide sm:text-4xl" style={{ animation: 'rise 0.4s ease-out, fadeout 3.2s ease-in forwards' }}>
            {banner.text}
          </div>
        </div>
      )}

      {toast && (
        <div key={toast.key} className="pointer-events-none fixed inset-x-0 top-[22%] z-10 flex justify-center px-4">
          <div className="panel max-w-md px-4 py-2 text-center text-base font-bold" style={{ animation: 'rise 0.25s ease-out, fadeout 3.4s ease-in forwards' }}>
            {toast.text}
          </div>
        </div>
      )}

      {showTouch && hud && !hud.dialog && !paused && !mapOpen && !down && !ending && (
        <TouchControls
          touchRef={touchRef}
          equipped={hud.equipped}
          toolCount={hud.toolCount}
          focused={hud.focused}
          sensitivity={settings.sensitivity}
        />
      )}

      {hud?.dialog && (
        <div className="fill z-20 flex items-end justify-center p-3 safe" onPointerDown={advance}>
          <div className="panel rise mb-2 w-full max-w-xl px-4 py-3 sm:mb-6" role="status">
            <p className="text-base leading-relaxed sm:text-lg">{hud.dialog}</p>
            <p className="mt-1 text-right text-sm text-[var(--muted)]">{hud.dialogMore ? 'Tap or press Attack to go on' : 'Tap or press Attack to close'}</p>
          </div>
        </div>
      )}

      {mapOpen && <MapView game={game} onClose={() => setMapOpen(false)} />}

      {paused && !help && (
        <div className="fill z-30 flex items-center justify-center bg-black/60 p-3 safe" role="dialog" aria-modal="true" aria-label="Paused">
          <div className="panel rise flex max-h-full w-full max-w-sm flex-col gap-2 overflow-y-auto p-4">
            <h2 className="text-2xl font-extrabold">Paused</h2>
            <p className="text-sm text-[var(--muted)]">
              {game.area.def.name}. Beacons lit: {beaconCount(game.progress)} of 3. Time played: {formatTime(game.progress.time)}.
            </p>
            <button
              className="btn btn-primary"
              onClick={() => {
                startFullscreen();
                setPaused(false);
              }}
            >
              <Play size={18} /> Resume
            </button>
            <button className="btn" onClick={() => setHelp(true)}>
              <CircleHelp size={18} /> How to play
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button className="btn" aria-pressed={settings.sound} onClick={() => onSettings({ ...settings, sound: !settings.sound })}>
                {settings.sound ? <Volume2 size={18} /> : <VolumeX size={18} />} Sound {settings.sound ? 'on' : 'off'}
              </button>
              <button className="btn" aria-pressed={settings.music} onClick={() => onSettings({ ...settings, music: !settings.music })}>
                <Music size={18} /> Music {settings.music ? 'on' : 'off'}
              </button>
            </div>
            <label className="flex flex-col gap-1 text-sm font-bold">
              Camera turn speed
              <input
                type="range"
                min={0.5}
                max={2}
                step={0.1}
                value={settings.sensitivity}
                onChange={(e) => onSettings({ ...settings, sensitivity: Number(e.target.value) })}
              />
            </label>
            <button className="btn" aria-pressed={settings.invert} onClick={() => onSettings({ ...settings, invert: !settings.invert })}>
              Camera turn: {settings.invert ? 'reversed' : 'normal'}
            </button>
            {fullscreenSupported() && (
              <button
                className="btn"
                data-fullscreen-toggle
                onClick={() => {
                  toggleFullscreen();
                  setPaused(false);
                }}
              >
                {isFullscreen() ? 'Leave full screen' : 'Full screen'}
              </button>
            )}
            <button
              className="btn"
              onClick={() => onSettings({ ...settings, touch: settings.touch === 'auto' ? (isTouchDevice() ? 'off' : 'on') : settings.touch === 'on' ? 'off' : 'on' })}
            >
              On-screen controls: {showTouch ? 'shown' : 'hidden'}
            </button>
            <button
              className="btn"
              onClick={() => {
                saveGame(game.progress);
                onQuit();
              }}
            >
              <House size={18} /> Save and go to the title
            </button>
            <p className="text-xs text-[var(--muted)]">Your journey saves by itself on this device.</p>
          </div>
        </div>
      )}

      {help && <HowTo onClose={() => setHelp(false)} startTab={showTouch ? 'touch' : 'keys'} />}

      {down && (
        <div className="fill z-30 flex items-center justify-center bg-black/70 p-3 safe">
          <div className="panel rise w-full max-w-sm p-5 text-center">
            <h2 className="mb-2 text-2xl font-extrabold">Your light went out</h2>
            <p className="mb-4 text-[var(--muted)]">Pell wakes at the last doorway, glow refilled. Everything you found is kept.</p>
            <button
              className="btn btn-primary w-full"
              autoFocus
              onClick={() => {
                startFullscreen();
                game.revive();
                setDown(false);
              }}
            >
              <Play size={18} /> Try again
            </button>
          </div>
        </div>
      )}

      {ending && (
        <div className="title-sky fill z-40 flex items-center justify-center overflow-y-auto p-4 safe">
          <div className="panel rise w-full max-w-md p-6 text-center">
            <h2 className="mb-2 text-3xl font-extrabold">Emberfold shines again</h2>
            <p className="mb-3 leading-relaxed">
              All three beacons burn. The dusk lifts from the valley, and the lamp keeper lights the village lanterns one by one in your honour.
            </p>
            <p className="mb-5 text-sm text-[var(--muted)]">Time played: {formatTime(game.progress.time)}. Thank you for playing Emberfold.</p>
            <div className="flex flex-col gap-2">
              <button className="btn btn-primary" onClick={() => setEnding(false)}>
                Keep exploring
              </button>
              <button className="btn" onClick={onQuit}>
                Back to the title
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
