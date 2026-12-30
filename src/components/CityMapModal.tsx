import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  Crosshair,
  Plus,
  Minus,
  Navigation,
  Trash2,
  Maximize2,
  PanelRightClose,
  PanelRightOpen,
  Shield,
  Wrench,
  Music,
  ShieldAlert,
  Flame,
  Radio,
  Star,
} from 'lucide-react';
import type { AutopilotDestination, MinimapData } from '../game/types';

interface CityMapModalProps {
  getData: () => MinimapData | null;
  onClose: () => void;
  onSetDestination: (dest: AutopilotDestination) => void;
  onClearRoute: () => void;
}

type MapPointItem = NonNullable<MinimapData['mapPoints']>[number];

type SelectedPoint = {
  x: number;
  z: number;
  y: number;
  label: string;
  subtitle: string;
  color: string;
  isPad?: boolean;
};

type Rect = { x: number; y: number; w: number; h: number };

type HitRegion = {
  pt: MapPointItem;
  iconX: number;
  iconY: number;
  iconR: number;
  labelRect: Rect | null;
};

const DISTRICTS: { x: number; z: number; name: string }[] = [
  { x: 0, z: -320, name: 'DOWNTOWN CORE' },
  { x: 300, z: -40, name: 'HARBOR EAST' },
  { x: -320, z: -40, name: 'INDUSTRIAL WEST' },
  { x: 145, z: 225, name: 'AEGIS HEIGHTS' },
  { x: -240, z: 210, name: 'UNDERWORLD WEST' },
  { x: 0, z: 750, name: 'ENTRY CORRIDOR' },
  { x: 0, z: 1180, name: 'DESERT HIGHWAY' },
];

function getLandmarkPriority(
  pt: MapPointItem,
  isSelected: boolean,
  isAutopilot: boolean
): number {
  if (isSelected || isAutopilot) return 100;
  switch (pt.kind) {
    case 'mission':
    case 'boost':
      return 92;
    case 'rendezvous':
      return 90;
    case 'safehouse':
      return 84;
    case 'club':
      return 80;
    case 'modbay':
      return 78;
    case 'border':
      return 74;
    case 'jetpack':
      return 58;
    case 'spot':
      return 42;
    case 'pad':
      return 28;
    default:
      return 20;
  }
}

function rectsOverlap(a: Rect, b: Rect, pad = 3): boolean {
  return (
    a.x - pad < b.x + b.w &&
    a.x + a.w + pad > b.x &&
    a.y - pad < b.y + b.h &&
    a.y + a.h + pad > b.y
  );
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const cr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + cr, y);
  ctx.lineTo(x + w - cr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + cr);
  ctx.lineTo(x + w, y + h - cr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - cr, y + h);
  ctx.lineTo(x + cr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - cr);
  ctx.lineTo(x, y + cr);
  ctx.quadraticCurveTo(x, y, x + cr, y);
  ctx.closePath();
}

