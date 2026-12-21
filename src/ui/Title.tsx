import { useMemo, useState } from 'react';
import { CircleHelp, Music, Play, Sparkles, Volume2, VolumeX } from 'lucide-react';
import type { Progress } from '../game/progress.ts';
import { beaconCount } from '../game/progress.ts';
import type { Settings } from '../lib/storage.ts';
import { LanternMark } from './icons.tsx';
import HowTo from './HowTo.tsx';
import { isTouchDevice } from '../lib/storage.ts';

interface Props {
  saved: Progress | null;
  settings: Settings;
  onSettings: (s: Settings) => void;
  onContinue: () => void;
  onNew: () => void;
}

export default function Title({ saved, settings, onSettings, onContinue, onNew }: Props) {
  const [confirm, setConfirm] = useState(false);
  const [help, setHelp] = useState(false);
  const motes = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => ({
        left: `${(i * 53) % 100}%`,
        delay: `${(i * 1.7) % 9}s`,
        duration: `${9 + ((i * 3) % 7)}s`,
        size: 4 + (i % 3) * 2,
      })),
    [],
  );
  return (
    <main className="screen title-sky overflow-y-auto safe">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {motes.map((m, i) => (
          <span key={i} className="mote" style={{ left: m.left, animationDelay: m.delay, animationDuration: m.duration, width: m.size, height: m.size }} />
        ))}
        <svg className="absolute bottom-0 left-0 w-full" viewBox="0 0 1200 260" preserveAspectRatio="none" style={{ height: '34%' }}>
          <path d="M0 160 L120 110 L240 150 L380 70 L520 140 L640 100 L760 150 L900 60 L1040 130 L1200 90 L1200 260 L0 260 Z" fill="#2a1838" />
          <path d="M0 210 L160 170 L300 200 L460 160 L620 205 L780 170 L940 200 L1100 165 L1200 190 L1200 260 L0 260 Z" fill="#170d22" />
          <rect x="586" y="40" width="10" height="110" fill="#2a1838" />
          <path d="M576 40 L606 40 L591 10 Z" fill="#2a1838" />
        </svg>
      </div>
      <div className="relative mx-auto flex min-h-full w-full max-w-md flex-col items-center justify-center gap-5 px-5 py-8 text-center">
        <LanternMark size={88} />
        <div>
          <h1 className="text-5xl font-extrabold tracking-tight drop-shadow-[0_2px_12px_rgba(255,170,80,0.5)] sm:text-6xl">Emberfold</h1>
          <p className="mt-2 text-lg text-[#ffe2b8]">Relight the valley's three beacons</p>
        </div>
        <div className="flex w-full flex-col gap-2.5">
          {saved && (
            <button className="btn btn-primary w-full text-lg" onClick={onContinue} autoFocus>
              <Play size={20} /> Continue
              <span className="text-sm font-semibold opacity-80">({beaconCount(saved)} of 3 beacons)</span>
            </button>
          )}
          <button className={`btn w-full text-lg ${saved ? '' : 'btn-primary'}`} onClick={() => (saved ? setConfirm(true) : onNew())} autoFocus={!saved}>
            <Sparkles size={20} /> New journey
          </button>
          <button className="btn w-full" onClick={() => setHelp(true)}>
            <CircleHelp size={20} /> How to play
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button className="btn" aria-pressed={settings.sound} onClick={() => onSettings({ ...settings, sound: !settings.sound })}>
              {settings.sound ? <Volume2 size={18} /> : <VolumeX size={18} />} Sound {settings.sound ? 'on' : 'off'}
            </button>
            <button className="btn" aria-pressed={settings.music} onClick={() => onSettings({ ...settings, music: !settings.music })}>
              <Music size={18} /> Music {settings.music ? 'on' : 'off'}
            </button>
          </div>
          <button
            className="btn w-full text-sm"
            onClick={() => onSettings({ ...settings, quality: settings.quality === 'auto' ? 'low' : settings.quality === 'low' ? 'high' : 'auto' })}
          >
            Graphics: {settings.quality === 'auto' ? 'automatic' : settings.quality === 'low' ? 'lighter, for older phones' : 'sharpest'}
          </button>
        </div>
        <p className="text-xs text-[#e8d6c4]/80">
          A free, open-source game. Saves stay on this device.{' '}
          <a className="underline" href="https://github.com/bell-kevin/emberfold" target="_blank" rel="noreferrer">
            Source code
          </a>
        </p>
      </div>

      {confirm && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-3" role="dialog" aria-modal="true" aria-label="Start a new journey">
          <div className="panel rise w-full max-w-sm p-5 text-center">
            <h2 className="mb-2 text-xl font-extrabold">Start a new journey?</h2>
            <p className="mb-4 text-[var(--muted)]">Your saved journey on this device will be replaced.</p>
            <div className="flex flex-col gap-2">
              <button className="btn btn-primary" onClick={onNew}>
                Start a new journey
              </button>
              <button className="btn" onClick={() => setConfirm(false)} autoFocus>
                Keep my saved journey
              </button>
            </div>
          </div>
        </div>
      )}
      {help && <HowTo onClose={() => setHelp(false)} startTab={isTouchDevice() ? 'touch' : 'keys'} />}
    </main>
  );
}
