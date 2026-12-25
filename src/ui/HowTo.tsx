import { useState } from 'react';
import { Gamepad2, Keyboard, Smartphone, X } from 'lucide-react';

type Tab = 'touch' | 'keys' | 'pad';

const CONTROLS: Record<Tab, [string, string][]> = {
  touch: [
    ['Move', 'Drag anywhere on the left half'],
    ['Look around', 'Drag on the right half'],
    ['Attack, talk, open', 'Sword button'],
    ['Roll', 'Roll button'],
    ['Use tool', 'Tool button'],
    ['Switch tool', 'Small arrows by the tool button'],
    ['Focus on a foe', 'Target button (again to let go)'],
    ['Map and pause', 'Buttons at the top right'],
  ],
  keys: [
    ['Move', 'W A S D'],
    ['Look around', 'Click the game, then move the mouse; or Z and C, or the left and right arrows'],
    ['Attack, talk, open', 'Left click, J or Enter'],
    ['Roll', 'Space, Shift or K'],
    ['Use tool', 'E, I or middle click'],
    ['Switch tool', 'Q'],
    ['Focus on a foe', 'Right click, F, L or Tab'],
    ['Map', 'M'],
    ['Pause', 'Esc or P'],
  ],
  pad: [
    ['Move', 'Left stick or D-pad'],
    ['Look around', 'Right stick'],
    ['Attack, talk, open', 'A (bottom button)'],
    ['Roll', 'B (right button)'],
    ['Use tool', 'X (left button)'],
    ['Switch tool', 'Y (top button)'],
    ['Focus on a foe', 'Either bumper or trigger'],
    ['Map', 'Back or View'],
    ['Pause', 'Start or Menu'],
  ],
};

export default function HowTo({ onClose, startTab = 'touch' }: { onClose: () => void; startTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(startTab);
  return (
    <div className="fill z-40 flex items-center justify-center bg-black/60 p-3 safe" role="dialog" aria-modal="true" aria-label="How to play">
      <div className="panel rise flex max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <h2 className="text-xl font-extrabold">How to play</h2>
          <button className="btn !min-h-10 !px-3" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <div className="overflow-y-auto px-4 py-3 text-[0.95rem] leading-relaxed">
          <p className="mb-3">
            The Gloam, a creeping dusk, has swallowed the three beacons of Emberfold Valley. You are Pell, the village lamplighter. Find the
            three sanctums, solve their puzzles, beat their wardens, and light the beacons again.
          </p>
          <div className="mb-2 flex flex-wrap gap-2" role="tablist">
            {(
              [
                ['touch', 'Touch', Smartphone],
                ['keys', 'Keyboard and mouse', Keyboard],
                ['pad', 'Gamepad', Gamepad2],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                className={`btn !min-h-10 !px-3 text-sm ${tab === id ? 'btn-primary' : ''}`}
                onClick={() => setTab(id)}
              >
                <Icon size={18} />
                {label}
              </button>
            ))}
          </div>
          <dl className="mb-4 grid gap-x-4 gap-y-1.5 sm:grid-cols-[auto_1fr]">
            {CONTROLS[tab].map(([what, how]) => (
              <div key={what} className="contents">
                <dt className="font-bold text-[var(--accent)]">{what}</dt>
                <dd className="mb-1 text-[var(--muted)] sm:mb-0">{how}</dd>
              </div>
            ))}
          </dl>
          <h3 className="mb-1 font-extrabold">Fighting</h3>
          <ul className="mb-3 list-disc space-y-1 pl-5">
            <li>Focus on a foe to keep it in view. You face it while you move, so you can circle and strike.</li>
            <li>Roll to slip past an attack. You cannot be hurt mid-roll.</li>
            <li>Thornbacks block blades with their bark shield. Hit them from the side, or knock the shield aside with a gust.</li>
            <li>Each warden has a weakness. Watch what it does, and think about which tool fits.</li>
          </ul>
          <h3 className="mb-1 font-extrabold">Tools</h3>
          <ul className="mb-3 list-disc space-y-1 pl-5">
            <li>
              <b>Gale Lantern:</b> a gust that pushes blocks from afar, turns wind wheels and knocks foes back.
            </li>
            <li>
              <b>Ember Sling:</b> a burning ember that lights braziers and strikes crystals and foes from afar.
            </li>
          </ul>
          <h3 className="mb-1 font-extrabold">Puzzles</h3>
          <ul className="mb-3 list-disc space-y-1 pl-5">
            <li>Walk into a block with a carved ring to push it. A block on a pressure plate stays there.</li>
            <li>Beating every foe in a room, filling its plates, lighting its braziers or turning its wheels opens its gates.</li>
            <li>Strike a crystal to swap which pillars stand, red or blue.</li>
            <li>A sanctum key opens one locked door. The Warden Seal opens the great door to the warden.</li>
            <li>The Chart shows every room of a sanctum on your map. The Lodestone marks its chests and the warden.</li>
            <li>Leave a room and come back to reset its blocks.</li>
          </ul>
          <h3 className="mb-1 font-extrabold">Your light</h3>
          <ul className="list-disc space-y-1 pl-5">
            <li>The flames at the top left are your glow. Foes sometimes drop motes of light that refill it.</li>
            <li>The lamp keeper in the village refills your glow and gives hints.</li>
            <li>The game saves by itself on this device whenever you go somewhere new, open a chest or solve a puzzle.</li>
            <li>
              On a phone, the game goes full screen when you start or resume it, or when you turn the phone sideways and tap, and it stays full
              screen when you turn the phone. The pause menu has a full screen button too. On an iPhone, add the game to your Home Screen from
              Safari's Share menu to play without Safari's bars.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
