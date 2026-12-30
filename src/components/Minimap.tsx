import React, { useEffect, useRef, useState } from 'react';
import type { MinimapData } from '../game/types';

interface MinimapProps {
  getData: () => MinimapData | null;
  altitudeZone: string;
  onOpenMap?: () => void;
}

/**
 * Lightweight HTML5 2D Canvas tactical radar minimap.
 * Strictly ICON-ONLY (no text labels) so it stays crisp during driving & combat.
 * Rotates with player heading, shows building footprints, color-coded landmark icons,
 * highlighted active GPS waypoint pin, energy shards, Aero-Taxis, and vertical altitude bar.
 * Tap/click opens the full interactive City Map with icons + labels.
 */
export const Minimap: React.FC<MinimapProps> = ({ getData, altitudeZone, onOpenMap }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [zoomedOut, setZoomedOut] = useState(false);

  useEffect(() => {
    let raf = 0;
    const render = (now: number) => {
      const canvas = canvasRef.current;
      const data = getData();
      if (canvas && data) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          const r = Math.min(w - 16, h) * 0.46;
          const cx = (w - 14) * 0.5;
          const cy = h * 0.5;
          const range = zoomedOut ? 880 : 480;
          const scale = r / range;
          const pulse = 0.5 + 0.5 * Math.sin(now * 0.007);

          ctx.clearRect(0, 0, w, h);

          // Clipped circular radar dish
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(7, 13, 24, 0.84)';
          ctx.fill();
          ctx.clip();

          // Subtle concentric range rings
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
          ctx.lineWidth = 1;
          for (const f of [0.38, 0.72]) {
            ctx.beginPath();
            ctx.arc(cx, cy, r * f, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Rotate world relative to player heading (heading up!)
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(data.headingRad);

          // Subtle avenue road grid lines aligned with world road coordinates
          if (data.roadCoords && data.roadCoords.length > 0) {
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
            ctx.lineWidth = Math.max(1, 18 * scale);
            const span = range + 140;
            for (let i = 0; i < data.roadCoords.length; i++) {
              const rc = data.roadCoords[i];
              const lx = (rc - data.playerX) * scale;
              if (Math.abs(lx) <= span * scale) {
                ctx.beginPath();
                ctx.moveTo(lx, -span * scale);
                ctx.lineTo(lx, span * scale);
                ctx.stroke();
              }
              const lz = (rc - data.playerZ) * scale;
              if (Math.abs(lz) <= span * scale) {
                ctx.beginPath();
                ctx.moveTo(-span * scale, lz);
                ctx.lineTo(span * scale, lz);
                ctx.stroke();
              }
            }
          }

          // Building footprints (regular towers)
          ctx.fillStyle = 'rgba(100, 116, 139, 0.42)';
          for (let i = 0; i < data.buildings.length; i++) {
            const b = data.buildings[i];
            if (b.isBridge) continue;
            const dx = (b.x - data.playerX) * scale;
            const dz = (b.z - data.playerZ) * scale;
            if (dx * dx + dz * dz > (r + 36) * (r + 36)) continue;
            const bw = b.w * scale;
            const bd = b.d * scale;
            ctx.fillRect(dx - bw * 0.5, dz - bd * 0.5, bw, bd);
          }

          // Validated elevated sky-bridges & ramps
          ctx.fillStyle = 'rgba(56, 189, 248, 0.34)';
          for (let i = 0; i < data.buildings.length; i++) {
            const b = data.buildings[i];
            if (!b.isBridge) continue;
            const dx = (b.x - data.playerX) * scale;
            const dz = (b.z - data.playerZ) * scale;
            if (dx * dx + dz * dz > (r + 48) * (r + 48)) continue;
            const bw = b.w * scale;
            const bd = b.d * scale;
            ctx.fillRect(dx - bw * 0.5, dz - bd * 0.5, bw, bd);
          }

          // Icon-only blips (NO text labels on corner minimap!)
          for (let i = 0; i < data.blips.length; i++) {
            const blip = data.blips[i];
            let dx = (blip.x - data.playerX) * scale;
            let dz = (blip.z - data.playerZ) * scale;
            const d = Math.hypot(dx, dz);

            // Clamp key bearing markers cleanly to radar rim
            const shouldClamp =
              blip.kind === 'target' ||
              blip.kind === 'safehouse' ||
              blip.kind === 'rendezvous';
            if (d > r - 6) {
              if (shouldClamp) {
                dx = (dx / d) * (r - 6);
                dz = (dz / d) * (r - 6);
              } else {
                continue;
              }
            }

            if (blip.kind === 'safehouse') {
              // Cyan shield/home diamond
              ctx.save();
              ctx.translate(dx, dz);
              ctx.rotate(-data.headingRad);
              ctx.beginPath();
              ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
              ctx.fill();
              ctx.strokeStyle = '#22d3ee';
              ctx.lineWidth = 1.3;
              ctx.stroke();
              ctx.fillStyle = '#22d3ee';
              ctx.beginPath();
              ctx.moveTo(-2.8, 0.4);
              ctx.lineTo(0, -2.6);
              ctx.lineTo(2.8, 0.4);
              ctx.lineTo(2.2, 2.8);
              ctx.lineTo(-2.2, 2.8);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            } else if (blip.kind === 'modbay') {
              // Amber hex wrench badge
              ctx.save();
              ctx.translate(dx, dz);
              ctx.rotate(-data.headingRad);
              ctx.beginPath();
              ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
              ctx.fill();
              ctx.strokeStyle = '#f59e0b';
              ctx.lineWidth = 1.2;
              ctx.stroke();
              ctx.fillStyle = '#f59e0b';
              ctx.fillRect(-1.4, -2.2, 2.8, 4.4);
              ctx.restore();
            } else if (blip.kind === 'club') {
              // Magenta club circle badge
              ctx.save();
              ctx.translate(dx, dz);
              ctx.beginPath();
              ctx.arc(0, 0, 4.8, 0, Math.PI * 2);
              ctx.fillStyle = '#e879f9';
              ctx.fill();
              ctx.strokeStyle = '#0f172a';
              ctx.lineWidth = 1;
              ctx.stroke();
              ctx.restore();
            } else if (blip.kind === 'border') {
              // Red/green barrier bar icon
              ctx.save();
              ctx.translate(dx, dz);
              ctx.fillStyle = blip.color;
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 0.8;
              ctx.fillRect(-5.5, -2.2, 11, 4.4);
              ctx.strokeRect(-5.5, -2.2, 11, 4.4);
              ctx.restore();
            } else if (blip.kind === 'jetpack') {
              // Teal triangle icon
              ctx.save();
              ctx.translate(dx, dz);
              ctx.rotate(-data.headingRad);
              ctx.beginPath();
              ctx.moveTo(0, -3.6);
              ctx.lineTo(3.2, 2.8);
              ctx.lineTo(-3.2, 2.8);
              ctx.closePath();
              ctx.fillStyle = '#2dd4bf';
              ctx.fill();
              ctx.restore();
            } else if (blip.kind === 'rendezvous') {
              // Yellow pulsing beacon
              ctx.save();
              ctx.translate(dx, dz);
              ctx.beginPath();
              ctx.arc(0, 0, 4.5 + pulse * 1.8, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
              ctx.fill();
              ctx.beginPath();
              ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
              ctx.fillStyle = '#facc15';
              ctx.fill();
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 0.9;
              ctx.stroke();
              ctx.restore();
            } else if (blip.kind === 'target') {
              // Gold 4-point mission star
              ctx.save();
              ctx.translate(dx, dz);
              ctx.rotate(-data.headingRad);
              ctx.beginPath();
              for (let k = 0; k < 8; k++) {
                const a = (Math.PI / 4) * k - Math.PI / 2;
                const rr = k % 2 === 0 ? 5.2 : 2.1;
                const sx = Math.cos(a) * rr;
                const sy = Math.sin(a) * rr;
                if (k === 0) ctx.moveTo(sx, sy);
                else ctx.lineTo(sx, sy);
              }
              ctx.closePath();
              ctx.fillStyle = blip.color;
              ctx.fill();
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 0.8;
              ctx.stroke();
              ctx.restore();
            } else if (blip.kind === 'shard') {
              ctx.beginPath();
              ctx.arc(dx, dz, 2.3, 0, Math.PI * 2);
              ctx.fillStyle = blip.color;
              ctx.fill();
            } else if (blip.kind === 'taxi') {
              ctx.fillStyle = blip.color;
              ctx.fillRect(dx - 1.5, dz - 1.5, 3, 3);
            } else if (blip.kind === 'interceptor') {
              ctx.beginPath();
              ctx.arc(dx, dz, 3.8, 0, Math.PI * 2);
              ctx.fillStyle = blip.color;
              ctx.fill();
              ctx.strokeStyle = '#38bdf8';
              ctx.lineWidth = 1.2;
              ctx.stroke();
            } else if (blip.kind === 'scan_enemy') {
              ctx.save();
              ctx.translate(dx, dz);
              ctx.rotate(Math.PI * 0.25);
              ctx.fillStyle = blip.color;
              ctx.fillRect(-3.2, -3.2, 6.4, 6.4);
              ctx.strokeStyle = '#fff';
              ctx.lineWidth = 0.8;
              ctx.strokeRect(-3.2, -3.2, 6.4, 6.4);
              ctx.restore();
            } else if (blip.kind === 'scan_civ') {
              ctx.beginPath();
              ctx.arc(dx, dz, 3.0, 0, Math.PI * 2);
              ctx.fillStyle = blip.color;
              ctx.fill();
              ctx.strokeStyle = 'rgba(255,255,255,0.8)';
              ctx.lineWidth = 0.8;
              ctx.stroke();
            } else if (blip.kind === 'scan_camera') {
              ctx.beginPath();
              ctx.moveTo(dx, dz - 3.6);
              ctx.lineTo(dx + 3.4, dz + 2.8);
              ctx.lineTo(dx - 3.4, dz + 2.8);
              ctx.closePath();
              ctx.fillStyle = blip.color;
              ctx.fill();
            } else if (blip.kind === 'scan_loot') {
              ctx.beginPath();
              ctx.arc(dx, dz, 3.4, 0, Math.PI * 2);
              ctx.fillStyle = blip.color;
              ctx.fill();
              ctx.strokeStyle = '#ecfdf5';
              ctx.lineWidth = 1;
              ctx.stroke();
            }
          }

          // Active Autopilot / Selected Waypoint Pin + dashed route line
          if (data.autopilotTarget) {
            const adx = (data.autopilotTarget.x - data.playerX) * scale;
            const adz = (data.autopilotTarget.z - data.playerZ) * scale;
            const ad = Math.hypot(adx, adz);
            const clx = ad > r - 6 ? (adx / ad) * (r - 6) : adx;
            const clz = ad > r - 6 ? (adz / ad) * (r - 6) : adz;
            const pinCol = data.autopilotTarget.color ?? '#fbbf24';

            ctx.save();
            ctx.strokeStyle = pinCol;
            ctx.globalAlpha = 0.88;
            ctx.lineWidth = 1.6;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(clx, clz);
            ctx.stroke();
            ctx.restore();

            // Pulsing halo ring matching selected pin on Main Map
            ctx.beginPath();
            ctx.arc(clx, clz, 6.2 + pulse * 2.2, 0, Math.PI * 2);
            ctx.strokeStyle = pinCol;
            ctx.lineWidth = 1.5;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(clx, clz, 3.6, 0, Math.PI * 2);
            ctx.fillStyle = pinCol;
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1;
            ctx.stroke();
          }

          // Summoned incoming hovercar blip
          if (data.summonCarPos) {
            const sdx = (data.summonCarPos.x - data.playerX) * scale;
            const sdz = (data.summonCarPos.z - data.playerZ) * scale;
            const sd = Math.hypot(sdx, sdz);
            const sx = sd > r - 6 ? (sdx / sd) * (r - 6) : sdx;
            const sy = sd > r - 6 ? (sdz / sd) * (r - 6) : sdz;
            ctx.beginPath();
            ctx.arc(sx, sy, 4, 0, Math.PI * 2);
            ctx.fillStyle = '#34d399';
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1;
            ctx.stroke();
          }

          ctx.restore();
          ctx.restore();

          // Outer radar ring stroke
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.32)';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Center-locked player directional arrow
          ctx.save();
          ctx.translate(cx, cy);
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.moveTo(0, -6);
          ctx.lineTo(4.5, 4.5);
          ctx.lineTo(0, 2);
          ctx.lineTo(-4.5, 4.5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          // Side Vertical Altitude Bar (0m Ground -> Clouds 250m -> Upper Sky 480m)
          const barX = w - 10;
          const barTop = 10;
          const barH = h - 20;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
          ctx.fillRect(barX, barTop, 5, barH);

          const cTop = barTop + barH * (1 - 275 / data.maxAltitude);
          const cBot = barTop + barH * (1 - 225 / data.maxAltitude);
          ctx.fillStyle = 'rgba(226, 232, 240, 0.32)';
          ctx.fillRect(barX, cTop, 5, Math.max(3, cBot - cTop));

          const altRatio = Math.max(0, Math.min(1, data.playerY / data.maxAltitude));
          const fillH = Math.max(2, altRatio * barH);
          ctx.fillStyle = data.playerY > 258 ? '#fde047' : data.playerY < 20 ? '#34d399' : '#38bdf8';
          ctx.fillRect(barX, barTop + barH - fillH, 5, fillH);
        }
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [getData, zoomedOut]);

  return (
    <button
      type="button"
      onClick={() => (onOpenMap ? onOpenMap() : setZoomedOut((z) => !z))}
      className="flex flex-col items-center pointer-events-auto cursor-pointer group"
      title={onOpenMap ? 'Open City Map [M]' : 'Tap to toggle radar range'}
      aria-label={onOpenMap ? 'Open City Map' : 'Toggle radar zoom'}
    >
      <canvas
        ref={canvasRef}
        width={116}
        height={102}
        className="w-[78px] h-[68px] sm:w-[96px] sm:h-[84px] lg:w-[116px] lg:h-[102px] block transition-transform group-hover:scale-105"
      />
      <span className="text-[9px] sm:text-[10px] font-display text-white/80 tracking-wide -mt-0.5 whitespace-nowrap group-hover:text-sky-300">
        {altitudeZone} · {onOpenMap ? 'MAP [M]' : zoomedOut ? '880m' : '480m'}
      </span>
    </button>
  );
};
