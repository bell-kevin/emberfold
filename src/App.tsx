import { Suspense, lazy, useState } from 'react';
import { newProgress } from './game/progress.ts';
import type { Progress } from './game/progress.ts';
import { loadGame, loadSettings, saveGame, saveSettings } from './lib/storage.ts';
import type { Settings } from './lib/storage.ts';
import { setMusic, setSound, unlockAudio } from './audio/sound.ts';
import Title from './ui/Title.tsx';
import Crash, { NoPlay } from './ui/Crash.tsx';
import { hasWebGL2 } from './lib/webgl.ts';
import { startFullscreen } from './lib/fullscreen.ts';

// The 3D engine is only downloaded once a journey starts, so the title screen
// shows up quickly.
const GameScreen = lazy(() => import('./ui/GameScreen.tsx'));

export default function App() {
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [saved, setSaved] = useState<Progress | null>(() => loadGame());
  const [playing, setPlaying] = useState<Progress | null>(null);
  const [run, setRun] = useState(0);
  const [noGL, setNoGL] = useState(false);

  const changeSettings = (s: Settings) => {
    setSettings(s);
    saveSettings(s);
    setSound(s.sound);
    setMusic(s.music);
  };

  const start = (p: Progress) => {
    if (!hasWebGL2()) {
      setNoGL(true);
      return;
    }
    // On a phone, starting or continuing a journey goes full screen.
    startFullscreen();
    unlockAudio();
    setSound(settings.sound);
    setMusic(settings.music);
    setRun((n) => n + 1);
    setPlaying(p);
  };

  const quit = () => {
    setSaved(loadGame());
    setPlaying(null);
  };

  if (noGL) {
    return (
      <NoPlay
        title="Emberfold needs 3D graphics"
        body="This browser can't draw 3D graphics (WebGL 2), so the game can't start. Try a current version of Chrome, Firefox, Safari or Edge, and check that hardware acceleration is switched on in the browser's settings."
        onQuit={() => setNoGL(false)}
      />
    );
  }

  if (playing) {
    return (
      <Crash key={run} onQuit={quit}>
        <Suspense
          fallback={
            <div className="screen title-sky flex items-center justify-center text-lg font-bold" role="status">
              Lighting the lantern...
            </div>
          }
        >
          <GameScreen key={run} initial={playing} settings={settings} onSettings={changeSettings} onQuit={quit} />
        </Suspense>
      </Crash>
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
