import { useRef, useState } from 'react';
import type { PointerEvent as RPointerEvent, ReactNode } from 'react';
import { Crosshair, Flame, Repeat, Sword, Undo2, Wind } from 'lucide-react';
import type { Button, TouchState } from '../input/controls.ts';
import type { ToolId } from '../game/types.ts';

interface Props {
  /** The shared touch state the controls read each frame. */
  touchRef: { current: TouchState };
  equipped: ToolId | null;
  toolCount: number;
  focused: boolean;
  sensitivity: number;
}

const STICK = 56;

function Round({
  b,
  size,
  label,
  children,
  className = '',
  active = false,
  onPress,
}: {
  b: Button;
  size: number;
  label: string;
  children: ReactNode;
  className?: string;
  active?: boolean;
  onPress: (b: Button) => void;
}) {
  return (
    <button
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onPress(b);
      }}
      className={`touch-none pointer-events-auto absolute flex items-center justify-center rounded-full border-2 text-white shadow-lg backdrop-blur-sm active:scale-95 ${
        active ? 'border-[#ffcf4a] bg-[#ff9a3a]/70' : 'border-white/40 bg-black/35'
      } ${className}`}
      style={{ width: size, height: size }}
    >
      {children}
    </button>
  );
}

/**
 * On-screen controls: drag on the left half to move, drag on the right half
 * to look around, and press the round buttons at the bottom right.
 */
export default function TouchControls({ touchRef, equipped, toolCount, focused, sensitivity }: Props) {
  const [stick, setStick] = useState<{ x: number; y: number; ox: number; oy: number; dx: number; dy: number } | null>(null);
  const stickId = useRef<number | null>(null);
  const lookId = useRef<number | null>(null);
  const lookX = useRef(0);

  const onMoveDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (stickId.current !== null) return;
    stickId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    setStick({ x: e.clientX, y: e.clientY, ox: e.clientX - rect.left, oy: e.clientY - rect.top, dx: 0, dy: 0 });
  };
  const onMoveMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickId.current || !stick) return;
    let dx = e.clientX - stick.x;
    let dy = e.clientY - stick.y;
    const len = Math.hypot(dx, dy);
    if (len > STICK) {
      dx = (dx / len) * STICK;
      dy = (dy / len) * STICK;
    }
    touchRef.current.stickX = dx / STICK;
    touchRef.current.stickY = -dy / STICK;
    setStick({ ...stick, dx, dy });
  };
  const onMoveUp = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickId.current) return;
    stickId.current = null;
    touchRef.current.stickX = 0;
    touchRef.current.stickY = 0;
    setStick(null);
  };

  const onLookDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (lookId.current !== null) return;
    lookId.current = e.pointerId;
    lookX.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onLookMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookId.current) return;
    touchRef.current.turn -= (e.clientX - lookX.current) * 0.009 * sensitivity;
    lookX.current = e.clientX;
  };
  const onLookUp = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.pointerId === lookId.current) lookId.current = null;
  };

  const press = (b: Button) => touchRef.current.pressed.add(b);

  return (
    <div className="fill pointer-events-none z-10">
      <div
        className="touch-none pointer-events-auto absolute bottom-0 left-0 top-24 w-1/2"
        onPointerDown={onMoveDown}
        onPointerMove={onMoveMove}
        onPointerUp={onMoveUp}
        onPointerCancel={onMoveUp}
      >
        {stick ? (
          <>
            <div
              className="absolute rounded-full border-2 border-white/40 bg-white/10"
              style={{ left: stick.ox - STICK, top: stick.oy - STICK, width: STICK * 2, height: STICK * 2 }}
            />
            <div
              className="absolute rounded-full bg-white/60"
              style={{ left: stick.ox + stick.dx - 24, top: stick.oy + stick.dy - 24, width: 48, height: 48 }}
            />
          </>
        ) : (
          <div
            className="absolute bottom-8 rounded-full border-2 border-dashed border-white/25 p-6 text-xs text-white/50"
            style={{ width: 112, height: 112, left: 'calc(24px + env(safe-area-inset-left))' }}
          >
            <span className="flex h-full items-center justify-center text-center leading-tight">Drag to move</span>
          </div>
        )}
      </div>
      <div
        className="touch-none pointer-events-auto absolute bottom-0 right-0 top-24 w-1/2"
        onPointerDown={onLookDown}
        onPointerMove={onLookMove}
        onPointerUp={onLookUp}
        onPointerCancel={onLookUp}
      />
      <div className="absolute" style={{ width: 200, height: 200, bottom: 12, right: 'calc(12px + env(safe-area-inset-right))' }}>
        <Round onPress={press} b="attack" size={78} label="Attack, talk or open" className="bottom-0 right-0">
          <Sword size={34} />
        </Round>
        <Round onPress={press} b="roll" size={58} label="Roll" className="bottom-2 right-[92px]">
          <Undo2 size={26} />
        </Round>
        <Round onPress={press} b="focus" size={58} label={focused ? 'Stop focusing' : 'Focus on a foe'} className="bottom-[78px] right-[78px]" active={focused}>
          <Crosshair size={26} />
        </Round>
        {equipped && (
          <Round onPress={press} b="item" size={58} label={equipped === 'gale' ? 'Use the Gale Lantern' : 'Throw an ember'} className="bottom-[92px] right-2">
            {equipped === 'gale' ? <Wind size={26} /> : <Flame size={26} />}
          </Round>
        )}
        {toolCount > 1 && (
          <Round onPress={press} b="swap" size={40} label="Switch tool" className="bottom-[158px] right-0">
            <Repeat size={18} />
          </Round>
        )}
      </div>
    </div>
  );
}
