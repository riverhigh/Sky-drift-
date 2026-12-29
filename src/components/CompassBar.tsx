import React from 'react';

interface CompassBarProps {
  headingDeg: number;
  targetBearingDeg: number;
  targetColor: 'cyan' | 'gold';
  targetDistance: number;
}

const CARDINALS: { deg: number; label: string }[] = [
  { deg: 0, label: 'N' },
  { deg: 45, label: 'NE' },
  { deg: 90, label: 'E' },
  { deg: 135, label: 'SE' },
  { deg: 180, label: 'S' },
  { deg: 225, label: 'SW' },
  { deg: 270, label: 'W' },
  { deg: 315, label: 'NW' },
];

function wrapDelta(deg: number): number {
  let d = ((deg + 180) % 360 + 360) % 360 - 180;
  if (d < -180) d += 360;
  return d;
}

export const CompassBar: React.FC<CompassBarProps> = ({
  headingDeg,
  targetBearingDeg,
  targetColor,
  targetDistance,
}) => {
  const halfSpan = 65; // degrees visible each side of center
  const clampedTarget = Math.max(-halfSpan, Math.min(halfSpan, targetBearingDeg));
  const targetPct = 50 + (clampedTarget / halfSpan) * 46;

  return (
    <div className="relative w-[min(360px,56vw)] h-11 flex flex-col items-center justify-start pointer-events-none select-none">
      <div className="relative w-full h-6 overflow-hidden border-b border-white/15">
        {CARDINALS.map((c) => {
          const delta = wrapDelta(c.deg - headingDeg);
          if (Math.abs(delta) > halfSpan) return null;
          const pct = 50 + (delta / halfSpan) * 46;
          const isMajor = c.label.length === 1;
          return (
            <div
              key={c.label}
              className="absolute bottom-0 flex flex-col items-center -translate-x-1/2"
              style={{ left: `${pct}%` }}
            >
              <span
                className={`font-display tabular-nums leading-none ${
                  isMajor ? 'text-[11px] font-semibold text-white/90' : 'text-[9px] text-white/45'
                }`}
              >
                {c.label}
              </span>
              <span
                className={`w-px mt-1 ${isMajor ? 'h-1.5 bg-white/60' : 'h-1 bg-white/25'}`}
              />
            </div>
          );
        })}

        {/* Active mission / beacon bearing marker */}
        <div
          className="absolute bottom-0 -translate-x-1/2 flex flex-col items-center"
          style={{ left: `${targetPct}%` }}
        >
          <span
            className={`w-2 h-2 rotate-45 mb-0.5 ${
              targetColor === 'gold' ? 'bg-amber-400' : 'bg-sky-400'
            }`}
          />
        </div>
      </div>

      <div className="mt-1 flex items-center gap-2 text-[11px] font-display tabular-nums text-white/75 tracking-wide">
        <span>{String(Math.round(headingDeg) % 360).padStart(3, '0')}°</span>
        <span aria-hidden="true" className="text-white/30">·</span>
        <span className={targetColor === 'gold' ? 'text-amber-300' : 'text-sky-300'}>
          {Math.round(targetDistance)}m
        </span>
      </div>
    </div>
  );
};
