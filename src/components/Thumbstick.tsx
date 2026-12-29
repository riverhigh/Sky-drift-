import React, { useRef, useState } from 'react';

interface ThumbstickProps {
  onChange: (throttle: number, steer: number) => void;
  label?: string;
}

/**
 * Multi-touch virtual thumbstick for mobile flight & on-foot walking.
 * Uses pointerId capture so the right thumb can independently operate
 * altitude rockers and Boost at the same time.
 */
export const Thumbstick: React.FC<ThumbstickProps> = ({ onChange, label }) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });

  const maxRadius = 38;

  const updateFromPointer = (clientX: number, clientY: number) => {
    const base = baseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnob({ x: dx, y: dy, active: true });
    // Push up = positive throttle; push left = positive steer (left turn)
    onChange(-dy / maxRadius, -dx / maxRadius);
  };

  const handleDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return;
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromPointer(e.clientX, e.clientY);
  };

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateFromPointer(e.clientX, e.clientY);
  };

  const handleUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onChange(0, 0);
  };

  return (
    <div className="flex flex-col items-center gap-1 select-none touch-none">
      <div
        ref={baseRef}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
        className="relative w-28 h-28 rounded-full bg-slate-950/55 border border-white/25 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
      >
        {/* Inner deadzone cross */}
        <span className="absolute w-px h-14 bg-white/15 pointer-events-none" />
        <span className="absolute h-px w-14 bg-white/15 pointer-events-none" />

        {/* Movable thumb puck */}
        <div
          className={`w-12 h-12 rounded-full border-2 pointer-events-none transition-colors ${
            knob.active
              ? 'bg-sky-400/80 border-white'
              : 'bg-white/25 border-white/60'
          }`}
          style={{
            transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
          }}
        />
      </div>
      {label && (
        <span className="text-[10px] font-display text-white/65 tracking-wider">
          {label}
        </span>
      )}
    </div>
  );
};
