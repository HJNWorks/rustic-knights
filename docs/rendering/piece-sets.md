# Piece sets

Implemented (Phase 5). Rustic builders are in `frontend/src/game/meshes/{pawn,knight,…}.ts`; Wood Staunton and Marble Club share the lathe family in `meshes/staunton.ts` with two proportion styles (`wood`, `club`). Materials, including the code-drawn marble veins, are in `meshes/materials.ts`, one material per color per set. `createPiece(…, pieceSet)` dispatches; `Board.setPieceSet` swaps live. The bishop slit is a slanted ridge plate, not a boolean cut.

`frontend/public/assets/chess_pieces/scene.gltf` stays on disk and stays unloaded. See [meshes.md](meshes.md) and [licensing.md](../git/licensing.md).

## Selection

Ids: `rustic` (default), `wood-staunton`, `marble-club`.

The id is chosen in Settings and stored with the theme. See [interface.md](../visual/interface.md). A later `createCustomMesh` takes the set id and dispatches to that set's builders. `Piece` and `Board` keep one material pair per type and color; the set decides the mesh and the material parameters.

Switching set mid-game rebuilds meshes from `chessops` `placedPieces()` and from the graveyard slots. It does not replay the move list.

Both colors of a set share one silhouette. Color is the material, not a second scale. `COLOR_SCALES` in `meshes/index.ts` stays `1.0` / `1.0`.

## Rustic (repair the current set)

Source files: `pawn.ts`, `rook.ts`, `knight.ts`, `bishop.ts`, `queen.ts`, `king.ts`, `meshes/index.ts`, and `Piece.createPiece`.

Keep the merged-primitive construction. Fix three defects before treating this set as done.

### Knight profile

`createKnightMesh` builds the head from boxes (`knightHeadBase`, `knightSnout`) sitting on a cylinder neck rotated by `0.15π`. The join is a hard edge. Replace the boxes with a lathe or a short chain of spheres and capsules so the body, neck, and head are one continuous profile. Keep the ears small. Do not raise tessellation alone and leave the boxes.

### Pawn height

`createPawnMesh` puts the head near `y = 0.4` on a short stem. `PIECE_SCALES.pawn` is `1.2`, while the knight mesh is taller and then scaled by `1.5`, so pawns read small on the square.

Target proportion: pawn height about 55% of the king height in the same set (Staunton club pieces are about a 2 in pawn and a 3.75 in king). Prefer a slightly taller stem and a larger head in `pawn.ts`, then a scale that hits that ratio. Do not scale the pawn so large that it collides with the piece behind it.

### Black knights face White

The snout is built toward `+Z`. `createPiece` never sets `rotation.y`, so Black knights face the same world direction as White and look backwards from Black's side.

When the piece type is `knight` and the color is black, set `mesh.rotation.y = π` after the mesh is placed. White knights stay at yaw `0` (snout toward `+Z`, toward Black). Other rustic pieces are cylinders and do not need a yaw. Promotion to a knight uses the same rule.

## Wood Staunton

A rounder set. Builders are new functions, not a flag on the rustic boxes.

- Bodies are lathe profiles: wide foot, narrow stem, collar under the head.
- Pawn: turned ball head and a clear collar, same ~55% king-height ratio.
- Rook: tapered turret and a rounded crenellation, not a flat box crown.
- Bishop: a mitre with a slit, blended into the collar.
- Knight: one smooth profile from chest to nose. No box snout. Ears stay readable from the default camera.
- Queen: coronet of rounded points.
- King: cross on a rounded finial.

Materials: `StandardMaterial` is enough if specular is set. White pieces are boxwood (warm light diffuse, low specular). Black pieces are ebony (near-black diffuse, a little specular so the silhouette catches the hemispheric light). No wood-photo texture.

## Marble club

Heavier and blockier than Wood Staunton, still chamfered. This is the club / display set, not a copy of the rustic boxes.

- Wider feet, shorter necks, thicker waists.
- Edges are beveled. A box may be used only where a real Staunton piece is flat (rook crenellations, king cross), and those boxes get a small chamfer or extra segments so the rim is not a razor.
- Knight: a chunky head, but the neck-to-jaw transition is a wedge or lathe, not the current `headBase` / `snout` pair.

Materials: white Carrara and a dark green-black marble. Veins come from a small canvas `DynamicTexture` generated in code (a few soft curves), shared by all white pieces and all black pieces. Do not download a marble image.

Specular is higher than rustic plastic and lower than a mirror. The dark marble must stay lighter than a fully black square, or the piece disappears. If that fails, lift the dark-square color for this theme only ([themes.md](../visual/themes.md)), not the shared highlight colors.

## Shared rules

- Base of the mesh sits on the square top (`y = 0.3` in `createPiece` today).
- Mesh name `{type}_{x}_{y}` and metadata stay as in [components.md](components.md).
- One set per game. Do not mix rustic knights with marble pawns.
- Capture scale-out remains until the graveyard motion in [animations.md](animations.md) is built. The set id does not change that path by itself.
