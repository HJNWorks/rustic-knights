# Animations

## Current (Phase 1)

`ChessGame.play` commits first. `Board.applyLegalMove` then plays Babylon tweens from `frontend/src/game/rendering/tween.ts` (~200 ms, cubic ease-out, 12 frames at 60 fps). `GameScene.animating` ignores picks until the move and camera tween finish.

1. Quiet move: lerp mesh x/z, hold y.
2. Capture: scale the captured mesh to 0 over the same window, then dispose. Shared materials are not faded.
3. Castling: king lerp and rook lerp in parallel.
4. En passant: mover lerp plus scale-out of the pawn on `flags.enPassantCapture`.
5. Promotion: arrive on the last rank, then swap the mesh type.
6. Camera: copy the outgoing pose onto the incoming `ArcRotateCamera`, tween alpha/beta/radius to that side's default (~250 ms), restore alpha limits, then `attachControl`.

`Board.movePiece` still teleports. Live play uses `applyLegalMove`.

CSS: Radix modal `overlayShow` / `contentShow`. Button hover `translateY(-2px)`. Piece hover scale 1.1 remains discrete.

## Later

Stockfish (Phase 2) uses the same `commitMove` / `applyLegalMove` path. Online opponent moves use the same path. Server rejections snap back without a reverse animation (`replaceAllPieces`).

## Capture and graveyard

Implemented in `Board.captureBeat` (Phase 5). The mover's lerp, the victim's tip-and-slide and the capturer's beat run in parallel, ~330 ms in all. FEN loads, server resyncs and piece-set switches rebuild the trays without animation (`Board.setGraveyard`, `Board.graveyardFromMaterial`).

Quiet moves stay the ~200 ms lerp. A capture keeps the mesh and parks it on the capturer's tray ([themes.md](../visual/themes.md)). The whole beat stays under ~400 ms so a clock ([clocks.md](../mechanics/clocks.md)) is not stalled waiting on the animation. Picks stay ignored until it finishes, same as `GameScene.animating` today.

1. Mover lerps to the square as now.
2. The taken piece plays a short beat, then moves to the next open slot and settles at about `0.6` scale, standing upright.
3. En passant uses the same beat on the pawn behind the mover, not on the destination square.

Beat by the piece that captures:

- Pawn takes: tip the taken piece toward the tray, then slide it into the slot.
- Knight takes: a small rear on the knight (brief rotation), then the taken piece falls and is carried to the slot.
- Rook or queen takes: a brief lift on the capturer (tower), then it settles on the square while the taken piece goes to the tray.
- King takes: no flourish. Same path as a pawn take, without the extra lift. The king must stay readable.
- Bishop takes: same as a pawn take.

Slot order is in [themes.md](../visual/themes.md): pawns along the front row, officers along the back, capture order within the row. Promotion that replaces a mesh does not pass through the graveyard. The old promoted pawn mesh is the one that was already on the board; it is swapped in place as today.

Out of scope: piece idle bob, cloth, particles on capture.
