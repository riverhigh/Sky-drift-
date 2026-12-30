import * as THREE from 'three';

export type LobbyNpcRole = 'security' | 'receptionist' | 'seated' | 'walker';

interface LobbyNpcEntry {
  group: THREE.Group;
  role: LobbyNpcRole;
  head: THREE.Group;
  torso: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  phase: number;
  waypoints?: { x: number; z: number; pause?: number }[];
  wpIndex?: number;
  pauseTimer?: number;
  speed?: number;
  baseX: number;
  baseZ: number;
  baseYaw: number;
  tablet?: THREE.Mesh;
}

export interface LobbyNpcSystem {
  group: THREE.Group;
  update: (dt: number, elapsed: number) => void;
  hasWalkerNear: (x: number, z: number, radius: number) => boolean;
  getNpcPositions: () => { id: string; role: LobbyNpcRole; pos: THREE.Vector3 }[];
  dispose: () => void;
}

interface BuildCharacterOpts {
  role: LobbyNpcRole;
  skin: number;
  hair: number;
  top: number;
  pants: number;
  shoes?: number;
  accent?: number;
  hairStyle?: 'short' | 'bob' | 'bun';
  heightScale?: number;
  hasTablet?: boolean;
  hasBag?: boolean;
  hasGlasses?: boolean;
}

