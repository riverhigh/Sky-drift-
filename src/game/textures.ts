import * as THREE from 'three';

export interface TowerTextureSet {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface CityTextures {
  towerSets: TowerTextureSet[];
  highwayMap: THREE.CanvasTexture;
  highwayEmissive: THREE.CanvasTexture;
  billboards: THREE.CanvasTexture[];
  landingPad: THREE.CanvasTexture;
  safeHousePad: THREE.CanvasTexture;
  groundGrid: THREE.CanvasTexture;
  cloudPuff: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor = true,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates 4 distinct architectural skyscraper facade atlases:
 * 0: Sleek dark-blue curtain wall with cool cyan & warm office windows
 * 1: Diagonal X-braced supertall tower with glowing cyan spine trim (IMG_7610 style)
 * 2: Warm-gold twilight skyscraper with dense banded office windows (IMG_7609 style)
 * 3: Cylindrical ribbed glass/concrete futuristic spire with teal rings (IMG_7611 style)
 */
function buildTowerAtlas(
  variant: number,
  anisotropy: number
): TowerTextureSet {
  const w = 512;
  const h = 1024;
  const rng = seededRand(1009 + variant * 7919);

  const albedoC = document.createElement('canvas');
  albedoC.width = w;
  albedoC.height = h;
  const aCtx = albedoC.getContext('2d')!;

  const emC = document.createElement('canvas');
  emC.width = w;
  emC.height = h;
  const eCtx = emC.getContext('2d')!;

  const roughC = document.createElement('canvas');
  roughC.width = w;
  roughC.height = h;
  const rCtx = roughC.getContext('2d')!;

  // Base facade fill
  const baseColors = ['#18263a', '#162538', '#1b2232', '#263445'];
  aCtx.fillStyle = baseColors[variant];
  aCtx.fillRect(0, 0, w, h);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  // Glass vs mullion roughness
  rCtx.fillStyle = '#b0b0b0';
  rCtx.fillRect(0, 0, w, h);

  const cols = variant === 3 ? 24 : variant === 1 ? 16 : 20;
  const rows = variant === 2 ? 64 : 48;
  const cw = w / cols;
  const ch = h / rows;

  for (let r = 0; r < rows; r++) {
    // Occasional mechanical floor band
    const isMechBand = r % 12 === 0 && r > 0;
    if (isMechBand) {
      aCtx.fillStyle = variant === 3 ? '#3b4e63' : '#0f172a';
      aCtx.fillRect(0, r * ch, w, ch);
      rCtx.fillStyle = '#d4d4d4';
      rCtx.fillRect(0, r * ch, w, ch);
      if (variant === 1 || variant === 3) {
        eCtx.fillStyle = variant === 3 ? '#38bdf8' : '#22d3ee';
        eCtx.fillRect(0, r * ch + ch * 0.42, w, Math.max(2, ch * 0.22));
      }
      continue;
    }

    const floorLitBias = 0.22 + rng() * 0.45;
    for (let c = 0; c < cols; c++) {
      const px = c * cw + 2;
      const py = r * ch + 2;
      const pw = cw - 4;
      const ph = ch - 4;

      // Reflective glass pane base
      aCtx.fillStyle =
        variant === 3
          ? rng() > 0.5
            ? '#334a60'
            : '#2c4154'
          : rng() > 0.5
            ? '#1d324d'
            : '#213752';
      aCtx.fillRect(px, py, pw, ph);

      rCtx.fillStyle = '#282828'; // glossy glass
      rCtx.fillRect(px, py, pw, ph);

      const lit = rng() < floorLitBias;
      if (lit) {
        const pick = rng();
        let color = '#e0f2fe';
        if (variant === 0) {
          color = pick < 0.48 ? '#ffd89b' : pick < 0.8 ? '#a5e8ff' : '#f8fafc';
        } else if (variant === 1) {
          color = pick < 0.35 ? '#7dd3fc' : pick < 0.65 ? '#e0f2fe' : '#fde68a';
        } else if (variant === 2) {
          color = pick < 0.68 ? '#ffcc70' : pick < 0.88 ? '#ffe7b3' : '#93c5fd';
        } else {
          color = pick < 0.55 ? '#9ae6ff' : pick < 0.85 ? '#f8fafc' : '#ffe0a3';
        }

        const alpha = 0.45 + rng() * 0.55;
        eCtx.globalAlpha = alpha;
        eCtx.fillStyle = color;
        eCtx.fillRect(px + 1, py + 1, pw - 2, ph - 2);
        eCtx.globalAlpha = 1;

        aCtx.globalAlpha = 0.25;
        aCtx.fillStyle = color;
        aCtx.fillRect(px, py, pw, ph);
        aCtx.globalAlpha = 1;
      }
    }
  }

  // Structural architectural accents per variant
  if (variant === 1) {
    // Bold X-bracing diagonals & glowing cyan spine strips (IMG_7610 hero look)
    aCtx.strokeStyle = '#0d1a2c';
    aCtx.lineWidth = 14;
    eCtx.strokeStyle = '#38bdf8';
    eCtx.lineWidth = 4;

    const bays = 4;
    const bh = h / bays;
    for (let i = 0; i < bays; i++) {
      const y0 = i * bh;
      const y1 = (i + 1) * bh;
      aCtx.beginPath();
      aCtx.moveTo(0, y0);
      aCtx.lineTo(w, y1);
      aCtx.moveTo(w, y0);
      aCtx.lineTo(0, y1);
      aCtx.stroke();

      eCtx.globalAlpha = 0.85;
      eCtx.beginPath();
      eCtx.moveTo(0, y0);
      eCtx.lineTo(w, y1);
      eCtx.moveTo(w, y0);
      eCtx.lineTo(0, y1);
      eCtx.stroke();
      eCtx.globalAlpha = 1;
    }

    // Vertical glowing cyan corner trim
    eCtx.fillStyle = '#38bdf8';
    eCtx.fillRect(0, 0, 8, h);
    eCtx.fillRect(w - 8, 0, 8, h);
  } else if (variant === 2) {
    // Vertical silver/dark mullions & subtle gold crown strip (IMG_7609)
    aCtx.fillStyle = '#0f172a';
    for (let x = 0; x < w; x += w / 4) {
      aCtx.fillRect(x, 0, 8, h);
      rCtx.fillStyle = '#707070';
      rCtx.fillRect(x, 0, 8, h);
    }
    eCtx.fillStyle = '#fbbf24';
    eCtx.fillRect(0, 8, w, 10);
  } else if (variant === 3) {
    // Horizontal sleek concrete/alloy ribbing (IMG_7611)
    aCtx.fillStyle = '#53687e';
    for (let y = 0; y < h; y += ch * 2) {
      aCtx.fillRect(0, y, w, 3);
    }
    // Thin vertical aqua light channel
    eCtx.fillStyle = '#22d3ee';
    eCtx.fillRect(w * 0.49, 0, 6, h);
  }

  return {
    map: configureTexture(albedoC, anisotropy, true, 1, 1),
    emissiveMap: configureTexture(emC, anisotropy, true, 1, 1),
    roughnessMap: configureTexture(roughC, anisotropy, false, 1, 1),
  };
}

function buildHighwayTextures(anisotropy: number): {
  highwayMap: THREE.CanvasTexture;
  highwayEmissive: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 512;

  const albedoC = document.createElement('canvas');
  albedoC.width = w;
  albedoC.height = h;
  const aCtx = albedoC.getContext('2d')!;

  const emC = document.createElement('canvas');
  emC.width = w;
  emC.height = h;
  const eCtx = emC.getContext('2d')!;

  aCtx.fillStyle = '#1b2434';
  aCtx.fillRect(0, 0, w, h);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  // Subtle asphalt grain stripes
  aCtx.fillStyle = '#232e42';
  for (let i = 0; i < 18; i++) {
    aCtx.fillRect(i * 16, 0, 6, h);
  }

  // Outer barrier edge glow rails (warm amber left / electric cyan right)
  aCtx.fillStyle = '#fb923c';
  aCtx.fillRect(6, 0, 10, h);
  eCtx.fillStyle = '#fb923c';
  eCtx.fillRect(6, 0, 8, h);

  aCtx.fillStyle = '#38bdf8';
  aCtx.fillRect(w - 16, 0, 10, h);
  eCtx.fillStyle = '#38bdf8';
  eCtx.fillRect(w - 14, 0, 8, h);

  // Dashed light-streak center lane guides
  for (let y = 0; y < h; y += 64) {
    eCtx.fillStyle = '#fde68a';
    eCtx.fillRect(w * 0.5 - 3, y + 6, 6, 36);
    aCtx.fillStyle = '#fde68a';
    aCtx.fillRect(w * 0.5 - 3, y + 6, 6, 36);

    eCtx.fillStyle = '#7dd3fc';
    eCtx.globalAlpha = 0.6;
    eCtx.fillRect(w * 0.27 - 2, y + 20, 4, 28);
    eCtx.fillRect(w * 0.73 - 2, y + 20, 4, 28);
    eCtx.globalAlpha = 1;
  }

  return {
    highwayMap: configureTexture(albedoC, anisotropy, true, 1, 18),
    highwayEmissive: configureTexture(emC, anisotropy, true, 1, 18),
  };
}

function buildBillboardTexture(
  index: number,
  anisotropy: number
): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const palettes = [
    { bg1: '#0a1f3d', bg2: '#0284c7', accent: '#7dd3fc', title: 'SOLARIS', sub: 'AERO TRANSIT' },
    { bg1: '#2e1065', bg2: '#7c3aed', accent: '#f472b6', title: 'NEBULA', sub: 'ORBITAL LINE 04' },
    { bg1: '#064e3b', bg2: '#059669', accent: '#a7f3d0', title: 'VERDANT', sub: 'SKY GARDENS' },
    { bg1: '#451a03', bg2: '#d97706', accent: '#fef08a', title: 'HELIOS', sub: 'ENERGY GRID' },
    { bg1: '#0f172a', bg2: '#0ea5e9', accent: '#38bdf8', title: 'APEX DRIFT', sub: 'SKYWAY LOUNGE' },
    { bg1: '#1e1b4b', bg2: '#2563eb', accent: '#bae6fd', title: 'STRATA', sub: 'HEIGHTS DISTRICT' },
  ];

