import { Mesh, MeshBuilder, Scene, Vector3 } from '@babylonjs/core';
import type { ChessPieceType } from '../../types/chess';

// Lathe-turned Staunton silhouettes. One profile family, two proportion styles:
// `wood` (Wood Staunton) is slender and round; `club` (Marble Club) has wider feet, thicker
// waists, shorter necks and chamfered (octagonal) flat parts. Base sits at y = 0, snout of the
// knight points to +Z. Heights are final world units: king ~1.5, pawn ~0.83 (55%).

export type StauntonStyle = 'wood' | 'club';

interface StyleParams {
  foot: number; // radius multiplier below FOOT_TOP
  body: number; // radius multiplier above it
  height: number; // vertical multiplier above FOOT_TOP
  flatSides: number; // tessellation for crenellations / cross arms (8 = chamfered)
}

const STYLES: Record<StauntonStyle, StyleParams> = {
  wood: { foot: 1, body: 1, height: 1, flatSides: 16 },
  club: { foot: 1.15, body: 1.18, height: 0.92, flatSides: 8 },
};

const FOOT_TOP = 0.12;
const TESSELLATION = 40;

type Profile = [number, number][];

function adjustY(y: number, s: StyleParams): number {
  return y <= FOOT_TOP ? y : FOOT_TOP + (y - FOOT_TOP) * s.height;
}

function lathe(name: string, profile: Profile, s: StyleParams, scene: Scene): Mesh {
  const shape = profile.map(
    ([r, y]) => new Vector3(r * (y <= FOOT_TOP ? s.foot : s.body), adjustY(y, s), 0)
  );
  return MeshBuilder.CreateLathe(
    name,
    { shape, tessellation: TESSELLATION, cap: Mesh.NO_CAP },
    scene
  );
}

function ellipsoid(
  name: string,
  radii: [number, number, number],
  at: [number, number, number],
  s: StyleParams,
  scene: Scene,
  tiltX = 0
): Mesh {
  const mesh = MeshBuilder.CreateSphere(name, { diameter: 2, segments: 24 }, scene);
  mesh.scaling.set(radii[0] * s.body, radii[1] * s.height, radii[2] * s.body);
  mesh.position.set(at[0] * s.body, adjustY(at[1], s), at[2] * s.body);
  mesh.rotation.x = tiltX;
  return mesh;
}

function prism(
  name: string,
  size: { d: number; h: number },
  at: [number, number, number],
  s: StyleParams,
  scene: Scene
): Mesh {
  const mesh = MeshBuilder.CreateCylinder(
    name,
    { diameter: size.d, height: size.h * s.height, tessellation: s.flatSides },
    scene
  );
  mesh.position.set(at[0], adjustY(at[1], s), at[2]);
  return mesh;
}

/** Shared foot: wide base with a bead, then the stem starts at FOOT_TOP. */
const foot = (r: number): Profile => [
  [0, 0],
  [r, 0],
  [r, 0.05],
  [r - 0.02, 0.08],
  [r - 0.06, FOOT_TOP],
];

function merge(name: string, parts: Mesh[]): Mesh {
  const merged = Mesh.MergeMeshes(parts, true, true, undefined, false, false);
  if (!merged) {
    return parts[0];
  }
  merged.name = name;
  return merged;
}

function pawn(s: StyleParams, scene: Scene): Mesh {
  const body = lathe(
    'pawnBody',
    [
      ...foot(0.3),
      [0.2, 0.16],
      [0.13, 0.32],
      [0.1, 0.45],
      [0.17, 0.48],
      [0.17, 0.52],
      [0.09, 0.55],
      [0, 0.56],
    ],
    s,
    scene
  );
  const head = ellipsoid('pawnHead', [0.16, 0.16, 0.16], [0, 0.67, 0], s, scene);
  return merge('pawn', [body, head]);
}

function rook(s: StyleParams, scene: Scene): Mesh {
  const body = lathe(
    'rookBody',
    [
      ...foot(0.34),
      [0.25, 0.18],
      [0.2, 0.3],
      [0.19, 0.68],
      [0.25, 0.74],
      [0.26, 0.8],
      [0.26, 0.98],
      [0.18, 0.98],
      [0.18, 0.9],
      [0, 0.9],
    ],
    s,
    scene
  );
  const parts = [body];
  const merlons = 6;
  for (let i = 0; i < merlons; i++) {
    const angle = (i / merlons) * Math.PI * 2;
    const r = 0.22 * s.body;
    parts.push(
      prism(
        `rookMerlon${i}`,
        { d: 0.12, h: 0.12 },
        [Math.cos(angle) * r, 1.03, Math.sin(angle) * r],
        s,
        scene
      )
    );
  }
  return merge('rook', parts);
}

