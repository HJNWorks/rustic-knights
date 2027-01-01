import { Scene, Vector3, MeshBuilder, Mesh } from '@babylonjs/core';

// Rustic knight. Body, neck, head and muzzle are overlapping ellipsoids so the profile is one
// continuous shape instead of boxes on a tilted cylinder. The snout points to +Z.
function ellipsoid(name: string, scene: Scene, radii: Vector3, at: Vector3, tiltX: number): Mesh {
  const mesh = MeshBuilder.CreateSphere(name, { diameter: 2, segments: 24 }, scene);
  mesh.scaling = radii;
  mesh.position = at;
  mesh.rotation.x = tiltX;
  return mesh;
}

export function createKnightMesh(scene: Scene): Mesh {
  const base = MeshBuilder.CreateCylinder(
    'knightBase',
    {
      height: 0.1,
      diameter: 0.35,
      tessellation: 32,
    },
    scene
  );

  const body = MeshBuilder.CreateCylinder(
    'knightBody',
    {
      height: 0.3,
      diameterTop: 0.22,
      diameterBottom: 0.3,
      tessellation: 32,
    },
    scene
  );
  body.position.y = 0.2;

  const chest = ellipsoid(
    'knightChest',
    scene,
    new Vector3(0.12, 0.14, 0.13),
    new Vector3(0, 0.4, 0.02),
    0
  );
  const neck = ellipsoid(
    'knightNeck',
    scene,
    new Vector3(0.085, 0.17, 0.1),
    new Vector3(0, 0.55, 0),
    -0.35
  );
  const head = ellipsoid(
    'knightHead',
    scene,
    new Vector3(0.08, 0.09, 0.14),
    new Vector3(0, 0.7, 0.07),
    0.45
  );
  const muzzle = ellipsoid(
    'knightMuzzle',
    scene,
    new Vector3(0.06, 0.06, 0.08),
    new Vector3(0, 0.64, 0.19),
    0.6
  );
  const mane = ellipsoid(
    'knightMane',
    scene,
    new Vector3(0.04, 0.18, 0.05),
    new Vector3(0, 0.6, -0.09),
    -0.3
  );

  const ear1 = MeshBuilder.CreateCylinder(
    'knightEar1',
    {
      height: 0.09,
      diameterTop: 0.0,
      diameterBottom: 0.05,
      tessellation: 8,
    },
    scene
  );
  ear1.position = new Vector3(0.04, 0.8, 0.02);
  ear1.rotation = new Vector3(-0.2, 0, -0.25);

  const ear2 = ear1.clone('knightEar2');
  ear2.position.x = -0.04;
  ear2.rotation.z = 0.25;

  const merged = Mesh.MergeMeshes(
    [base, body, chest, neck, head, muzzle, mane, ear1, ear2],
    true,
    true,
    undefined,
    false,
    true
  );

  if (merged) {
    merged.name = 'knight';
  }

  return merged || base;
}
