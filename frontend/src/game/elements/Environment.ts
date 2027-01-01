import * as BABYLON from '@babylonjs/core';
import type { Rgb, SceneTheme } from '../appearance';
import type { ChessColor } from '../../types/chess';

// Board squares span -4..4 on x/z, the label ring -5..5. Trays sit just outside the ring along
// each player's near edge, and the platform and enclosure close around everything.
const PLATFORM_HALF_X = 6.5;
const PLATFORM_HALF_Z = 8.5;
const PLATFORM_TOP = -0.05;
const TRAY_INNER_Z = 5.35;
const TRAY_DEPTH = 1.9;
const TRAY_TOP = 0.05;
export const TRAY_PIECE_SCALE = 0.6;

const color3 = ([r, g, b]: Rgb) => new BABYLON.Color3(r, g, b);

function material(scene: BABYLON.Scene, name: string, rgb: Rgb, specular = 0.08) {
  const mat = new BABYLON.StandardMaterial(name, scene);
  mat.diffuseColor = color3(rgb);
  mat.specularColor = new BABYLON.Color3(specular, specular, specular);
  return mat;
}

function box(
  scene: BABYLON.Scene,
  name: string,
  size: { w: number; h: number; d: number },
  at: { x: number; y: number; z: number },
  mat: BABYLON.Material
): BABYLON.Mesh {
  const mesh = BABYLON.MeshBuilder.CreateBox(
    name,
    { width: size.w, height: size.h, depth: size.d },
    scene
  );
  mesh.position.set(at.x, at.y, at.z);
  mesh.material = mat;
  mesh.isPickable = false;
  return mesh;
}

/** Four sides of a rectangular frame at the platform edge. */
function frame(
  scene: BABYLON.Scene,
  name: string,
  thickness: number,
  height: number,
  y: number,
  mat: BABYLON.Material
): BABYLON.Mesh[] {
  const hx = PLATFORM_HALF_X + thickness / 2;
  const hz = PLATFORM_HALF_Z + thickness / 2;
  return [
    box(
      scene,
      `${name}_n`,
      { w: hx * 2 + thickness, h: height, d: thickness },
      { x: 0, y, z: hz },
      mat
    ),
    box(
      scene,
      `${name}_s`,
      { w: hx * 2 + thickness, h: height, d: thickness },
      { x: 0, y, z: -hz },
      mat
    ),
    box(scene, `${name}_e`, { w: thickness, h: height, d: hz * 2 }, { x: hx, y, z: 0 }, mat),
    box(scene, `${name}_w`, { w: thickness, h: height, d: hz * 2 }, { x: -hx, y, z: 0 }, mat),
  ];
}

function enclosure(scene: BABYLON.Scene, theme: SceneTheme, mat: BABYLON.Material): BABYLON.Mesh[] {
  switch (theme.enclosureStyle) {
    case 'rail':
      return frame(scene, 'env_rail', 0.25, 0.35, PLATFORM_TOP + 0.175, mat);
    case 'walls':
      return frame(scene, 'env_wall', 0.3, 1.4, PLATFORM_TOP + 0.7, mat);
    case 'balustrade': {
      const meshes = [
        box(scene, 'env_plinth', { w: 10.8, h: 0.08, d: 10.8 }, { x: 0, y: -0.01, z: 0 }, mat),
        ...frame(scene, 'env_balustrade_base', 0.35, 0.15, PLATFORM_TOP + 0.075, mat),
        ...frame(scene, 'env_balustrade_rail', 0.3, 0.1, PLATFORM_TOP + 0.7, mat),
      ];
      const postX = PLATFORM_HALF_X + 0.175;
      const postZ = PLATFORM_HALF_Z + 0.175;
      const posts: [number, number][] = [];
      for (let x = -postX; x <= postX + 1e-6; x += (postX * 2) / 8) {
        posts.push([x, -postZ], [x, postZ]);
      }
      for (let z = -postZ + (postZ * 2) / 10; z < postZ - 1e-6; z += (postZ * 2) / 10) {
        posts.push([-postX, z], [postX, z]);
      }
      posts.forEach(([x, z], i) => {
        const post = BABYLON.MeshBuilder.CreateCylinder(
          `env_post_${i}`,
          { height: 0.55, diameterTop: 0.14, diameterBottom: 0.2, tessellation: 10 },
          scene
        );
        post.position.set(x, PLATFORM_TOP + 0.375, z);
        post.material = mat;
        post.isPickable = false;
        meshes.push(post);
      });
      return meshes;
    }
  }
}

