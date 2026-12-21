import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { Game } from '../game/game.ts';
import { groupDigit } from '../game/tiles.ts';

/** The map screen: the whole valley, or the rooms of a sanctum seen so far. */
export default function MapView({ game, onClose }: { game: Game; onClose: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const a = game.area;
  const saved = game.saved;
  const sanctum = a.def.kind === 'sanctum';

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const draw = () => {
      const box = canvas.parentElement!.getBoundingClientRect();
      const px = Math.max(4, Math.floor(Math.min(box.width / a.cols, box.height / a.rows)));
      const dpr = window.devicePixelRatio || 1;
      canvas.width = a.cols * px * dpr;
      canvas.height = a.rows * px * dpr;
      canvas.style.width = `${a.cols * px}px`;
      canvas.style.height = `${a.rows * px}px`;
      const g = canvas.getContext('2d')!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, a.cols * px, a.rows * px);
      const seen = new Set(saved.rooms);
      const known = (r: number, c: number) => {
        if (!sanctum || saved.chart) return true;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const ch = a.charAt(r + dr, c + dc);
            if (ch === null) continue;
            const room = a.roomOf[a.idx(r + dr, c + dc)];
            if (room >= 0 && seen.has(room)) return true;
          }
        }
        return false;
      };
      for (let r = 0; r < a.rows; r++) {
        for (let c = 0; c < a.cols; c++) {
          if (!known(r, c)) continue;
          const ch = a.charAt(r, c)!;
          const i = a.idx(r, c);
          const room = a.roomOf[i];
          const visited = room >= 0 && seen.has(room);
          let color = visited || !sanctum ? '#c9b896' : '#7d7464';
          if (ch === '#' || ch === '^') color = '#2c2638';
          else if (ch === 'T') color = '#3f6a3a';
          else if (ch === '~') color = '#3c7ac0';
          else if (ch === '%') color = '#e0622a';
          else if (ch === ',') color = '#e2cf9e';
          else if (ch === 'D') color = a.doors.has(i) ? '#c9b896' : '#9a6a2a';
          else if (ch === 'W') color = a.doors.has(i) ? '#c9b896' : '#8a4aa0';
          else if (ch === 'e') color = '#ffd27a';
          else if (groupDigit(ch) !== null) {
            const g2 = a.groupOf(ch);
            const open = a.solved.has(groupDigit(ch)!);
            color = g2?.style === 'bridge' ? (open ? '#a89a7a' : a.def.theme === 'ember' ? '#e0622a' : '#3c7ac0') : open ? '#c9b896' : '#6a6a78';
          } else if (ch === 'n' || ch === 's' || ch === 'L' || ch === 'w' || ch === 'f' || ch === 'x' || ch === 'r' || ch === 'u') color = '#a89a7a';
          if (ch === '#' && !sanctum) color = '#b05a3a';
          g.fillStyle = color;
          g.fillRect(c * px, r * px, px, px);
        }
      }
      const dot = (r: number, c: number, color: string, size = 0.7) => {
        g.fillStyle = color;
        g.beginPath();
        g.arc(c * px + px / 2, r * px + px / 2, (px * size) / 2, 0, Math.PI * 2);
        g.fill();
      };
      // Chests and the warden: with the Lodestone in a sanctum, always outside.
      if (!sanctum || saved.lodestone) {
        for (const [i] of a.chests) {
          if (a.opened.has(i)) continue;
          const { r, c } = a.cellOf(i);
          dot(r, c, '#ffcf4a', 0.9);
        }
        if (sanctum && a.bossCell >= 0 && !saved.bossBeaten) {
          const { r, c } = a.cellOf(a.bossCell);
          g.fillStyle = '#ff4a5a';
          g.beginPath();
          const cx = c * px + px / 2;
          const cy = r * px + px / 2;
          const s = px * 1.4;
          g.moveTo(cx, cy - s);
          g.lineTo(cx + s, cy);
          g.lineTo(cx, cy + s);
          g.lineTo(cx - s, cy);
          g.closePath();
          g.fill();
        }
      }
      if (!sanctum) {
        // Lit beacon stones glow.
        let n = 0;
        for (let r = 0; r < a.rows; r++) {
          for (let c = 0; c < a.cols; c++) {
            if (a.charAt(r, c) !== 'L') continue;
            dot(r, c, game.progress.beacons[n++] ? '#fff0a0' : '#4a4458', 1.1);
          }
        }
      }
      // The hero, as an arrow pointing the way they face.
      const hx = (game.hero.x / 2) * px;
      const hz = (game.hero.z / 2) * px;
      const f = game.hero.facing;
      const s = Math.max(6, px * 1.1);
      g.fillStyle = '#4ad0ff';
      g.strokeStyle = '#0a1a24';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(hx + Math.sin(f) * s, hz + Math.cos(f) * s);
      g.lineTo(hx + Math.sin(f + 2.5) * s * 0.7, hz + Math.cos(f + 2.5) * s * 0.7);
      g.lineTo(hx + Math.sin(f - 2.5) * s * 0.7, hz + Math.cos(f - 2.5) * s * 0.7);
      g.closePath();
      g.fill();
      g.stroke();
    };
    draw();
    window.addEventListener('resize', draw);
    return () => window.removeEventListener('resize', draw);
  }, [a, saved, sanctum, game]);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-3 safe" role="dialog" aria-modal="true" aria-label="Map">
      <div className="panel rise flex max-h-full w-full max-w-3xl flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
          <h2 className="min-w-0 text-lg font-extrabold">{a.def.name}</h2>
          <button className="btn !min-h-10 !px-3" onClick={onClose} aria-label="Close map">
            <X size={20} />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center p-3" style={{ height: 'min(70dvh, 640px)' }}>
          <canvas ref={ref} />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-white/10 px-4 py-2 text-sm text-[var(--muted)]">
          {sanctum ? (
            <>
              <span>{saved.chart ? 'Chart: every room shown' : 'Rooms you have walked into'}</span>
              <span>{saved.lodestone ? 'Lodestone: gold dots are chests, the red mark is the warden' : 'Find the Lodestone to see chests'}</span>
              <span>
                Keys: {saved.keys}
                {saved.seal ? ', Warden Seal' : ''}
              </span>
            </>
          ) : (
            <span>Gold dots are chests. Bright stones are lit beacons. Yellow cells are ways into the sanctums.</span>
          )}
        </div>
      </div>
    </div>
  );
}