function bishop(s: StyleParams, scene: Scene): Mesh {
  const body = lathe(
    'bishopBody',
    [
      ...foot(0.32),
      [0.22, 0.18],
      [0.14, 0.4],
      [0.1, 0.66],
      [0.18, 0.7],
      [0.18, 0.75],
      [0.09, 0.78],
      [0, 0.79],
    ],
    s,
    scene
  );
  const mitre = ellipsoid('bishopMitre', [0.15, 0.24, 0.15], [0, 0.98, 0], s, scene);
  // The slit: a thin dark-reading groove suggested by a slanted ridge plate.
  const slit = MeshBuilder.CreateBox(
    'bishopSlit',
    { width: 0.03, height: 0.2, depth: 0.32 * s.body },
    scene
  );
  slit.position.set(0.035, adjustY(1.05, s), 0);
  slit.rotation.z = -0.5;
  const finial = ellipsoid('bishopFinial', [0.05, 0.05, 0.05], [0, 1.26, 0], s, scene);
  return merge('bishop', [body, mitre, slit, finial]);
}

function knight(s: StyleParams, scene: Scene): Mesh {
  const club = s.flatSides <= 8;
  const body = lathe(
    'knightBody',
    [...foot(0.33), [0.24, 0.18], [0.2, 0.3], [0.22, 0.38], [0, 0.4]],
    s,
    scene
  );
  // Chest, neck, head and muzzle overlap so the outline reads as one continuous profile.
  const w = club ? 1.15 : 1;
  const chest = ellipsoid('knightChest', [0.19 * w, 0.22, 0.2], [0, 0.5, 0.02], s, scene);
  const neck = ellipsoid('knightNeck', [0.13 * w, 0.27, 0.15], [0, 0.72, 0.0], s, scene, -0.35);
  const head = ellipsoid('knightHead', [0.12 * w, 0.14, 0.2], [0, 0.95, 0.1], s, scene, 0.45);
  const muzzle = ellipsoid('knightMuzzle', [0.09 * w, 0.09, 0.12], [0, 0.86, 0.27], s, scene, 0.6);
  const mane = ellipsoid('knightMane', [0.06 * w, 0.28, 0.08], [0, 0.78, -0.13], s, scene, -0.3);
  const ears = [-1, 1].map((side) => {
    const ear = MeshBuilder.CreateCylinder(
      `knightEar${side}`,
      { height: 0.13, diameterTop: 0, diameterBottom: 0.07, tessellation: club ? 6 : 12 },
      scene
    );
    ear.position.set(side * 0.06 * w * s.body, adjustY(1.1, s), 0.02);
    ear.rotation.set(-0.2, 0, side * -0.25);
    return ear;
  });
  return merge('knight', [body, chest, neck, head, muzzle, mane, ...ears]);
}

function queen(s: StyleParams, scene: Scene): Mesh {
  const body = lathe(
    'queenBody',
    [
      ...foot(0.36),
      [0.25, 0.2],
      [0.15, 0.48],
      [0.11, 0.86],
      [0.2, 0.9],
      [0.2, 0.95],
      [0.12, 0.98],
      [0.17, 1.2],
      [0.12, 1.2],
      [0, 1.18],
    ],
    s,
    scene
  );
  const parts = [body];
  const points = 8;
  for (let i = 0; i < points; i++) {
    const angle = (i / points) * Math.PI * 2;
    parts.push(
      ellipsoid(
        `queenPoint${i}`,
        [0.035, 0.045, 0.035],
        [Math.cos(angle) * 0.16, 1.23, Math.sin(angle) * 0.16],
        s,
        scene
      )
    );
  }
  parts.push(ellipsoid('queenBall', [0.06, 0.06, 0.06], [0, 1.3, 0], s, scene));
  return merge('queen', parts);
}

function king(s: StyleParams, scene: Scene): Mesh {
  const body = lathe(
    'kingBody',
    [
      ...foot(0.38),
      [0.26, 0.2],
      [0.16, 0.5],
      [0.12, 0.9],
      [0.21, 0.94],
      [0.21, 0.99],
      [0.13, 1.02],
      [0.18, 1.18],
      [0.1, 1.25],
      [0, 1.26],
    ],
    s,
    scene
  );
  const upright = prism('kingCrossUp', { d: 0.07, h: 0.24 }, [0, 1.36, 0], s, scene);
  const arm = prism('kingCrossArm', { d: 0.07, h: 0.2 }, [0, 1.4, 0], s, scene);
  arm.rotation.z = Math.PI / 2;
  const finial = ellipsoid('kingFinial', [0.045, 0.045, 0.045], [0, 1.49, 0], s, scene);
  return merge('king', [body, upright, arm, finial]);
}

const BUILDERS: Record<ChessPieceType, (s: StyleParams, scene: Scene) => Mesh> = {
  pawn,
  rook,
  bishop,
  knight,
  queen,
  king,
};

export function createStauntonMesh(type: ChessPieceType, style: StauntonStyle, scene: Scene): Mesh {
  return BUILDERS[type](STYLES[style], scene);
}