function tray(scene: BABYLON.Scene, side: ChessColor, mat: BABYLON.Material): BABYLON.Mesh[] {
  const sign = side === 'white' ? -1 : 1;
  const centerZ = sign * (TRAY_INNER_Z + TRAY_DEPTH / 2);
  const width = 8.4;
  const lip = 0.08;
  const name = `env_tray_${side}`;
  return [
    box(
      scene,
      `${name}_bed`,
      { w: width, h: 0.1, d: TRAY_DEPTH },
      { x: 0, y: TRAY_TOP - 0.05, z: centerZ },
      mat
    ),
    box(
      scene,
      `${name}_lip_in`,
      { w: width, h: 0.18, d: lip },
      { x: 0, y: TRAY_TOP + 0.04, z: centerZ - (sign * TRAY_DEPTH) / 2 },
      mat
    ),
    box(
      scene,
      `${name}_lip_out`,
      { w: width, h: 0.18, d: lip },
      { x: 0, y: TRAY_TOP + 0.04, z: centerZ + (sign * TRAY_DEPTH) / 2 },
      mat
    ),
    box(
      scene,
      `${name}_lip_l`,
      { w: lip, h: 0.18, d: TRAY_DEPTH },
      { x: -width / 2, y: TRAY_TOP + 0.04, z: centerZ },
      mat
    ),
    box(
      scene,
      `${name}_lip_r`,
      { w: lip, h: 0.18, d: TRAY_DEPTH },
      { x: width / 2, y: TRAY_TOP + 0.04, z: centerZ },
      mat
    ),
  ];
}

/**
 * World position of a graveyard slot on `owner`'s tray (the capturer). Pawns fill the front row
 * (8 slots, toward the board), officers the back row (7 slots). Index counts left to right from
 * the owner's point of view.
 */
export function traySlotPosition(
  owner: ChessColor,
  row: 'pawn' | 'officer',
  index: number
): BABYLON.Vector3 {
  const sign = owner === 'white' ? -1 : 1;
  const count = row === 'pawn' ? 8 : 7;
  const spacing = 1;
  const offset = (index - (count - 1) / 2) * spacing;
  // White looks toward +z, so its left is -x. Black's left is +x.
  const x = owner === 'white' ? offset : -offset;
  const rowDepth = row === 'pawn' ? 0.5 : 1.4;
  return new BABYLON.Vector3(x, TRAY_TOP, sign * (TRAY_INNER_Z + rowDepth));
}

export const TRAY_SURFACE_Y = TRAY_TOP;

/** Builds platform, enclosure and trays for `theme`. The caller disposes the returned meshes. */
export function buildEnvironment(scene: BABYLON.Scene, theme: SceneTheme): BABYLON.Mesh[] {
  const platformMat = material(scene, 'env_platform_mat', theme.platform);
  const enclosureMat = material(scene, 'env_enclosure_mat', theme.enclosure, 0.15);
  const trayMat = material(scene, 'env_tray_mat', theme.tray, 0.12);

  const platform = box(
    scene,
    'env_platform',
    { w: PLATFORM_HALF_X * 2, h: 0.3, d: PLATFORM_HALF_Z * 2 },
    { x: 0, y: PLATFORM_TOP - 0.15, z: 0 },
    platformMat
  );

  return [
    platform,
    ...enclosure(scene, theme, enclosureMat),
    ...tray(scene, 'white', trayMat),
    ...tray(scene, 'black', trayMat),
  ];
}

export function disposeEnvironment(meshes: BABYLON.Mesh[]): void {
  const materials = new Set<BABYLON.Material>();
  meshes.forEach((mesh) => {
    if (mesh.material) materials.add(mesh.material);
    mesh.dispose();
  });
  materials.forEach((mat) => mat.dispose());
}

/** Clear color, linear fog and hemispheric light for `theme`. */
export function applySceneAtmosphere(
  scene: BABYLON.Scene,
  light: BABYLON.HemisphericLight,
  theme: SceneTheme
): void {
  const [r, g, b] = theme.clear;
  scene.clearColor = new BABYLON.Color4(r, g, b, 1);
  scene.fogMode = BABYLON.Scene.FOGMODE_LINEAR;
  scene.fogColor = new BABYLON.Color3(r, g, b);
  scene.fogStart = 24;
  scene.fogEnd = 38;
  light.intensity = theme.lightIntensity;
  light.groundColor = color3(theme.lightGround);
}
