# Multiplayer protocol

Phase 4. One WebSocket per player per game. The server owns the position. The client renders, previews legal moves with chessops, and plays its own move optimistically.

Types: `backend/src/models/protocol.rs` and `frontend/src/types/protocol.ts`. Keep them in sync by hand.

## Lifecycle

1. White: `POST /game/create` (Bearer JWT) returns `{ game_id }`. The HUD offers a `?game=<id>` invite link.
2. Each player opens `GET /ws/game/{game_id}?token=<JWT>`. Browsers cannot set headers on a WebSocket upgrade, so the token is a query param. `JwtMiddleware` skips `/ws/`; the handler decodes the token itself.
3. If the game has no Black and the caller is not White, the caller takes Black (same as `POST /game/{id}/join`). Status moves `Waiting -> InProgress`.
4. Anyone else connects as a spectator (`color: null`). Spectators receive every message and cannot move.

| Connect failure | Status |
|-----------------|--------|
| Missing or invalid token | 401 |
| Unknown game id | 404 |
| Join failed | 409 |

## Messages

All frames are JSON text with a `type` tag.

Client to server:

| `type` | Fields | Notes |
|--------|--------|-------|
| `move` | `uci` | Long algebraic, promotion suffix lowercase (`e7e8q`) |

Server to client:

| `type` | Fields | When |
|--------|--------|------|
| `state` | `game_id`, `fen`, `moves[]`, `status`, `result`, `color`, `white_connected`, `black_connected` | On connect, and to everyone in the room whenever a socket joins or leaves. `color` is the receiver's seat |
| `move` | `uci`, `fen`, `result` | Broadcast to the whole room after the server accepts a move, including the mover |
| `error` | `message`, `fen` | Only to the sender of a rejected move. `fen` is authoritative |

`status` is `Waiting | InProgress | Completed`. `result` is `1-0`, `0-1`, `1/2-1/2`, or `null`.

Rejections: spectator, not `InProgress`, wrong side to move, unparseable UCI, illegal in the current position.

## Server

`handlers/websocket.rs`. A `Rooms` map (`Mutex<HashMap<game_id, Room>>`) is shared app data. A `Room` holds a `shakmaty::Chess`, the UCI list, status, result, and the connected sockets with their seat. It is built on first connect by replaying `GameSession.moves` and dropped when the last socket leaves. An illegal stored move truncates the replay with a warning.

After an accepted move the room broadcasts, then persists `moves`, `fen`, `status`, `result` with `DbConnection::record_move` in a spawned task. `moves` is authoritative; `fen` is stored for querying. Checkmate, stalemate and insufficient material complete the game. No clocks, resign, or draw offers yet.

Single-process only. Rooms do not span multiple server instances.

## Client

`GameSocket.ts` is transport only. `GameScene` in `online` mode:

- Picks are allowed only for the seated color, while `InProgress`, and while no move is awaiting its echo.
- A local move plays on chessops, sends `move`, and animates at once. The echo with the same `uci` clears the pending flag.
- An opponent `move` goes through `playUci` and the normal `presentMove` animation.
- Any FEN mismatch, and every `error`, snaps the board to the server FEN with `replaceAllPieces` (no reverse animation).
- Incoming messages are queued behind the current tween so presentation never interleaves.
- Black's camera tweens to the black side once on the first `state`.
- The HUD shows seat, waiting, opponent disconnected, and the last rejection.
