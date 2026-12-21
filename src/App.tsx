import { Suspense, lazy, useState } from 'react';
import { newProgress } from './game/progress.ts';
import type { Progress } from './game/progress.ts';
import { loadGame, loadSettings, saveGame, saveSettings } from './lib/storage.ts';
import type { Settings } from './lib/storage.ts';
import { setMusic, setSound, unlockAudio } from './audio/sound.ts';
import Title from './ui/Title.tsx';

// The 3D engine is only downloaded once a journey starts, so the title screen
// shows up quickly.
const GameScreen = lazy(() => import('./ui/GameScreen.tsx'));

export default function App() {
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [saved, setSaved] = useState<Progress | null>(() => loadGame());
  const [playing, setPlaying] = useState<Progress | null>(null);
  const [run, setRun] = useState(0);

  const changeSettings = (s: Settings) => {
    setSettings(s);
    saveSettings(s);
    setSound(s.sound);
    setMusic(s.music);
  };

  const start = (p: Progress) => {
    unlockAudio();
    setSound(settings.sound);
    setMusic(settings.music);
    setRun((n) => n + 1);
    setPlaying(p);
  };

  if (playing) {
    return (
      <Suspense
        fallback={
          <div className="screen title-sky flex items-center justify-center text-lg font-bold" role="status">
            Lighting the lantern...
          </div>
        }
      >
        <GameScreen
        key={run}
        initial={playing}
        settings={settings}
        onSettings={changeSettings}
        onQuit={() => {
          setSaved(loadGame());
          setPlaying(null);
        }}
        />
      </Suspense>
    );
  }
  return (
    <Title
      saved={saved}
      settings={settings}
      onSettings={changeSettings}
      onContinue={() => saved && start(loadGame() ?? saved)}
      onNew={() => {
        const p = newProgress();
        saveGame(p);
        setSaved(p);
        start(p);
      }}
    />
  );
}