  const p = palettes[index % palettes.length];
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, p.bg1);
  grad.addColorStop(1, p.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Clean geometric vector motif
  ctx.strokeStyle = p.accent;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(w - 90, h * 0.5, 92, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w - 90, h * 0.5, 58, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, h - 38);
  ctx.lineTo(w, h - 38);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Diagonal luminous ribbon
  ctx.fillStyle = p.accent;
  ctx.globalAlpha = 0.16;
  ctx.beginPath();
  ctx.moveTo(w * 0.55, 0);
  ctx.lineTo(w * 0.85, 0);
  ctx.lineTo(w * 0.65, h);
  ctx.lineTo(w * 0.35, h);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Subtle scanlines
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let y = 0; y < h; y += 8) {
    ctx.fillRect(0, y, w, 2);
  }

  // Crisp glowing typography
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 68px Oxanium, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(p.title, 34, h * 0.42);

  ctx.fillStyle = p.accent;
  ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(p.sub, 36, h * 0.68);

  // Outer trim border
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  const tex = configureTexture(c, anisotropy, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function buildLandingPadTexture(anisotropy: number): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, s, s);

  // Radial slate pad surface
  const rg = ctx.createRadialGradient(s / 2, s / 2, 20, s / 2, s / 2, s * 0.48);
  rg.addColorStop(0, '#334155');
  rg.addColorStop(1, '#0f172a');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s * 0.48, 0, Math.PI * 2);
  ctx.fill();

  // Outer warning chevron ring
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 14;
  ctx.setLineDash([28, 16]);
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s * 0.42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Inner cyan guide ring
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s * 0.3, 0, Math.PI * 2);
  ctx.stroke();

  // Bold stylized H helipad mark
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(s * 0.35, s * 0.3, 30, s * 0.4);
  ctx.fillRect(s * 0.65 - 30, s * 0.3, 30, s * 0.4);
  ctx.fillRect(s * 0.35, s * 0.5 - 15, s * 0.3, 30);

  const tex = configureTexture(c, anisotropy, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function buildGroundGridTexture(anisotropy: number): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#182233';
  ctx.fillRect(0, 0, s, s);

  // Avenue lanes
  ctx.fillStyle = '#243248';
  ctx.fillRect(0, 0, s, 68);
  ctx.fillRect(0, 0, 68, s);
  ctx.fillRect(0, s - 68, s, 68);
  ctx.fillRect(s - 68, 0, 68, s);

  // Cross boulevard dashes
  ctx.fillStyle = '#4f6d94';
  for (let i = 0; i < s; i += 48) {
    ctx.fillRect(i + 8, 32, 24, 4);
    ctx.fillRect(32, i + 8, 4, 24);
  }

  // City block plaza lines
  ctx.strokeStyle = '#2e415e';
  ctx.lineWidth = 4;
  ctx.strokeRect(84, 84, s - 168, s - 168);

  return configureTexture(c, anisotropy, true, 24, 24);
}

