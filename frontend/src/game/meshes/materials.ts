import * as BABYLON from '@babylonjs/core';
import type { PieceSetId } from '../appearance';
import type { ChessColor } from '../../types/chess';
import { COLORS } from '../../util/constants';

/** Soft marble veins drawn once per color on a small canvas. No downloaded image. */
function marbleTexture(
  scene: BABYLON.Scene,
  name: string,
  base: string,
  vein: string,
  seed: number
): BABYLON.DynamicTexture {
  const size = 256;
  const texture = new BABYLON.DynamicTexture(name, { width: size, height: size }, scene, true);
  const ctx = texture.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  let state = seed;
  const rand = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  ctx.strokeStyle = vein;
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    ctx.globalAlpha = 0.25 + rand() * 0.35;
    ctx.lineWidth = 1 + rand() * 2.5;
    ctx.beginPath();
    let x = rand() * size;
    let y = 0;
    ctx.moveTo(x, y);
    while (y < size) {
      const nx = x + (rand() - 0.5) * 70;
      const ny = y + 30 + rand() * 40;
      ctx.quadraticCurveTo(x + (rand() - 0.5) * 60, (y + ny) / 2, nx, ny);
      x = nx;
      y = ny;
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  texture.update();
  return texture;
}

/** One material per color for `set`. Shared by every piece type of that color. */
export function createSetMaterial(
  scene: BABYLON.Scene,
  set: PieceSetId,
  color: ChessColor
): BABYLON.StandardMaterial {
  const mat = new BABYLON.StandardMaterial(`piece_${set}_${color}`, scene);
  const white = color === 'white';
  switch (set) {
    case 'rustic':
      mat.diffuseColor = white ? COLORS.WHITE : COLORS.BLACK;
      break;
    case 'wood-staunton':
      // Boxwood and ebony: no photo texture, specular does the work.
      mat.diffuseColor = white
        ? new BABYLON.Color3(0.86, 0.7, 0.48)
        : new BABYLON.Color3(0.11, 0.08, 0.07);
      mat.specularColor = white
        ? new BABYLON.Color3(0.12, 0.1, 0.08)
        : new BABYLON.Color3(0.35, 0.3, 0.28);
      mat.specularPower = white ? 24 : 48;
      break;
    case 'marble-club':
      // Carrara and a dark green-black marble, kept lighter than a fully black square.
      mat.diffuseTexture = white
        ? marbleTexture(scene, 'marble_white', '#eeece7', '#9a9a98', 7)
        : marbleTexture(scene, 'marble_black', '#26302c', '#7d8a84', 13);
      mat.specularColor = new BABYLON.Color3(0.45, 0.45, 0.45);
      mat.specularPower = 64;
      break;
  }
  return mat;
}