/** Crisp category-matched canvas icons rendered on the full-screen map */
function drawLandmarkIcon(
  ctx: CanvasRenderingContext2D,
  kind: MapPointItem['kind'],
  x: number,
  y: number,
  color: string,
  radius: number
): void {
  ctx.save();
  ctx.translate(x, y);

  // Dark badge disc for high contrast against buildings/roads
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(2, 6, 23, 0.92)';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.9;
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const s = radius / 10;

  if (kind === 'safehouse') {
    // Shield + Home silhouette
    ctx.beginPath();
    ctx.moveTo(0, -5.8 * s);
    ctx.lineTo(4.8 * s, -3.5 * s);
    ctx.lineTo(4.2 * s, 1.5 * s);
    ctx.lineTo(0, 5.6 * s);
    ctx.lineTo(-4.2 * s, 1.5 * s);
    ctx.lineTo(-4.8 * s, -3.5 * s);
    ctx.closePath();
    ctx.fillStyle = `${color}38`;
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Inner house roof
    ctx.beginPath();
    ctx.moveTo(-2.6 * s, 0.2 * s);
    ctx.lineTo(0, -2.5 * s);
    ctx.lineTo(2.6 * s, 0.2 * s);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-1.7 * s, 0.1 * s, 3.4 * s, 2.7 * s);
  } else if (kind === 'modbay') {
    // Amber hex backing + wrench
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const hx = Math.cos(a) * 5.6 * s;
      const hy = Math.sin(a) * 5.6 * s;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.fillStyle = `${color}30`;
    ctx.fill();

    // Diagonal wrench glyph
    ctx.rotate(-Math.PI * 0.25);
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 1.8 * s;
    ctx.beginPath();
    ctx.moveTo(0, 4.2 * s);
    ctx.lineTo(0, -1.8 * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -2.8 * s, 2.2 * s, 0.65, Math.PI * 2 - 0.65);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5 * s;
    ctx.stroke();
  } else if (kind === 'club') {
    // Music / Hangar equalizer note icon
    ctx.fillStyle = '#fdf4ff';
    ctx.strokeStyle = '#fdf4ff';
    ctx.lineWidth = 1.45 * s;
    ctx.beginPath();
    ctx.ellipse(-2.1 * s, 2.9 * s, 2.0 * s, 1.5 * s, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(2.5 * s, 1.8 * s, 2.0 * s, 1.5 * s, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-0.4 * s, 2.6 * s);
    ctx.lineTo(-0.4 * s, -3.5 * s);
    ctx.lineTo(4.2 * s, -4.6 * s);
    ctx.lineTo(4.2 * s, 1.5 * s);
    ctx.stroke();
  } else if (kind === 'border') {
    // Barrier gate icon (posts + striped crossbar)
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-5.4 * s, -1.4 * s, 1.5 * s, 5.2 * s);
    ctx.fillRect(3.9 * s, -1.4 * s, 1.5 * s, 5.2 * s);
    ctx.fillStyle = color;
    ctx.fillRect(-5.8 * s, -3.2 * s, 11.6 * s, 2.8 * s);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-3.4 * s, -3.2 * s, 1.8 * s, 2.8 * s);
    ctx.fillRect(1.6 * s, -3.2 * s, 1.8 * s, 2.8 * s);
  } else if (kind === 'jetpack') {
    // Twin-thruster jetpack silhouette
    ctx.fillStyle = '#ccfbf1';
    ctx.fillRect(-3.4 * s, -3.8 * s, 2.4 * s, 5.4 * s);
    ctx.fillRect(1.0 * s, -3.8 * s, 2.4 * s, 5.4 * s);
    ctx.fillStyle = color;
    ctx.fillRect(-1.4 * s, -2.8 * s, 2.8 * s, 2.8 * s);
    // Exhaust flames
    ctx.beginPath();
    ctx.moveTo(-3.0 * s, 2.0 * s);
    ctx.lineTo(-2.2 * s, 5.4 * s);
    ctx.lineTo(-1.4 * s, 2.0 * s);
    ctx.moveTo(1.4 * s, 2.0 * s);
    ctx.lineTo(2.2 * s, 5.4 * s);
    ctx.lineTo(3.0 * s, 2.0 * s);
    ctx.fill();
  } else if (kind === 'rendezvous') {
    // Pulsing yellow desert beacon
    ctx.beginPath();
    ctx.arc(0, 0, 2.6 * s, 0, Math.PI * 2);
    ctx.fillStyle = '#fef9c3';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.arc(0, 0, 5.0 * s, -0.75, 0.75);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 5.0 * s, Math.PI - 0.75, Math.PI + 0.75);
    ctx.stroke();
  } else if (kind === 'mission' || kind === 'boost') {
    // Gold 4-point star / diamond waypoint
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 4) * i - Math.PI / 2;
      const rr = i % 2 === 0 ? 5.8 * s : 2.3 * s;
      const sx = Math.cos(a) * rr;
      const sy = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fillStyle = '#fef08a';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  } else if (kind === 'pad') {
    // Landing pad "H"
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(-2.6 * s, -3.4 * s);
    ctx.lineTo(-2.6 * s, 3.4 * s);
    ctx.moveTo(2.6 * s, -3.4 * s);
    ctx.lineTo(2.6 * s, 3.4 * s);
    ctx.moveTo(-2.6 * s, 0);
    ctx.lineTo(2.6 * s, 0);
    ctx.stroke();
  } else {
    // City spot dot/square badge
    ctx.fillStyle = color;
    ctx.fillRect(-3.1 * s, -3.1 * s, 6.2 * s, 6.2 * s);
  }

  ctx.restore();
}

