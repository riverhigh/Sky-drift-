import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Check, Cpu, Shield, X, Zap } from 'lucide-react';
import {
  SUIT_TIERS,
  TECH_MODULES,
  WEAPON_SPECS,
  type HudSnapshot,
  type SuitTierId,
  type TechModuleId,
  type WeaponId,
} from '../game/types';
import { buildTechModuleMesh, buildWeaponMesh, createPlayerHands, disposeObject3D } from '../game/playerGear';

interface WardrobeModalProps {
  hud: HudSnapshot;
  onClose: () => void;
  onSelectSuit: (id: SuitTierId) => void;
  onSelectWeapon: (id: WeaponId | null) => void;
  onBuyTechModule: (id: TechModuleId) => void;
}

type WardrobeTab = 'suits' | 'weapons' | 'tech';

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const WardrobeModal: React.FC<WardrobeModalProps> = ({
  hud,
  onClose,
  onSelectSuit,
  onSelectWeapon,
  onBuyTechModule,
}) => {
  const [tab, setTab] = useState<WardrobeTab>('suits');
  const [previewSuit, setPreviewSuit] = useState<SuitTierId>(hud.equippedSuit);
  const [previewWeapon, setPreviewWeapon] = useState<WeaponId>(hud.equippedWeapon ?? 'pistol');
  const [previewTech, setPreviewTech] = useState<TechModuleId>('overdriveCore');

  const mountRef = useRef<HTMLDivElement | null>(null);
  const previewStateRef = useRef({
    tab: 'suits' as WardrobeTab,
    suit: hud.equippedSuit,
    weapon: (hud.equippedWeapon ?? 'pistol') as WeaponId,
    tech: 'overdriveCore' as TechModuleId,
  });

  useEffect(() => {
    setPreviewSuit(hud.equippedSuit);
  }, [hud.equippedSuit]);

  useEffect(() => {
    if (hud.equippedWeapon) setPreviewWeapon(hud.equippedWeapon);
  }, [hud.equippedWeapon]);

  // Keep live 3D preview renderer mounted cleanly while modal is open
  const rebuildRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    previewStateRef.current = {
      tab,
      suit: previewSuit,
      weapon: previewWeapon,
      tech: previewTech,
    };
    rebuildRef.current?.();
  }, [tab, previewSuit, previewWeapon, previewTech]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const swGl = detectSoftwareGl();
    const width = Math.max(220, container.clientWidth);
    const height = Math.max(160, container.clientHeight);

    let renderer: THREE.WebGLRenderer | null = null;
    let rafId = 0;
    let timeoutId = 0;
    let disposed = false;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1220);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.05, 20);
    camera.position.set(0, 0.24, 0.92);
    camera.lookAt(0, 0.02, 0);

    const hemi = new THREE.HemisphereLight(0xbae6fd, 0x0f172a, 1.35);
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(1.8, 2.4, 2.2);
    const rim = new THREE.DirectionalLight(0x38bdf8, 1.25);
    rim.position.set(-2.0, 1.2, -1.6);
    scene.add(hemi, key, rim);

    // Pedestal base ring
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: 0x162032,
      roughness: 0.38,
      metalness: 0.72,
    });
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.045, 28), pedestalMat);
    pedestal.position.y = -0.22;
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.008, 8, 36), ringMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = -0.195;
    scene.add(pedestal, ring);

    const showcase = new THREE.Group();
    scene.add(showcase);

    const populateShowcase = () => {
      while (showcase.children.length > 0) {
        const ch = showcase.children[0];
        disposeObject3D(ch);
        showcase.remove(ch);
      }

      const st = previewStateRef.current;
      if (st.tab === 'suits') {
        const suitSpec = SUIT_TIERS.find((s) => s.id === st.suit) ?? SUIT_TIERS[0];
        ringMat.color.setHex(suitSpec.seamHex);
        const left = createPlayerHands(st.suit, 'left', 'open');
        left.position.set(-0.14, 0.02, -0.02);
        left.rotation.set(-0.42, 0.35, -0.25);
        const right = createPlayerHands(st.suit, 'right', 'grip');
        right.position.set(0.14, 0.02, -0.02);
        right.rotation.set(-0.42, -0.35, 0.25);
        showcase.add(left, right);
        camera.position.set(0, 0.26, 0.86);
        camera.lookAt(0, -0.02, 0);
      } else if (st.tab === 'weapons') {
        const wSpec = WEAPON_SPECS.find((w) => w.id === st.weapon) ?? WEAPON_SPECS[0];
        ringMat.color.setHex(wSpec.accentHex);
        const built = buildWeaponMesh(st.weapon);
        built.group.scale.setScalar(st.weapon === 'pulseRifle' ? 1.1 : 1.48);
        built.group.position.set(0, 0.02, 0.02);
        built.group.rotation.y = Math.PI * 0.38;
        showcase.add(built.group);
        camera.position.set(0, 0.16, 0.88);
        camera.lookAt(0, 0.02, 0);
      } else {
        const tSpec = TECH_MODULES.find((m) => m.id === st.tech) ?? TECH_MODULES[0];
        ringMat.color.setHex(tSpec.accentHex);
        const mod = buildTechModuleMesh(st.tech);
        mod.scale.setScalar(1.18);
        mod.position.set(0, 0.02, 0);
        showcase.add(mod);
        camera.position.set(0, 0.2, 0.88);
        camera.lookAt(0, 0.02, 0);
      }
    };

    rebuildRef.current = populateShowcase;

    try {
      renderer = new THREE.WebGLRenderer({ antialias: !swGl, alpha: false });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(swGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      container.appendChild(renderer.domElement);

      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();

      populateShowcase();

      const start = performance.now();
      const renderLoop = () => {
        if (disposed || !renderer) return;
        const elapsed = (performance.now() - start) * 0.001;
        showcase.rotation.y = elapsed * 0.72;
        showcase.position.y = Math.sin(elapsed * 2.0) * 0.015;
        renderer.render(scene, camera);

        if (swGl) {
          timeoutId = window.setTimeout(renderLoop, 90);
        } else {
          rafId = requestAnimationFrame(renderLoop);
        }
      };
      renderLoop();
    } catch {
      // ignore preview context failure cleanly
    }

    const handleResize = () => {
      if (!renderer || !container) return;
      const w = Math.max(220, container.clientWidth);
      const h = Math.max(160, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      rebuildRef.current = null;
      cancelAnimationFrame(rafId);
      window.clearTimeout(timeoutId);
      window.removeEventListener('resize', handleResize);
      disposeObject3D(scene);
      renderer?.domElement.parentElement?.removeChild(renderer.domElement);
      renderer?.dispose();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/75">
      <div className="w-[min(780px,95vw)] max-h-[86vh] overflow-y-auto rounded-xl bg-slate-950 border border-white/20 p-3.5 sm:p-4 text-slate-100">
        <div className="flex items-center justify-between gap-3 mb-2.5">
          <div>
            <h2 className="font-display text-base font-bold text-white leading-tight">
              Tech Armory & Wardrobe
            </h2>
            <p className="text-[11px] text-slate-400 tabular-nums">
              {hud.credits.toLocaleString()} CR · Live 3D Gear Rig
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center bg-slate-900 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
            aria-label="Close wardrobe"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Rotating 3D Preview Stage */}
        <div
          ref={mountRef}
          className="w-full h-36 sm:h-40 rounded-lg overflow-hidden border border-cyan-400/25 bg-slate-900 mb-2.5"
        />

        {/* Segmented Category Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-900 border border-white/10 mb-2.5">
          <button
            type="button"
            onClick={() => setTab('suits')}
            className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              tab === 'suits' ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Suits</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('weapons')}
            className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              tab === 'weapons' ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Weapons</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('tech')}
            className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              tab === 'tech' ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Tech</span>
          </button>
        </div>

        {/* Item Cards */}
        {tab === 'suits' && (
          <div className="space-y-2">
            {SUIT_TIERS.map((s) => {
              const owned = hud.ownedSuits.includes(s.id);
              const equipped = hud.equippedSuit === s.id;
              const canAfford = hud.credits >= s.cost;
              return (
                <button
                  key={s.id}
                  type="button"
                  onMouseEnter={() => setPreviewSuit(s.id)}
                  onFocus={() => setPreviewSuit(s.id)}
                  onClick={() => {
                    setPreviewSuit(s.id);
                    if (owned || canAfford) onSelectSuit(s.id);
                  }}
                  className={`w-full text-left p-3 rounded-lg border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                    equipped
                      ? 'bg-emerald-500/15 border-emerald-400/60'
                      : previewSuit === s.id
                        ? 'bg-slate-900 border-sky-400/60'
                        : 'bg-slate-900 border-white/10 hover:border-sky-400/40'
                  } ${!owned && !canAfford ? 'opacity-65' : ''}`}
                >
                  <div className="min-w-0">
                    <div className="font-display text-sm font-semibold text-white">{s.name}</div>
                    <p className="text-xs text-slate-400 mt-0.5">{s.tagline}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    {equipped ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                        <Check className="w-3.5 h-3.5" /> Equipped
                      </span>
                    ) : owned ? (
                      <span className="text-xs font-semibold text-sky-300">Equip</span>
                    ) : (
                      <span className="font-display text-xs font-semibold text-amber-300 tabular-nums">
                        {s.cost} CR
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {tab === 'weapons' && (
          <div className="space-y-2">
            {hud.equippedWeapon && (
              <button
                type="button"
                onClick={() => onSelectWeapon(null)}
                className="w-full py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs font-semibold text-slate-200 cursor-pointer flex items-center justify-between"
              >
                <span>Holster / Go Unarmed</span>
                <span className="text-sky-300 font-display text-[11px] uppercase">Store</span>
              </button>
            )}
            {WEAPON_SPECS.map((w) => {
              const owned = hud.ownedWeapons.includes(w.id);
              const equipped = hud.equippedWeapon === w.id;
              const canAfford = hud.credits >= w.cost;
              return (
                <button
                  key={w.id}
                  type="button"
                  onMouseEnter={() => setPreviewWeapon(w.id)}
                  onFocus={() => setPreviewWeapon(w.id)}
                  onClick={() => {
                    setPreviewWeapon(w.id);
                    if (owned || canAfford) onSelectWeapon(w.id);
                  }}
                  className={`w-full text-left p-3 rounded-lg border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                    equipped
                      ? 'bg-emerald-500/15 border-emerald-400/60'
                      : previewWeapon === w.id
                        ? 'bg-slate-900 border-sky-400/60'
                        : 'bg-slate-900 border-white/10 hover:border-sky-400/40'
                  } ${!owned && !canAfford ? 'opacity-65' : ''}`}
                >
                  <div className="min-w-0">
                    <div className="font-display text-sm font-semibold text-white">{w.name}</div>
                    <p className="text-xs text-slate-400 mt-0.5">{w.tagline}</p>
                    <div className="text-[11px] text-slate-300/80 tabular-nums mt-1">
                      Cell {w.maxAmmo} · {w.dualShot ? 'Twin Bolt' : 'Single Rail'}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    {equipped ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                        <Check className="w-3.5 h-3.5" /> Equipped
                      </span>
                    ) : owned ? (
                      <span className="text-xs font-semibold text-sky-300">Equip</span>
                    ) : (
                      <span className="font-display text-xs font-semibold text-amber-300 tabular-nums">
                        {w.cost} CR
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {tab === 'tech' && (
          <div className="space-y-2">
            <div className="text-[11px] text-cyan-200/85 bg-cyan-500/10 border border-cyan-400/25 rounded-lg px-3 py-2">
              Installed modules visibly upgrade your 3D Smartwatch-Phone hologram deck theme & link tier.
            </div>
            {TECH_MODULES.map((m) => {
              const owned = hud.ownedTechModules.includes(m.id);
              const canAfford = hud.credits >= m.cost;
              return (
                <button
                  key={m.id}
                  type="button"
                  onMouseEnter={() => setPreviewTech(m.id)}
                  onFocus={() => setPreviewTech(m.id)}
                  onClick={() => {
                    setPreviewTech(m.id);
                    if (!owned && canAfford) onBuyTechModule(m.id);
                  }}
                  className={`w-full text-left p-3 rounded-lg border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                    owned
                      ? 'bg-emerald-500/15 border-emerald-400/60'
                      : previewTech === m.id
                        ? 'bg-slate-900 border-sky-400/60'
                        : 'bg-slate-900 border-white/10 hover:border-sky-400/40'
                  } ${!owned && !canAfford ? 'opacity-65' : ''}`}
                >
                  <div className="min-w-0">
                    <div className="font-display text-sm font-semibold text-white">{m.name}</div>
                    <p className="text-xs text-slate-400 mt-0.5">{m.tagline}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    {owned ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                        <Check className="w-3.5 h-3.5" /> Installed
                      </span>
                    ) : (
                      <span className="font-display text-xs font-semibold text-amber-300 tabular-nums">
                        {m.cost} CR
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