function createStylizedHuman(opts: BuildCharacterOpts) {
  const root = new THREE.Group();
  const s = opts.heightScale ?? 1.0;

  const skinMat = new THREE.MeshStandardMaterial({ color: opts.skin, roughness: 0.62, metalness: 0.04 });
  const hairMat = new THREE.MeshStandardMaterial({ color: opts.hair, roughness: 0.78, metalness: 0.05 });
  const topMat = new THREE.MeshStandardMaterial({ color: opts.top, roughness: 0.68, metalness: 0.08 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: opts.pants, roughness: 0.72, metalness: 0.06 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: opts.shoes ?? 0x161920, roughness: 0.45, metalness: 0.18 });
  const accentMat = new THREE.MeshBasicMaterial({ color: opts.accent ?? 0x38bdf8, toneMapped: false });

  const isSeated = opts.role === 'seated';

  // Legs (hips at y = 0.90 standing, 0.50 seated)
  const hipY = isSeated ? 0.50 : 0.90;
  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.105, hipY, 0);
    if (isSeated) {
      // Bent seated thigh (+Z forward) + vertical shin down to floor
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.28, 4, 8), pantsMat);
      thigh.rotation.x = Math.PI * 0.5;
      thigh.position.set(0, 0.02, 0.2);
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.34, 4, 8), pantsMat);
      shin.position.set(0, -0.22, 0.38);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.22), shoeMat);
      shoe.position.set(0, -0.44, 0.44);
      leg.add(thigh, shin, shoe);
    } else {
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.34, 4, 8), pantsMat);
      thigh.position.set(0, -0.22, 0);
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.066, 0.34, 4, 8), pantsMat);
      shin.position.set(0, -0.60, 0);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.085, 0.23), shoeMat);
      shoe.position.set(0, -0.85, 0.055);
      leg.add(thigh, shin, shoe);
    }
    return leg;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  root.add(legL, legR);

  // Pelvis
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.2), pantsMat);
  pelvis.position.set(0, hipY + 0.04, 0);
  root.add(pelvis);

  // Torso pivot
  const torso = new THREE.Group();
  torso.position.set(0, hipY + 0.10, 0);
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.30, 5, 10), topMat);
  chest.scale.set(1.12, 1.0, 0.72);
  chest.position.set(0, 0.24, 0);
  torso.add(chest);

  // Role-specific tailoring details
  if (opts.role === 'security') {
    const vest = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.34, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.25 })
    );
    vest.position.set(0, 0.27, 0.01);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.045, 0.02), accentMat);
    badge.position.set(-0.09, 0.34, 0.138);
    const radio = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.04), shoeMat);
    radio.position.set(0.12, 0.42, 0.09);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.22), shoeMat);
    belt.position.set(0, 0.04, 0);
    const epL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.12), accentMat);
    epL.position.set(-0.18, 0.45, 0);
    const epR = epL.clone();
    epR.position.x = 0.18;
    torso.add(vest, badge, radio, belt, epL, epR);
  } else if (opts.role === 'receptionist') {
    const shirtV = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.22, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.6 })
    );
    shirtV.position.set(0, 0.34, 0.12);
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.028, 0.02), accentMat);
    pin.position.set(-0.10, 0.35, 0.135);
    torso.add(shirtV, pin);
  } else if (opts.hasBag) {
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.28, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.58 })
    );
    bag.position.set(0.24, 0.04, -0.02);
    torso.add(bag);
  }

  // Head pivot with sculpted oval face, ears, eyes, brows, nose bridge, mouth & layered hair
  const head = new THREE.Group();
  head.position.set(0, 0.52, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.058, 0.10, 10), skinMat);
  neck.position.set(0, 0.02, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.108, 16, 14), skinMat);
  skull.scale.set(0.90, 1.04, 0.96);
  skull.position.set(0, 0.15, 0);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), skinMat);
  jaw.scale.set(0.86, 1.02, 0.92);
  jaw.position.set(0, 0.094, 0.014);
  const earGeo = new THREE.SphereGeometry(0.022, 8, 8);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.scale.set(0.45, 1.2, 0.78);
  earL.position.set(-0.094, 0.132, -0.004);
  const earR = earL.clone();
  earR.position.x = 0.094;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.044, 6), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, 0.125, 0.098);
  const mouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.007, 0.010),
    new THREE.MeshStandardMaterial({ color: 0x7c4f42, roughness: 0.75 })
  );
  mouth.position.set(0, 0.084, 0.086);
  head.add(neck, skull, jaw, earL, earR, nose, mouth);

  // Subtle sclera/iris eyes + eyebrows (facing +Z in lobbyNpcs)
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xeef2f6, roughness: 0.45 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35 });
  for (const side of [-1, 1] as const) {
    const sc = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), scleraMat);
    sc.scale.set(1.16, 0.68, 0.45);
    sc.position.set(side * 0.038, 0.148, 0.092);
    const ir = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), irisMat);
    ir.scale.set(1.0, 1.0, 0.45);
    ir.position.set(side * 0.038, 0.148, 0.097);
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.008, 0.010), hairMat);
    br.position.set(side * 0.038, 0.170, 0.091);
    br.rotation.z = side * -0.06;
    head.add(sc, ir, br);
  }

  // Fitted layered hair cap
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hairCap.scale.set(0.93, 1.04, 1.00);
  hairCap.position.set(0, 0.164, -0.008);
  head.add(hairCap);
  if (opts.hairStyle === 'bob') {
    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), hairMat);
    backHair.scale.set(0.96, 1.02, 0.66);
    backHair.position.set(0, 0.115, -0.064);
    head.add(backHair);
  } else if (opts.hairStyle === 'bun') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), hairMat);
    bun.position.set(0, 0.228, -0.096);
    head.add(bun);
  } else {
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 8), hairMat);
    crown.scale.set(1.0, 0.5, 1.15);
    crown.position.set(0, 0.238, 0.01);
    head.add(crown);
  }

  if (opts.hasGlasses || opts.role === 'security') {
    const glasses = new THREE.Mesh(
      new THREE.BoxGeometry(0.168, 0.036, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x0b101b, roughness: 0.16, metalness: 0.85 })
    );
    glasses.position.set(0, 0.148, 0.096);
    head.add(glasses);
  }
  torso.add(head);

  // Articulated arms
  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.23, 0.41, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.22, 4, 8), topMat);
    upper.position.set(0, -0.13, 0);
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.20, 4, 8), topMat);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), skinMat);

    if (isSeated) {
      fore.rotation.x = Math.PI * 0.44;
      fore.position.set(0, -0.25, 0.14);
      hand.position.set(0, -0.27, 0.26);
    } else if (opts.role === 'receptionist') {
      fore.rotation.x = Math.PI * 0.42;
      fore.position.set(side * -0.03, -0.22, 0.15);
      hand.position.set(side * -0.04, -0.22, 0.27);
    } else if (opts.role === 'security') {
      fore.rotation.x = Math.PI * 0.26;
      fore.position.set(side * -0.06, -0.25, 0.09);
      hand.position.set(side * -0.10, -0.29, 0.19);
    } else {
      fore.position.set(0, -0.36, 0);
      hand.position.set(0, -0.50, 0);
    }
    arm.add(upper, fore, hand);
    return arm;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);
  torso.add(armL, armR);

  let tablet: THREE.Mesh | undefined;
  if (opts.hasTablet) {
    tablet = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.015, 0.24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false })
    );
    tablet.position.set(0, 0.11, 0.31);
    tablet.rotation.x = -0.45;
    torso.add(tablet);
  }

  root.add(torso);
  root.scale.setScalar(s);

  return { group: root, head, torso, armL, armR, legL, legR, tablet };
}

