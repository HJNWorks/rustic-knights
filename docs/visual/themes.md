# Scene themes

Implemented (Phase 5). Theme data: `frontend/src/game/appearance.ts` (`THEMES`). Geometry, trays and fog: `frontend/src/game/elements/Environment.ts`. `Board.applyTheme` recolors squares and labels and rebuilds the environment without touching pieces. Platform is 13×17 so the trays fit inside the enclosure. Fog is linear 24–38 from the camera. The square pair now follows the chess convention: a1 is dark.

A theme is a client-only preset. It does not touch rules, FEN, or the server. No HDRI, no skybox photo, no downloaded textures.

## What a theme owns

| Token | Today | Theme replaces it with |
|-------|-------|------------------------|
| Sky | `scene.clearColor = (0.2, 0.2, 0.3)` in `GameScene.createScene` | Clear color plus linear fog so the backdrop ends |
| Play squares | `COLORS.LIGHT_SQUARE` / `DARK_SQUARE` | Per-theme light and dark diffuse colors |
| Labels | Rust boxes and white Arial glyphs in `Board.createBoardLabels` | Tile color and glyph color |
| Surround | `createExtendedGrid`: a 1000×1000 ground and a grey checker apron | A finite platform and a low enclosure. The 1000-unit ground goes away |
| Graveyard | Captures scale to 0 and are disposed | Two trays, materials from the theme |
| HUD accent | CSS `--primary-color` `#cc5500` only | One accent for that theme. See [interface.md](interface.md) |

Lighting stays one hemispheric light. A theme may set `intensity` and `groundColor`. It does not add a shadow generator in the first appearance pass.

Square highlight colors (legal move, check, last ply) stay the shared `COLORS` signals. They are board language, not theme chrome.

## Enclosure

The label ring sits on file/rank indices `-1` and `8` (`createBoardLabels`). Squares occupy `0..7`. The platform is a single ground mesh about 14×14 world units, centered on the board, sitting just under the squares (`y ≈ -0.1`). A low rim or wall sits outside the label ring so the camera cannot orbit into an endless floor.

Do not keep the decorative 5-square checker (`extendedSize = 5`) as a second world. If a theme wants a tiled apron, that tiling is the platform material, bounded by the rim.

Fog: `FOGMODE_LINEAR`, fog color matching the clear color, start near the far rim, end a few units past it. The old blue-grey void is the rustic clear color, not an infinite room.

## Graveyard

Specified here, built with the theme, not before. One tray per side, belonging to the capturer: White's taken black pieces sit on White's tray, and the reverse.

Placement: outside the label ring, along the near and far ranks (White's tray on White's side of the board, Black's tray on Black's). The enclosure rim leaves a gap for the tray so pieces are not inside a wall.

Fifteen slots, which is every non-king piece:

- Front row: 8 pawn slots, filled left to right in capture order.
- Back row: 7 officer slots (rook, knight, bishop, queen), filled left to right in capture order.

The king is never parked. Checkmate ends the game with the king still on its square.

The captured mesh is kept, not disposed. It stands in the slot at about `0.6` of its board scale so the tray reads as taken material, not a second army. Tray mesh and material come from the theme (wood lip, stone ledge). Motion into the slot is in [animations.md](../rendering/animations.md).

## Presets

Ids: `rustic-table` (default), `wood-hall`, `marble-court`.

### Rustic table

The current brand look, pulled in from infinity.

- Clear / fog: `(0.2, 0.2, 0.3)`
- Squares: warm off-white `(0.8, 0.8, 0.7)` and true black, as today
- Labels: rust tile `(183, 65, 14) / 255`, white glyphs
- Platform: dark stained wood apron. Low wooden rail on four sides
- Accent: rust `#cc5500`

### Wood hall

- Clear / fog: warm brown-grey, about `(0.28, 0.20, 0.14)`
- Squares: boxwood light and walnut dark
- Labels: darker wood tiles, cream glyphs
- Enclosure: paneled walls close around the platform, taller than the rail but still under the camera's upper beta so the board stays readable
- Accent: a deeper amber, one token, not a second brand color fighting rust on other themes

### Marble court

- Clear / fog: cool grey, about `(0.45, 0.48, 0.50)`
- Squares: pale stone and a dark green-grey marble
- Labels: stone tiles, dark glyphs on the light ring
- Enclosure: a thick plinth under the board and a low balustrade
- Accent: stone grey with a thin warm edge so Pause and the menu still match the panel style in [interface.md](interface.md)

## Later wiring

`localStorage` key and the Settings control live in [interface.md](interface.md). Applying a theme rebuilds platform, rim, fog, square materials, label materials, and tray meshes. It does not rebuild the chessops position. Piece silhouette is a separate id ([piece-sets.md](../rendering/piece-sets.md)).