function buildSafeHousePadTexture(anisotropy: number): THREE.CanvasTexture {
  const s = 1024;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  // Matte-carbon hexagonal/grid tactical surface
  ctx.fillStyle = '#151b26';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = 'rgba(148,163,184,0.09)';
  ctx.lineWidth = 2;
  for (let i = 0; i < s; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, s);
    ctx.moveTo(0, i);
    ctx.lineTo(s, i);
    ctx.stroke();
  }

  // Soft cyan landing zone vignette
  const rg = ctx.createRadialGradient(s / 2, s / 2, 24, s / 2, s / 2, s * 0.45);
  rg.addColorStop(0, 'rgba(34,211,238,0.22)');
  rg.addColorStop(0.65, 'rgba(14,116,144,0.08)');
  rg.addColorStop(1, 'rgba(15,23,42,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, s, s);

  // Outer dashed perimeter rectangle + corner brackets
  ctx.strokeStyle = 'rgba(203,213,225,0.45)';
  ctx.lineWidth = 8;
  ctx.setLineDash([42, 24]);
  ctx.strokeRect(56, 56, s - 112, s - 112);
  ctx.setLineDash([]);

  // Four glowing cyan approach guide strips pointing into center
  ctx.fillStyle = '#38bdf8';
  const stripPositions = [
    [s * 0.5 - 10, 74, 20, 128],
    [s * 0.5 - 10, s - 202, 20, 128],
    [74, s * 0.5 - 10, 128, 20],
    [s - 202, s * 0.5 - 10, 128, 20],
  ];
  stripPositions.forEach(([x, y, w, h]) => {
    ctx.fillRect(x, y, w, h);
  });

  // Diagonal corner hazard accents
  ctx.fillStyle = '#22d3ee';
  const diag = [
    [130, 150],
    [s - 130, 150],
    [130, s - 150],
    [s - 130, s - 150],
  ];
  diag.forEach(([dx, dy]) => {
    ctx.beginPath();
    ctx.arc(dx, dy, 12, 0, Math.PI * 2);
    ctx.fill();
  });

  // Concentric holographic docking rings
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, 204, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(125,211,252,0.55)';
  ctx.lineWidth = 5;
  ctx.setLineDash([28, 18]);
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, 238, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Crisp glowing H symbol
  ctx.fillStyle = '#e0f2fe';
  ctx.fillRect(s * 0.5 - 70, s * 0.5 - 105, 28, 150);
  ctx.fillRect(s * 0.5 + 42, s * 0.5 - 105, 28, 150);
  ctx.fillRect(s * 0.5 - 70, s * 0.5 - 42, 140, 26);

  // SAFE - 01 callout directly underneath the H
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 44px Oxanium, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SAFE - 01', s / 2, s * 0.5 + 98);

  const tex = configureTexture(c, anisotropy, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function buildCloudPuffTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, s, s);

  const puffs = [
    { x: 128, y: 128, r: 96, a: 0.38 },
    { x: 90, y: 138, r: 68, a: 0.3 },
    { x: 168, y: 134, r: 72, a: 0.3 },
    { x: 124, y: 98, r: 62, a: 0.26 },
  ];
  for (const p of puffs) {
    const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, p.r);
    g.addColorStop(0, `rgba(255,255,255,${p.a})`);
    g.addColorStop(0.55, `rgba(230,242,255,${p.a * 0.45})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildContactShadowTexture(): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.65)');
  g.addColorStop(0.5, 'rgba(0,0,0,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export function createCityTextures(renderer: THREE.WebGLRenderer): CityTextures {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const towerSets = [0, 1, 2, 3].map((v) => buildTowerAtlas(v, anisotropy));
  const { highwayMap, highwayEmissive } = buildHighwayTextures(anisotropy);
  const billboards = [0, 1, 2, 3, 4, 5].map((i) => buildBillboardTexture(i, anisotropy));
  const landingPad = buildLandingPadTexture(anisotropy);
  const safeHousePad = buildSafeHousePadTexture(anisotropy);
  const groundGrid = buildGroundGridTexture(anisotropy);
  const cloudPuff = buildCloudPuffTexture();
  const contactShadow = buildContactShadowTexture();

  return {
    towerSets,
    highwayMap,
    highwayEmissive,
    billboards,
    landingPad,
    safeHousePad,
    groundGrid,
    cloudPuff,
    contactShadow,
    dispose: () => {
      towerSets.forEach((s) => {
        s.map.dispose();
        s.emissiveMap.dispose();
        s.roughnessMap.dispose();
      });
      highwayMap.dispose();
      highwayEmissive.dispose();
      billboards.forEach((b) => b.dispose());
      landingPad.dispose();
      safeHousePad.dispose();
      groundGrid.dispose();
      cloudPuff.dispose();
      contactShadow.dispose();
    },
  };
}
