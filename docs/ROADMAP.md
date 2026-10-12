# Roadmap

Status as of 2026-10: all planned phases are in, through Phase 4 multiplayer and the appearance and clocks phase. Remaining work is listed under "Out of scope until later".

## Current product

| Surface | What exists |
|---------|-------------|
| Frontend | React 19 + Vite + Babylon.js 6. Three procedural piece sets, three scene themes with graveyard trays, dual ArcRotate cameras, chip HUD with optional clocks, pause overlay, promotion and game-over overlays, How to Play, Settings |
| Rules | chessops adapter in `ChessGame.ts`. Castling, en passant, promotion, checkmate/stalemate |
| Modes | Hot-seat vs self (camera tween). Vs bot: human White, Stockfish UCI, camera stays on White. Online: create or join by id / invite link, server-validated |
| Auth UI | Login, register, guest against Actix on 8080. Local start still works if the API is down |
| Networking | `GameSocket.ts` speaks the [protocol](architecture/protocol.md) on `/ws/game/{id}`. Frontend `API_URL` is `http://localhost:8080` |
| Backend | Actix on default port 8080. `GET /health`. JWT required on `/game/*`, `?token=` on `/ws/game/{id}`. In-memory rooms validate with shakmaty. Mongo if `MONGODB_URI` is reachable, else in-memory. Passwords hashed with bcrypt on both backends |
| AI | Stockfish.js 19 lite-single in a Worker. Rust `tch` tree removed |

Known remaining issues:

- No dedicated mobile layout

## Keep, replace, add

| Area | Action |
|------|--------|
| React menus, HUD, GameView canvas | Keep |
| `Board`, `Square`, `Piece`, procedural meshes | Keep, then polish |
| Dual cameras, rust palette, contour highlights | Keep as the visual baseline |
| `User`, `GameSession`, auth/lobby handlers, `DbConnection` | Keep |
| Custom legality in `Move.ts` / `ChessGame.ts` | Replace with chessops. Keep `ChessGame` as a thin adapter |
| Dual picking, pause wiring, mesh-name color | Done in Phase 0. Left-click pick vs orbit in Phase 1 |
| `backend/src/ai` and Cargo `tch` | Removed in Phase 3 |
| `scene.gltf` | Keep on disk. Do not load until an art pass |
| `GameSocket.ts` | Rewritten in Phase 4 against the shared protocol |

Do not rewrite the Babylon scene. Do not rewrite the backend in Node.

## Phases

### Phase 0 - Playable local chess (frontend only)

Done. chessops adapter, promotion and game-over overlays, single pointer path, metadata piece color, pause without unmounting the canvas.

### Phase 1 - Presentation

Done. Meshes spawn from chessops `placedPieces()`. `?fen=` is consumed once. Left click picks. Right/middle orbit. Move lerp, capture scale-out, castle/ep, promotion swap, camera tween. Picks ignored while `animating`.

### Phase 2 - AI opponent

Done. Stockfish 19 lite-single WASM worker (`uci` / `isready` / `Skill Level` / `go movetime 500`). Menu: Play vs Self vs Play vs Bot (Easy 0 / Normal 5 / Hard 10 / Strong 20). Human is White. No camera flip in bot games. `playUci` on chessops. Thinking HUD. How to Play and Settings overlays. Explicit `camera.fov = 0.8`. Menu background is a CSS rust gradient (no missing PNG).

### Phase 3 - Backend aligned with the client

Done. Actix default `PORT` is 8080, matching `frontend/src/config.ts`. `GET /health` is public. `JwtMiddleware` rejects missing or invalid Bearer tokens on `/game/*`. Player id is `Claims.sub`, not a JSON body field. `create_user` hashes with `bcrypt::DEFAULT_COST` on Mongo and in-memory. Guest passwords are hashed once. `MONGODB_URI` is optional: connect, or log and fall back to in-memory. Unique index on `username` after Mongo connect. `tch` / `backend/src/ai` removed. CI job `cargo-check` runs `cargo check --manifest-path backend/Cargo.toml` without libtorch.

### Phase 4 - Multiplayer

Done. `GET /ws/game/{id}?token=JWT` registered. Shared JSON schema (`state`, `move`, `error`; FEN, UCI, game id, result) in [architecture/protocol.md](architecture/protocol.md). Per-game rooms validate with `shakmaty` and persist `moves`, `fen`, `status`, `result` on `GameSession`. Opening a waiting game takes the Black seat; later sockets spectate. Menu: Play Online (create, join by id, `?game=` invite link, guest auto-login). Client plays its own move optimistically, animates opponent moves, and snaps to the server FEN on rejection or mismatch. Black's camera faces Black. No clocks, resign, draw offers, or reconnect backoff yet.

### Phase 5 - Appearance and clocks

Done. Client-only, persisted in `localStorage` (`rustic-knights-appearance`), switchable live from Settings or Pause:

- Scene themes `rustic-table`, `wood-hall`, `marble-court`: bounded platform, rail / walls / balustrade, linear fog, per-theme squares, labels and accent ([visual/themes.md](visual/themes.md)). a1 is now a dark square
- Graveyard trays: captures park on the capturer's tray at 0.6 scale with a per-capturer beat under ~350 ms ([rendering/animations.md](rendering/animations.md))
- Piece sets `rustic` (knight, pawn and yaw fixes), `wood-staunton`, `marble-club` ([rendering/piece-sets.md](rendering/piece-sets.md))
- Chip HUD, FPS behind a toggle or `?fps=1` ([visual/interface.md](visual/interface.md))
- Restricted-time local games: untimed, 1+0, 3+2, 10+0, custom ([mechanics/clocks.md](mechanics/clocks.md)). Online games stay untimed

## Out of scope until later

- Training a custom RL model
- In-process PyTorch (`tch`) on the game server
- Dual rule engines (custom TypeScript plus chessops)
- Loading the unused GLTF as the default look
- Human as Black vs bot, mobile layout
- Server-side clocks, resign and draw offers for online games
