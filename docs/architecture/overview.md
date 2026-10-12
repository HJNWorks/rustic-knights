# Architecture overview

## Layers

```
index.tsx
  App.tsx  (menu | playing | paused)
    MainMenu + AuthContext
    GameView  -> BABYLON.Engine + createGameScene()
      GameScene
        Board / Square / Piece / meshes
        ChessGame / Move          (current rules, to be replaced)
    PauseMenu
```

React owns shell, auth UI, and HUD. Babylon owns the 3D scene, picking, cameras, and (today) calling into custom chess rules.

The Rust crate is a separate HTTP process. The running game does not depend on it.

## Data flow (current)

1. `GameView` creates an engine and `createGameScene(engine, canvas, onState)`.
2. `GameScene` constructs `Board` then `ChessGame(board)`.
3. Pointer down picks a mesh. Piece vs square is decided by `board.isPiece()`.
4. Valid-move highlights come from `Piece.getValidMoves()` which brute-forces `Move.isValid()` over 64 squares.
5. `chessGame.makeMove(from, to)` mutates the board, flips turn, highlights check/endangered.
6. `GameScene` updates React HUD via `onGameStateUpdate` (turn, scores). Timer is a React interval, not a chess clock.
7. On turn change, `flipCamera()` swaps `WhiteCamera` / `BlackCamera`.

`scene.metadata` holds `board`, `whiteCamera`, `blackCamera`, `currentCamera`, `gameSceneInstance`.

## File map

| Area | Path |
|------|------|
| App shell | `frontend/src/App.tsx` |
| HUD / canvas | `frontend/src/components/GameView.tsx` |
| Scene | `frontend/src/game/elements/GameScene.ts` |
| Board / pieces / squares | `frontend/src/game/elements/{Board,Piece,Square}.ts` |
| Rules | `frontend/src/game/rules/{ChessGame,Move}.ts` |
| Types | `frontend/src/types/chess.ts`, `protocol.ts`, `user.ts` |
| Meshes | `frontend/src/game/meshes/` |
| Online transport | `frontend/src/game/p2p/GameSocket.ts`, `frontend/src/util/gameService.ts` |
| Auth | `frontend/src/util/authService.ts`, `AuthContext.tsx` |
| API base | `frontend/src/config.ts` (`http://localhost:8080`) |
| Backend | `backend/src/main.rs` |

HUD state is `GameState` in `GameScene.ts`. Network messages are `ServerMessage` / `ClientMessage` in `protocol.ts`.

## Backend (current)

Actix `HttpServer` on `HOST`/`PORT` (default `127.0.0.1:8080`). CORS allows any origin. `JwtMiddleware` is registered. Invalid or missing Bearer tokens return 401 except on `/auth/login`, `/auth/register`, `/auth/guest`, `/health`, `/ws/*` (token checked in the handler), and CORS `OPTIONS`.

Registered routes:

- `GET /health` (no auth)
- `POST /auth/login`, `POST /auth/register`, `GET /auth/guest`
- `POST /game/create`, `POST /game/{game_id}/join` (JWT required. Player id from `Claims.sub`)
- `GET /ws/game/{game_id}?token=JWT` (WebSocket. See [protocol.md](protocol.md))

If `MONGODB_URI` is set, `connect()` runs and a unique index is created on `username`. On missing URI or connection failure, the process logs and uses `create_in_memory_db()`. The same `DbConnection` is cloned into each worker. `create_user` hashes with `bcrypt::DEFAULT_COST` on both backends. The `tch` AI crate tree is gone.

`GameSession` stores player ids, `moves: Vec<String>` (UCI), `fen`, `result`, and `Waiting | InProgress | Completed`.

## Target data flow

```
React HUD
    ^
    |  game status, clocks, result
GameScene  <-->  ChessGame adapter  <-->  chessops position
    |                                      ^
    |  apply UCI / animate mesh            |  FEN
    v                                      |
Board / Piece                              Stockfish worker (Phase 2)
                                           |
Online: GameSocket <--> Actix WS room <--> shakmaty + GameSession
```

Local play (Phases 0-2) does not require the Rust process. Multiplayer (Phase 4) makes the server authoritative. The client still uses chessops for legal-move previews.

## Auth vs play

Starting a local game calls `guestLogin()` if unauthenticated, then mounts `GameView`. Play Online waits for a token (guest if needed), passes it to the scene, and the scene opens the socket. No matchmaking queue: players share a game id or invite link.
