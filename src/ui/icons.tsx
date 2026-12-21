// Emberfold's own small drawings: the glow flame and the lantern mark.

export function FlameIcon({ fill, size = 26 }: { fill: 'full' | 'half' | 'empty'; size?: number }) {
  const path = 'M12 1.5c1.8 3.6 6 5.9 6 11.2A6 6 0 0 1 6 12.7c0-2.6 1.2-4.3 2.6-5.7.3 2 1.4 3.1 2.7 3.5C11.3 7 12 4.6 12 1.5z';
  const id = `half-${size}`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="1" y1="0" y2="0">
          <stop offset="50%" stopColor="#ffb347" />
          <stop offset="50%" stopColor="#3a3250" />
        </linearGradient>
        <linearGradient id="flame-full" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#ffe08a" />
          <stop offset="100%" stopColor="#ff7a2a" />
        </linearGradient>
      </defs>
      <path
        d={path}
        fill={fill === 'full' ? 'url(#flame-full)' : fill === 'half' ? `url(#${id})` : '#3a3250'}
        stroke="#1a1426"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The game's mark: a small lantern with a flame inside. */
export function LanternMark({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <radialGradient id="lm-glow" cx="50%" cy="58%" r="50%">
          <stop offset="0%" stopColor="#ffe9a8" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#ff9a3a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="lm-flame" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#fff1b0" />
          <stop offset="100%" stopColor="#ff8a2a" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="38" r="26" fill="url(#lm-glow)" />
      <path d="M26 8h12l-2 6h-8z" fill="#8a6a2a" />
      <path d="M32 2a4 4 0 0 1 4 4h-8a4 4 0 0 1 4-4z" fill="none" stroke="#8a6a2a" strokeWidth="2" />
      <rect x="18" y="14" width="28" height="4" rx="2" fill="#a07a34" />
      <rect x="20" y="18" width="24" height="30" rx="5" fill="rgba(255,230,170,0.18)" stroke="#a07a34" strokeWidth="2.5" />
      <path className="flicker" d="M32 24c2 4 6 6 6 11a6 6 0 0 1-12 0c0-3 1.4-4.6 3-6 .3 2 1.3 3 2.6 3.4C31.6 29.5 32 27 32 24z" fill="url(#lm-flame)" />
      <rect x="18" y="48" width="28" height="5" rx="2.5" fill="#a07a34" />
    </svg>
  );
}