/**
 * Populates the enclosed AEGIS SAFE-01 Ground-Floor Lobby & South Plaza with:
 * - 2 uniformed Security Guards flanking the sliding entrance doors
 * - 2 Concierge Receptionists behind the curved marble reception desk
 * - 5 Seated Lounge Guests resting on the west & east sofas / armchairs
 * - 6 Lively Walking Commuters / Residents patrolling lobby & plaza (triggering sliding doors!)
 */
export function buildLobbyNpcs(groundY: number): LobbyNpcSystem {
  const group = new THREE.Group();
  const entries: LobbyNpcEntry[] = [];

  const register = (
    built: ReturnType<typeof createStylizedHuman>,
    role: LobbyNpcRole,
    x: number,
    z: number,
    yaw: number,
    phase: number,
    extra?: Partial<LobbyNpcEntry>
  ) => {
    built.group.position.set(x, groundY, z);
    built.group.rotation.y = yaw;
    group.add(built.group);
    entries.push({
      ...built,
      role,
      phase,
      baseX: x,
      baseZ: z,
      baseYaw: yaw,
      ...extra,
    });
  };

  // --- 2 Security Guards at the Main Sliding Doors ---
  register(
    createStylizedHuman({
      role: 'security',
      skin: 0x8d5524,
      hair: 0x161412,
      top: 0x1e293b,
      pants: 0x0f172a,
      accent: 0x38bdf8,
      heightScale: 0.96,
      hasGlasses: true,
    }),
    'security',
    87.8,
    100.5,
    -0.42, // facing south-west toward doorway (model front is +Z)
    0.4
  );
  register(
    createStylizedHuman({
      role: 'security',
      skin: 0xd9a679,
      hair: 0x2b1f18,
      top: 0x1e293b,
      pants: 0x0f172a,
      accent: 0x34d399,
      heightScale: 0.95,
      hasGlasses: true,
    }),
    'security',
    76.4,
    101.9,
    0.48, // facing south-east toward entrance
    2.1
  );

  // --- 2 Concierge Receptionists behind the Reception Desk (z = 87.3, facing South/West) ---
  register(
    createStylizedHuman({
      role: 'receptionist',
      skin: 0xe6be9a,
      hair: 0x261a14,
      top: 0x1f2937,
      pants: 0x111827,
      accent: 0xfbbf24,
      hairStyle: 'bun',
      heightScale: 0.93,
    }),
    'receptionist',
    94.6,
    87.3,
    -0.25,
    0.9
  );
  register(
    createStylizedHuman({
      role: 'receptionist',
      skin: 0xc68642,
      hair: 0x141210,
      top: 0x273244,
      pants: 0x111827,
      accent: 0x38bdf8,
      hairStyle: 'short',
      heightScale: 0.94,
    }),
    'receptionist',
    99.0,
    87.3,
    -0.12,
    3.2
  );

  // --- 6 Seated Guests on the West & East Lobby Sofas ---
  // West Lounge North Sofa (z = 90.0, facing South +Z)
  register(
    createStylizedHuman({
      role: 'seated',
      skin: 0xe0b592,
      hair: 0x432b1c,
      top: 0x2a4d5c,
      pants: 0x1e2430,
      hairStyle: 'bob',
      heightScale: 0.96,
    }),
    'seated',
    71.2,
    90.38,
    0.08,
    0.2
  );
  register(
    createStylizedHuman({
      role: 'seated',
      skin: 0x8d5524,
      hair: 0x141312,
      top: 0xc9b8a3,
      pants: 0x252d3a,
      heightScale: 1.02,
    }),
    'seated',
    74.0,
    90.38,
    -0.18,
    1.7
  );
  // West Lounge South Sofa (z = 98.0, facing North -Z)
  register(
    createStylizedHuman({
      role: 'seated',
      skin: 0xf1c27d,
      hair: 0x1f1916,
      top: 0x6b2737,
      pants: 0x1e293b,
      hairStyle: 'short',
      heightScale: 0.99,
      hasTablet: true,
    }),
    'seated',
    72.6,
    97.62,
    Math.PI + 0.08,
    2.6
  );
  // West Lounge Armchair (x = 68.8, facing East +X)
  register(
    createStylizedHuman({
      role: 'seated',
      skin: 0xd9a679,
      hair: 0x3b2a1e,
      top: 0x364958,
      pants: 0x1a202c,
      hairStyle: 'bun',
      heightScale: 0.97,
    }),
    'seated',
    69.25,
    94.0,
    Math.PI * 0.5,
    4.1
  );
  // East Waiting Lounge Sofa (z = 100.6, facing North -Z)
  register(
    createStylizedHuman({
      role: 'seated',
      skin: 0xc68642,
      hair: 0x171412,
      top: 0x334155,
      pants: 0x0f172a,
      hasTablet: true,
      heightScale: 1.01,
    }),
    'seated',
    95.6,
    100.22,
    Math.PI - 0.14,
    1.1
  );
  register(
    createStylizedHuman({
      role: 'seated',
      skin: 0xe6be9a,
      hair: 0x5c3d2e,
      top: 0x8d6e63,
      pants: 0x1e293b,
      hairStyle: 'bob',
      heightScale: 0.96,
    }),
    'seated',
    98.8,
    100.22,
    Math.PI + 0.16,
    3.5
  );

  // --- 6 Walking Residents, Commuters & Couriers ---
  const walkerDefs: Array<{
    opts: BuildCharacterOpts;
    speed: number;
    phase: number;
    waypoints: { x: number; z: number; pause?: number }[];
  }> = [
    {
      opts: { role: 'walker', skin: 0xd9a679, hair: 0x1c1714, top: 0x1e293b, pants: 0x0f172a, hasBag: true, heightScale: 1.03 },
      speed: 2.35,
      phase: 0.0,
      waypoints: [
        { x: 82.0, z: 111.2, pause: 1.2 },
        { x: 82.0, z: 95.0 },
        { x: 92.2, z: 92.4, pause: 2.6 },
        { x: 82.0, z: 93.8 },
      ],
    },
    {
      opts: { role: 'walker', skin: 0x8d5524, hair: 0x111010, top: 0x475569, pants: 0x1e293b, hairStyle: 'bob', heightScale: 0.98 },
      speed: 2.15,
      phase: 1.4,
      waypoints: [
        { x: 74.6, z: 85.4, pause: 2.2 },
        { x: 81.2, z: 88.2 },
        { x: 81.2, z: 109.8, pause: 1.8 },
        { x: 82.6, z: 96.4 },
      ],
    },
    {
      opts: { role: 'walker', skin: 0xe6be9a, hair: 0x3b2a1e, top: 0x2f5d50, pants: 0x1a202c, heightScale: 1.0 },
      speed: 2.0,
      phase: 2.7,
      waypoints: [
        { x: 78.8, z: 94.6 },
        { x: 89.2, z: 94.6, pause: 1.1 },
        { x: 91.2, z: 91.6, pause: 1.8 },
        { x: 79.2, z: 90.8, pause: 0.8 },
      ],
    },
    {
      opts: { role: 'walker', skin: 0xf1c27d, hair: 0x241a15, top: 0x64748b, pants: 0x111827, hasBag: true, heightScale: 1.02 },
      speed: 2.45,
      phase: 3.9,
      waypoints: [
        { x: 90.2, z: 111.5, pause: 1.4 },
        { x: 83.2, z: 104.2 },
        { x: 83.8, z: 86.2, pause: 2.8 },
        { x: 83.2, z: 104.2 },
      ],
    },
    {
      opts: { role: 'walker', skin: 0xc68642, hair: 0x1a1614, top: 0x7c3f2c, pants: 0x1e2430, hairStyle: 'bun', heightScale: 0.97 },
      speed: 1.9,
      phase: 5.0,
      waypoints: [
        { x: 78.8, z: 86.2 },
        { x: 78.8, z: 98.4, pause: 0.6 },
        { x: 85.4, z: 98.4 },
        { x: 85.4, z: 86.2, pause: 1.5 },
      ],
    },
    {
      opts: { role: 'walker', skin: 0xe0b592, hair: 0x191512, top: 0xd6d3d1, pants: 0x1e293b, heightScale: 1.04 },
      speed: 2.25,
      phase: 2.1,
      waypoints: [
        { x: 75.0, z: 111.8, pause: 1.0 },
        { x: 81.2, z: 104.8 },
        { x: 80.2, z: 89.2, pause: 0.8 },
        { x: 89.6, z: 88.2, pause: 1.8 },
        { x: 82.8, z: 104.8 },
      ],
    },
  ];

  walkerDefs.forEach((def) => {
    const start = def.waypoints[0];
    const next = def.waypoints[1];
    const initYaw = Math.atan2(next.x - start.x, next.z - start.z);
    register(
      createStylizedHuman(def.opts),
      'walker',
      start.x,
      start.z,
      initYaw,
      def.phase,
      {
        waypoints: def.waypoints,
        wpIndex: 1,
        pauseTimer: 0,
        speed: def.speed,
      }
    );
  });

  const hasWalkerNear = (x: number, z: number, radius: number): boolean => {
    const r2 = radius * radius;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (e.role !== 'walker') continue;
      const dx = e.group.position.x - x;
      const dz = e.group.position.z - z;
      if (dx * dx + dz * dz < r2) return true;
    }
    return false;
  };

  const update = (dt: number, elapsed: number) => {
    const clampedDt = Math.min(dt, 0.08);
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const t = elapsed + e.phase;

      if (e.role === 'security') {
        // Alert breathing + calm slow scan left-right
        e.torso.position.y = 1.0 + Math.sin(t * 1.9) * 0.008;
        e.head.rotation.y = Math.sin(t * 0.65) * 0.34;
        e.head.rotation.x = Math.sin(t * 0.4) * 0.04;
      } else if (e.role === 'receptionist') {
        // Subtle welcoming posture + desk check
        e.torso.position.y = 1.0 + Math.sin(t * 2.1) * 0.008;
        e.head.rotation.y = Math.sin(t * 0.85) * 0.24;
        e.head.rotation.x = 0.05 + Math.sin(t * 1.4) * 0.04;
        e.armL.rotation.x = Math.sin(t * 3.8) * 0.04;
        e.armR.rotation.x = Math.cos(t * 3.4) * 0.04;
      } else if (e.role === 'seated') {
        // Relaxed sofa posture, subtle conversation head turn or tablet check
        e.torso.position.y = 0.60 + Math.sin(t * 1.6) * 0.007;
        if (e.tablet) {
          e.head.rotation.x = 0.28 + Math.sin(t * 1.1) * 0.04;
          e.head.rotation.y = Math.sin(t * 0.5) * 0.1;
        } else {
          e.head.rotation.y = Math.sin(t * 0.72) * 0.28;
          e.head.rotation.x = Math.sin(t * 1.2) * 0.05;
        }
      } else if (e.role === 'walker' && e.waypoints && e.waypoints.length > 1) {
        let wpIdx = e.wpIndex ?? 0;
        let pauseT = e.pauseTimer ?? 0;

        if (pauseT > 0) {
          pauseT -= clampedDt;
          e.pauseTimer = pauseT;
          // Calm standing idle while paused
          e.legL.rotation.x = THREE.MathUtils.damp(e.legL.rotation.x, 0, 8, clampedDt);
          e.legR.rotation.x = THREE.MathUtils.damp(e.legR.rotation.x, 0, 8, clampedDt);
          e.armL.rotation.x = THREE.MathUtils.damp(e.armL.rotation.x, 0, 8, clampedDt);
          e.armR.rotation.x = THREE.MathUtils.damp(e.armR.rotation.x, 0, 8, clampedDt);
          e.head.rotation.y = Math.sin(t * 0.9) * 0.22;
        } else {
          const target = e.waypoints[wpIdx];
          const dx = target.x - e.group.position.x;
          const dz = target.z - e.group.position.z;
          const dist = Math.hypot(dx, dz);
          const spd = e.speed ?? 2.1;

          if (dist < 0.35) {
            e.pauseTimer = target.pause ?? 0;
            e.wpIndex = (wpIdx + 1) % e.waypoints.length;
          } else {
            const step = Math.min(dist, spd * clampedDt);
            e.group.position.x += (dx / dist) * step;
            e.group.position.z += (dz / dist) * step;

            const targetYaw = Math.atan2(dx, dz);
            let diff = targetYaw - e.group.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            e.group.rotation.y += diff * Math.min(1, clampedDt * 6.5);

            const walkPhase = t * spd * 3.1;
            const swing = Math.sin(walkPhase) * 0.48;
            e.legL.rotation.x = swing;
            e.legR.rotation.x = -swing;
            e.armL.rotation.x = -swing * 0.72;
            e.armR.rotation.x = swing * 0.72;
            e.torso.position.y = 1.0 + Math.abs(Math.sin(walkPhase)) * 0.028;
            e.head.rotation.y = THREE.MathUtils.damp(e.head.rotation.y, 0, 5, clampedDt);
          }
        }
      }
    }
  };

  const dispose = () => {
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material?.dispose();
      }
    });
  };

  const getNpcPositions = () =>
    entries.map((e, i) => ({
      id: `lobby_npc_${i}`,
      role: e.role,
      pos: e.group.position.clone().add(new THREE.Vector3(0, 1.0, 0)),
    }));

  return { group, update, hasWalkerNear, getNpcPositions, dispose };
}