export const CityMapModal: React.FC<CityMapModalProps> = ({
  getData,
  onClose,
  onSetDestination,
  onClearRoute,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const hitRegionsRef = useRef<HitRegion[]>([]);

  const viewRef = useRef({ cx: 0, cz: 40, zoom: 0.62 });
  const dragRef = useRef({ active: false, moved: false, lastX: 0, lastY: 0 });
  const [selected, setSelected] = useState<SelectedPoint | null>(null);
  const [legendOpen, setLegendOpen] = useState(true);
  const [filters, setFilters] = useState({
    pads: true,
    spots: true,
    jetpack: true,
    police: true,
    shards: true,
  });

  // Fit initial view cleanly on open (frames player + nearby key landmarks)
  useEffect(() => {
    const d = getData();
    if (!d) return;
    if (d.worldZone === 'desert') {
      const bz = d.borderZ ?? 850;
      viewRef.current.cx = 0;
      viewRef.current.cz = (bz + d.playerZ) * 0.5;
      viewRef.current.zoom = 0.54;
    } else {
      viewRef.current.cx = d.playerX;
      viewRef.current.cz = d.playerZ;
      viewRef.current.zoom = 0.68;
    }
    if (d.autopilotTarget) {
      setSelected({
        x: d.autopilotTarget.x,
        z: d.autopilotTarget.z,
        y: 60,
        label: d.autopilotTarget.name,
        subtitle: 'Active GPS Waypoint',
        color: d.autopilotTarget.color ?? '#fbbf24',
      });
    }
  }, [getData]);

  // Close with Escape (M hotkey is toggled at App level)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const worldToScreen = (
    wx: number,
    wz: number,
    w: number,
    h: number,
    baseScale: number
  ): [number, number] => {
    const v = viewRef.current;
    const s = baseScale * v.zoom;
    return [w * 0.5 + (wx - v.cx) * s, h * 0.5 + (wz - v.cz) * s];
  };

  const screenToWorld = (
    sx: number,
    sy: number,
    w: number,
    h: number,
    baseScale: number
  ): [number, number] => {
    const v = viewRef.current;
    const s = baseScale * v.zoom;
    return [v.cx + (sx - w * 0.5) / s, v.cz + (sy - h * 0.5) / s];
  };

  const applyWaypoint = useCallback(
    (pt: SelectedPoint, closeAfter = false) => {
      setSelected(pt);
      onSetDestination({
        name: pt.label,
        x: pt.x,
        y: pt.y,
        z: pt.z,
        isPad: pt.isPad,
        source: 'map',
      });
      if (closeAfter) onClose();
    },
    [onSetDestination, onClose]
  );

  // Live animated canvas render
  useEffect(() => {
    let raf = 0;
    const render = (now: number) => {
      const canvas = canvasRef.current;
      const wrap = wrapRef.current;
      const data = getData();
      if (canvas && wrap && data) {
        const rect = wrap.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const targetW = Math.max(200, Math.floor(rect.width * dpr));
        const targetH = Math.max(200, Math.floor(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          const w = rect.width;
          const h = rect.height;
          const baseScale = Math.min(w, h) / 760;
          const zoom = viewRef.current.zoom;
          const scale = baseScale * zoom;
          const pulse = 0.5 + 0.5 * Math.sin(now * 0.006);
          const borderZ = data.borderZ ?? 850;

          // Deep tactical dark-slate backdrop
          ctx.fillStyle = '#060c18';
          ctx.fillRect(0, 0, w, h);

          // Subtle warm desert tint south of Border Gate 04
          const [, borderScreenY] = worldToScreen(0, borderZ, w, h, baseScale);
          if (borderScreenY < h) {
            ctx.fillStyle = 'rgba(154, 109, 86, 0.14)';
            ctx.fillRect(0, Math.max(0, borderScreenY), w, h - Math.max(0, borderScreenY));
          }

          // World 200m coordinate grid
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
          ctx.lineWidth = 1;
          for (let g = -800; g <= 1600; g += 200) {
            if (g <= 800) {
              const [gx] = worldToScreen(g, 0, w, h, baseScale);
              ctx.beginPath();
              ctx.moveTo(gx, 0);
              ctx.lineTo(gx, h);
              ctx.stroke();
            }
            const [, gz] = worldToScreen(0, g, w, h, baseScale);
            ctx.beginPath();
            ctx.moveTo(0, gz);
            ctx.lineTo(w, gz);
            ctx.stroke();
          }

          // Outer 1600m x 1600m city grid perimeter
          const [blX, blZ] = worldToScreen(-800, -800, w, h, baseScale);
          const [trX, trZ] = worldToScreen(800, 800, w, h, baseScale);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(blX, blZ, trX - blX, trZ - blZ);

          // Road avenues inside city
          if (data.roadCoords && data.roadCoords.length > 0) {
            ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
            ctx.lineWidth = Math.max(2, 18 * scale);
            const [, cityTopY] = worldToScreen(0, -760, w, h, baseScale);
            const [, cityBotY] = worldToScreen(0, Math.min(borderZ, 760), w, h, baseScale);
            const [cityLeftX] = worldToScreen(-760, 0, w, h, baseScale);
            const [cityRightX] = worldToScreen(760, 0, w, h, baseScale);
            for (const rc of data.roadCoords) {
              const [rx] = worldToScreen(rc, 0, w, h, baseScale);
              ctx.beginPath();
              ctx.moveTo(rx, cityTopY);
              ctx.lineTo(rx, cityBotY);
              ctx.stroke();
              const [, rz] = worldToScreen(0, rc, w, h, baseScale);
              ctx.beginPath();
              ctx.moveTo(cityLeftX, rz);
              ctx.lineTo(cityRightX, rz);
              ctx.stroke();
            }
          }

          // 200m fortified entry corridor (borderZ - 200 -> borderZ) + endless desert highway
          const [hwX, corrStartY] = worldToScreen(0, borderZ - 200, w, h, baseScale);
          const [, hwEndY] = worldToScreen(0, 1750, w, h, baseScale);
          ctx.strokeStyle = 'rgba(251, 146, 60, 0.28)';
          ctx.lineWidth = Math.max(5, 24 * scale);
          ctx.beginPath();
          ctx.moveTo(hwX, corrStartY);
          ctx.lineTo(hwX, hwEndY);
          ctx.stroke();

          // Fortified corridor side walls
          const [cwL] = worldToScreen(-16, borderZ - 200, w, h, baseScale);
          const [cwR] = worldToScreen(16, borderZ - 200, w, h, baseScale);
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(cwL, corrStartY);
          ctx.lineTo(cwL, borderScreenY);
          ctx.moveTo(cwR, corrStartY);
          ctx.lineTo(cwR, borderScreenY);
          ctx.stroke();

          // Border Wall barrier line across z = borderZ
          const [bwLeft] = worldToScreen(-800, borderZ, w, h, baseScale);
          const [bwRight] = worldToScreen(800, borderZ, w, h, baseScale);
          const [gapLeft] = worldToScreen(-18, borderZ, w, h, baseScale);
          const [gapRight] = worldToScreen(18, borderZ, w, h, baseScale);
          ctx.strokeStyle = data.borderOpen ? 'rgba(34, 197, 94, 0.72)' : 'rgba(239, 68, 68, 0.85)';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(bwLeft, borderScreenY);
          ctx.lineTo(gapLeft, borderScreenY);
          ctx.moveTo(gapRight, borderScreenY);
          ctx.lineTo(bwRight, borderScreenY);
          ctx.stroke();

          // Buildings & towers
          ctx.fillStyle = 'rgba(51, 65, 85, 0.65)';
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
          ctx.lineWidth = 0.75;
          for (const b of data.buildings) {
            if (b.isBridge) continue;
            const [bx, bz] = worldToScreen(b.x, b.z, w, h, baseScale);
            const bw = b.w * scale;
            const bd = b.d * scale;
            if (bx + bw < 0 || bx - bw > w || bz + bd < 0 || bz - bd > h) continue;
            ctx.fillRect(bx - bw * 0.5, bz - bd * 0.5, bw, bd);
            ctx.strokeRect(bx - bw * 0.5, bz - bd * 0.5, bw, bd);
          }

          // Elevated sky-bridges (cyan translucent decks)
          ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
          for (const b of data.buildings) {
            if (!b.isBridge) continue;
            const [bx, bz] = worldToScreen(b.x, b.z, w, h, baseScale);
            const bw = b.w * scale;
            const bd = b.d * scale;
            ctx.fillRect(bx - bw * 0.5, bz - bd * 0.5, bw, bd);
          }

          // Subtle district names (scaled cleanly, hidden when very zoomed in to stay crisp)
          if (zoom < 1.8) {
            const distFont = Math.max(8.5, Math.min(11, Math.round(9.5 * (0.8 + zoom * 0.25))));
            ctx.font = `700 ${distFont}px Oxanium, system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = 'rgba(148, 163, 184, 0.36)';
            for (const dist of DISTRICTS) {
              const [dx, dz] = worldToScreen(dist.x, dist.z, w, h, baseScale);
              if (dx < -60 || dx > w + 60 || dz < -20 || dz > h + 20) continue;
              ctx.fillText(dist.name, dx, dz);
            }
          }

          // Dynamic blips (shards, taxis, police interceptors)
          for (const blip of data.blips) {
            if (blip.kind === 'shard' && !filters.shards) continue;
            if (blip.kind === 'interceptor' && !filters.police) continue;
            if (
              blip.kind === 'pad' ||
              blip.kind === 'safehouse' ||
              blip.kind === 'modbay' ||
              blip.kind === 'club' ||
              blip.kind === 'border' ||
              blip.kind === 'jetpack' ||
              blip.kind === 'rendezvous' ||
              blip.kind === 'target'
            ) {
              continue;
            }
            const [bx, bz] = worldToScreen(blip.x, blip.z, w, h, baseScale);
            if (bx < -20 || bx > w + 20 || bz < -20 || bz > h + 20) continue;

            if (blip.kind === 'shard') {
              ctx.fillStyle = blip.color;
              ctx.beginPath();
              ctx.arc(bx, bz, 2.8, 0, Math.PI * 2);
              ctx.fill();
            } else if (blip.kind === 'taxi') {
              ctx.fillStyle = '#fbbf24';
              ctx.fillRect(bx - 2, bz - 2, 4, 4);
            } else if (blip.kind === 'interceptor') {
              ctx.fillStyle = pulse > 0.5 ? '#ef4444' : '#38bdf8';
              ctx.beginPath();
              ctx.arc(bx, bz, 5, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1.2;
              ctx.stroke();
            } else {
              ctx.fillStyle = blip.color;
              ctx.beginPath();
              ctx.arc(bx, bz, 3.6, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // Autopilot route dashed line
          if (data.autopilotTarget) {
            const [px, pz] = worldToScreen(data.playerX, data.playerZ, w, h, baseScale);
            const [tx, tz] = worldToScreen(data.autopilotTarget.x, data.autopilotTarget.z, w, h, baseScale);
            const routeCol = data.autopilotTarget.color ?? '#fbbf24';
            ctx.save();
            ctx.strokeStyle = routeCol;
            ctx.globalAlpha = 0.88;
            ctx.lineWidth = 2.4;
            ctx.setLineDash([8, 6]);
            ctx.beginPath();
            ctx.moveTo(px, pz);
            ctx.lineTo(tx, tz);
            ctx.stroke();
            ctx.restore();

            ctx.beginPath();
            ctx.arc(tx, tz, 15 + pulse * 4, 0, Math.PI * 2);
            ctx.strokeStyle = routeCol;
            ctx.globalAlpha = 0.68;
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.globalAlpha = 1;
          }

          // Collect visible landmarks and sort by priority so important labels always win
          const rawPts = (data.mapPoints ?? []).filter((pt) => {
            if (pt.kind === 'pad' && !filters.pads) return false;
            if (pt.kind === 'spot' && !filters.spots) return false;
            if (pt.kind === 'jetpack' && !filters.jetpack) return false;
            return true;
          });

          const decorated = rawPts
            .map((pt) => {
              const isSelected = Boolean(
                selected && Math.hypot(selected.x - pt.x, selected.z - pt.z) < 4
              );
              const isAutopilot = Boolean(
                data.autopilotTarget &&
                  Math.hypot(data.autopilotTarget.x - pt.x, data.autopilotTarget.z - pt.z) < 6
              );
              return {
                pt,
                isSelected,
                isAutopilot,
                priority: getLandmarkPriority(pt, isSelected, isAutopilot),
              };
            })
            .sort((a, b) => a.priority - b.priority); // draw lowest first so highest sits on top

          const newHitRegions: HitRegion[] = [];

          // Pass 1: Draw all icons first
          for (const item of decorated) {
            const { pt, isSelected, isAutopilot } = item;
            const [mx, my] = worldToScreen(pt.x, pt.z, w, h, baseScale);
            if (mx < -80 || mx > w + 80 || my < -60 || my > h + 60) continue;

            const isMajor =
              pt.kind === 'safehouse' ||
              pt.kind === 'modbay' ||
              pt.kind === 'club' ||
              pt.kind === 'border' ||
              pt.kind === 'rendezvous' ||
              pt.kind === 'mission' ||
              pt.kind === 'boost';

            const iconR = isMajor
              ? Math.max(9.5, Math.min(12.5, 10.5 * (0.9 + zoom * 0.16)))
              : pt.kind === 'jetpack'
                ? 8.5
                : 7;

            if (isMajor || isAutopilot) {
              ctx.beginPath();
              ctx.arc(mx, my, iconR + 4 + pulse * 3, 0, Math.PI * 2);
              ctx.fillStyle = `${pt.color}2a`;
              ctx.fill();
            }

            if (isSelected || isAutopilot) {
              ctx.beginPath();
              ctx.arc(mx, my, iconR + 4, 0, Math.PI * 2);
              ctx.strokeStyle = isAutopilot ? '#fde047' : '#ffffff';
              ctx.lineWidth = 2;
              ctx.stroke();
            }

            drawLandmarkIcon(ctx, pt.kind, mx, my, pt.color, iconR);

            newHitRegions.push({
              pt,
              iconX: mx,
              iconY: my,
              iconR: iconR + 8,
              labelRect: null,
            });
          }

          // Pass 2: Draw crisp, pill-backed, NON-OVERLAPPING text labels in HIGH->LOW priority order
          const labelFontPx = Math.max(8.5, Math.min(11, Math.round((8.4 + zoom * 1.6) * 2) / 2));
          ctx.font = `700 ${labelFontPx}px Oxanium, system-ui, sans-serif`;
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'left';

          const placedRects: Rect[] = [];
          // Reserve player arrow spot so labels avoid covering player marker
          const [plX, plY] = worldToScreen(data.playerX, data.playerZ, w, h, baseScale);
          placedRects.push({ x: plX - 12, y: plY - 12, w: 24, h: 24 });

          const descending = [...decorated].reverse();
          for (const item of descending) {
            const { pt, isSelected, isAutopilot } = item;
            const [mx, my] = worldToScreen(pt.x, pt.z, w, h, baseScale);
            if (mx < -10 || mx > w + 10 || my < -10 || my > h + 10) continue;

            // Only show labels for pads/spots when zoomed in enough (or selected/waypoint)
            if (pt.kind === 'pad' && zoom < 1.15 && !isSelected && !isAutopilot) continue;
            if (pt.kind === 'spot' && zoom < 0.88 && !isSelected && !isAutopilot) continue;
            if (pt.kind === 'jetpack' && zoom < 0.56 && !isSelected && !isAutopilot) continue;

            const isMajor =
              pt.kind === 'safehouse' ||
              pt.kind === 'modbay' ||
              pt.kind === 'club' ||
              pt.kind === 'border' ||
              pt.kind === 'rendezvous' ||
              pt.kind === 'mission' ||
              pt.kind === 'boost';

            const iconR = isMajor
              ? Math.max(9.5, Math.min(12.5, 10.5 * (0.9 + zoom * 0.16)))
              : pt.kind === 'jetpack'
                ? 8.5
                : 7;

            const text = pt.label;
            const tw = ctx.measureText(text).width;
            const pillW = tw + 11;
            const pillH = Math.round(labelFontPx + 6);
            const gap = iconR + 5;

            const candidates: Rect[] = [
              { x: mx + gap, y: my - pillH * 0.5, w: pillW, h: pillH }, // right
              { x: mx - gap - pillW, y: my - pillH * 0.5, w: pillW, h: pillH }, // left
              { x: mx - pillW * 0.5, y: my + gap, w: pillW, h: pillH }, // below
              { x: mx - pillW * 0.5, y: my - gap - pillH, w: pillW, h: pillH }, // above
            ];

            let chosen: Rect | null = null;
            for (const cand of candidates) {
              if (cand.x < 4 || cand.x + cand.w > w - 4 || cand.y < 4 || cand.y + cand.h > h - 4) {
                continue;
              }
              const collides = placedRects.some((r) => rectsOverlap(cand, r, 3));
              if (!collides) {
                chosen = cand;
                break;
              }
            }

            // Always show selected/autopilot label even if tight
            if (!chosen && (isSelected || isAutopilot)) {
              chosen = candidates[0];
            }
            if (!chosen) continue;

            placedRects.push(chosen);

            // Pill background + colored accent border
            drawRoundedRect(ctx, chosen.x, chosen.y, chosen.w, chosen.h, 4);
            ctx.fillStyle = isAutopilot
              ? 'rgba(24, 18, 4, 0.94)'
              : 'rgba(2, 6, 23, 0.90)';
            ctx.fill();
            ctx.strokeStyle = isAutopilot ? '#fde047' : `${pt.color}bb`;
            ctx.lineWidth = isAutopilot || isSelected ? 1.5 : 1;
            ctx.stroke();

            // Subtle colored pip bar on left edge of label pill
            ctx.fillStyle = pt.color;
            ctx.fillRect(chosen.x + 1.5, chosen.y + 3, 2, chosen.h - 6);

            ctx.fillStyle = isAutopilot ? '#fef08a' : '#f8fafc';
            ctx.fillText(text, chosen.x + 6.5, chosen.y + chosen.h * 0.5 + 0.5);

            // Store label bounding box so tapping the pill ALSO selects/sets waypoint!
            const hit = newHitRegions.find(
              (hr) => hr.pt.x === pt.x && hr.pt.z === pt.z && hr.pt.label === pt.label
            );
            if (hit) hit.labelRect = chosen;
          }

          hitRegionsRef.current = newHitRegions;

          // Live Player Heading Cone + Arrow
          ctx.save();
          ctx.translate(plX, plY);
          ctx.rotate(-data.headingRad);
          const coneGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 38);
          coneGrad.addColorStop(0, 'rgba(56, 189, 248, 0.36)');
          coneGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = coneGrad;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, 38, -Math.PI * 0.5 - 0.45, -Math.PI * 0.5 + 0.45);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#f8fafc';
          ctx.strokeStyle = '#0ea5e9';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(0, -10);
          ctx.lineTo(7, 7);
          ctx.lineTo(0, 3.5);
          ctx.lineTo(-7, 7);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [getData, filters, selected]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = { active: true, moved: false, lastX: e.clientX, lastY: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active || !wrapRef.current) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    if (Math.hypot(dx, dy) > 3) dragRef.current.moved = true;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;

    const rect = wrapRef.current.getBoundingClientRect();
    const baseScale = Math.min(rect.width, rect.height) / 760;
    const scale = baseScale * viewRef.current.zoom;
    viewRef.current.cx -= dx / scale;
    viewRef.current.cz -= dy / scale;
  };

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const wasClick = dragRef.current.active && !dragRef.current.moved;
      dragRef.current.active = false;
      if (!wasClick || !wrapRef.current) return;

      const data = getData();
      if (!data) return;
      const rect = wrapRef.current.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const baseScale = Math.min(rect.width, rect.height) / 760;

      // Hit-test landmark icons OR pill-backed text labels (reverse order = highest priority first)
      const regions = hitRegionsRef.current;
      let matchedPt: MapPointItem | null = null;
      let bestDist = Infinity;

      for (let i = regions.length - 1; i >= 0; i--) {
        const hr = regions[i];
        const hitLabel =
          hr.labelRect &&
          sx >= hr.labelRect.x - 2 &&
          sx <= hr.labelRect.x + hr.labelRect.w + 2 &&
          sy >= hr.labelRect.y - 2 &&
          sy <= hr.labelRect.y + hr.labelRect.h + 2;
        if (hitLabel) {
          matchedPt = hr.pt;
          break;
        }
        const d = Math.hypot(sx - hr.iconX, sy - hr.iconY);
        if (d <= hr.iconR && d < bestDist) {
          bestDist = d;
          matchedPt = hr.pt;
        }
      }

      if (matchedPt) {
        applyWaypoint({
          x: matchedPt.x,
          z: matchedPt.z,
          y: matchedPt.y ?? 48,
          label: matchedPt.label,
          subtitle: matchedPt.subtitle ?? 'Landmark',
          color: matchedPt.color,
          isPad:
            matchedPt.kind === 'safehouse' ||
            matchedPt.kind === 'modbay' ||
            matchedPt.kind === 'pad' ||
            matchedPt.kind === 'club',
        });
      } else {
        const [wx, wz] = screenToWorld(sx, sy, rect.width, rect.height, baseScale);
        applyWaypoint({
          x: Math.round(wx),
          z: Math.round(wz),
          y: 65,
          label: 'CUSTOM PIN',
          subtitle: `${Math.round(wx)}m, ${Math.round(wz)}m`,
          color: '#fbbf24',
          isPad: false,
        });
      }
    },
    [getData, applyWaypoint]
  );

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const factor = e.deltaY < 0 ? 1.18 : 0.85;
    viewRef.current.zoom = Math.max(0.32, Math.min(3.6, viewRef.current.zoom * factor));
  };

  const handleFitAll = () => {
    const d = getData();
    if (d?.prologueActive) {
      viewRef.current.cx = 0;
      viewRef.current.cz = 480;
      viewRef.current.zoom = 0.36;
    } else {
      viewRef.current.cx = 0;
      viewRef.current.cz = 140;
      viewRef.current.zoom = 0.44;
    }
  };

  const liveData = getData();
  const distToSelected =
    selected && liveData
      ? Math.round(Math.hypot(selected.x - liveData.playerX, selected.z - liveData.playerZ))
      : 0;

  const findMajorPoint = (kind: MapPointItem['kind']) =>
    liveData?.mapPoints?.find((pt) => pt.kind === kind || (kind === 'mission' && pt.kind === 'boost'));

  const legendItems: {
    kind: MapPointItem['kind'];
    label: string;
    color: string;
    Icon: React.FC<{ className?: string }>;
    always?: boolean;
  }[] = [
    { kind: 'safehouse', label: 'AEGIS SAFE-01', color: '#22d3ee', Icon: Shield, always: true },
    { kind: 'modbay', label: 'MOD BAY', color: '#f59e0b', Icon: Wrench, always: true },
    { kind: 'club', label: 'HANGAR CLUB', color: '#e879f9', Icon: Music, always: true },
    {
      kind: 'border',
      label: liveData?.borderOpen ? 'BORDER (OPEN)' : 'BORDER GATE 04',
      color: liveData?.borderOpen ? '#22c55e' : '#ef4444',
      Icon: ShieldAlert,
      always: true,
    },
    { kind: 'jetpack', label: 'JET-RENT', color: '#2dd4bf', Icon: Flame, always: true },
    ...(liveData?.prologueActive
      ? [{ kind: 'rendezvous' as const, label: 'RENDEZVOUS', color: '#facc15', Icon: Radio, always: true }]
      : []),
    { kind: 'mission', label: 'MISSION / JOB', color: '#fbbf24', Icon: Star, always: true },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/92 backdrop-blur-md flex flex-col p-2 sm:p-3 select-none pointer-events-auto"
      role="dialog"
      aria-label="City Map"
    >
      {/* Slim Landscape Header */}
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10 shrink-0">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <div className="font-display text-xs sm:text-sm font-bold tracking-widest text-sky-300 whitespace-nowrap">
            NEO-HORIZON CITY MAP
          </div>
          <div className="hidden sm:block text-[10px] text-slate-400 truncate">
            Drag to pan · Tap any icon or label to set waypoint · [M] / [ESC]
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {liveData?.autopilotTarget && (
            <button
              type="button"
              onClick={() => {
                onClearRoute();
                setSelected(null);
              }}
              className="px-2 py-1 rounded text-[10px] font-display font-bold tracking-wider bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-200 flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" /> CLEAR
            </button>
          )}
          <button
            type="button"
            onClick={() => setLegendOpen((v) => !v)}
            className="h-7 px-2 rounded bg-white/10 hover:bg-white/20 border border-white/15 flex items-center gap-1 text-[10px] font-display font-bold tracking-wider text-slate-200 cursor-pointer"
            title={legendOpen ? 'Hide legend' : 'Show legend'}
          >
            {legendOpen ? (
              <PanelRightClose className="w-3.5 h-3.5" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">LEGEND</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-7 w-7 rounded bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white cursor-pointer"
            aria-label="Close map"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Content: Interactive Map Grid + Slim Right-Edge Legend */}
      <div className="flex-1 min-h-0 flex gap-2 pt-2">
        {/* Map Canvas Container */}
        <div
          ref={wrapRef}
          className="relative flex-1 min-w-0 min-h-0 rounded-lg overflow-hidden border border-sky-400/25 bg-[#060c18]"
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={() => {
              dragRef.current.active = false;
            }}
            onWheel={handleWheel}
            className="w-full h-full block touch-none cursor-grab active:cursor-grabbing"
          />

          {/* Compact Zoom / Fit / Center Controls */}
          <div className="absolute right-2.5 bottom-2.5 flex flex-col gap-1">
            <button
              type="button"
              onClick={() => {
                viewRef.current.zoom = Math.min(3.6, viewRef.current.zoom * 1.28);
              }}
              className="h-8 w-8 rounded bg-slate-900/90 hover:bg-slate-800 border border-white/20 text-white flex items-center justify-center cursor-pointer"
              aria-label="Zoom in"
              title="Zoom in"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                viewRef.current.zoom = Math.max(0.32, viewRef.current.zoom * 0.78);
              }}
              className="h-8 w-8 rounded bg-slate-900/90 hover:bg-slate-800 border border-white/20 text-white flex items-center justify-center cursor-pointer"
              aria-label="Zoom out"
              title="Zoom out"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleFitAll}
              className="h-8 w-8 rounded bg-slate-900/90 hover:bg-slate-800 border border-white/20 text-slate-200 flex items-center justify-center cursor-pointer"
              aria-label="Fit entire map"
              title="Fit entire map"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                const d = getData();
                if (d) {
                  viewRef.current.cx = d.playerX;
                  viewRef.current.cz = d.playerZ;
                }
              }}
              className="h-8 w-8 rounded bg-sky-500/25 hover:bg-sky-500/40 border border-sky-400/40 text-sky-200 flex items-center justify-center cursor-pointer"
              aria-label="Center on player"
              title="Center on player"
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Selected / Active Waypoint Confirmation Strip */}
          {selected && (
            <div className="absolute left-2.5 bottom-2.5 max-w-[270px] rounded-lg bg-slate-950/92 border border-white/20 px-2.5 py-2 shadow-2xl backdrop-blur-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div
                    className="font-display text-[11px] font-bold tracking-wider truncate flex items-center gap-1"
                    style={{ color: selected.color }}
                  >
                    <Navigation className="w-3 h-3 shrink-0" />
                    <span className="truncate">{selected.label}</span>
                  </div>
                  <div className="text-[10px] text-slate-300 truncate">
                    {selected.subtitle} · {distToSelected}m away
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="text-slate-400 hover:text-white cursor-pointer shrink-0"
                  aria-label="Dismiss selection"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-1.5 mt-1.5">
                <span className="text-[9px] font-display tracking-wider text-amber-300 bg-amber-500/15 border border-amber-400/35 px-1.5 py-0.5 rounded">
                  WAYPOINT LOCKED
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  className="ml-auto px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-[10px] font-bold tracking-wider cursor-pointer"
                >
                  RETURN
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Slim Collapsible Translucent Legend & Filters Bar (Right Edge — never blocks center grid) */}
        {legendOpen && (
          <aside className="w-[156px] sm:w-[178px] shrink-0 rounded-lg bg-slate-900/72 backdrop-blur-md border border-white/12 p-2 flex flex-col gap-2 overflow-y-auto">
            <div>
              <div className="font-display text-[9px] font-bold tracking-widest text-slate-400 mb-1">
                LANDMARKS · TAP TO PIN
              </div>
              <div className="flex flex-col gap-1">
                {legendItems.map(({ kind, label, color, Icon }) => {
                  const pt = findMajorPoint(kind);
                  const isActive =
                    pt &&
                    liveData?.autopilotTarget &&
                    Math.hypot(liveData.autopilotTarget.x - pt.x, liveData.autopilotTarget.z - pt.z) < 6;
                  return (
                    <button
                      key={kind}
                      type="button"
                      disabled={!pt}
                      onClick={() => {
                        if (!pt) return;
                        viewRef.current.cx = pt.x;
                        viewRef.current.cz = pt.z;
                        if (viewRef.current.zoom < 0.68) viewRef.current.zoom = 0.72;
                        applyWaypoint({
                          x: pt.x,
                          z: pt.z,
                          y: pt.y ?? 48,
                          label: pt.label,
                          subtitle: pt.subtitle ?? 'Landmark',
                          color: pt.color,
                          isPad:
                            pt.kind === 'safehouse' ||
                            pt.kind === 'modbay' ||
                            pt.kind === 'club',
                        });
                      }}
                      className={`w-full flex items-center gap-1.5 px-1.5 py-1 rounded text-left border transition ${
                        !pt
                          ? 'opacity-40 border-transparent cursor-default'
                          : isActive
                            ? 'bg-amber-500/18 border-amber-400/50 cursor-pointer'
                            : 'bg-slate-950/50 hover:bg-slate-800/80 border-white/10 cursor-pointer'
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 border"
                        style={{
                          backgroundColor: `${color}22`,
                          borderColor: color,
                          color,
                        }}
                      >
                        <Icon className="w-3 h-3" />
                      </span>
                      <span className="font-display text-[9.5px] font-bold tracking-wide text-slate-100 truncate">
                        {label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-white/10 pt-1.5">
              <div className="font-display text-[9px] font-bold tracking-widest text-slate-400 mb-1">
                MAP LAYERS
              </div>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['pads', 'PADS', '#38bdf8'],
                    ['spots', 'SPOTS', '#a78bfa'],
                    ['jetpack', 'JET', '#2dd4bf'],
                    ['police', 'COPS', '#ef4444'],
                    ['shards', 'SHARDS', '#4ade80'],
                  ] as const
                ).map(([key, label, col]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, [key]: !f[key] }))}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-display font-bold tracking-wider border cursor-pointer transition ${
                      filters[key]
                        ? 'bg-slate-800/90 border-white/25 text-white'
                        : 'bg-slate-950/60 border-white/10 text-slate-500'
                    }`}
                  >
                    <span
                      className="inline-block w-1.5 h-1.5 rounded-full mr-1"
                      style={{ backgroundColor: filters[key] ? col : '#475569' }}
                    />
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
