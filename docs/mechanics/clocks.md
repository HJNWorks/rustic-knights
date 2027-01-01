# Restricted-time games

Implemented (Phase 5) for local hot-seat and versus bot. Logic: `frontend/src/game/rules/ChessClock.ts` (pure, injectable time source). `GameScene` reads the preset when the game starts, ticks every 100 ms into `GameState.clock`, charges a ply when it is committed (before the animation), and blocks a flagged side from committing. Untimed games keep the elapsed chip.

Timed play adds pressure for fast turns. It does not change chessops rules except for the result when a flag falls.

## Presets

Chosen before the game starts, from the Clock section of Settings once that section is enabled. Untimed remains the default and matches today's elapsed counter.

| Id | Base | Increment | Usual name |
|----|------|-----------|------------|
| `untimed` | none | none | Current behavior |
| `1+0` | 60 s per side | 0 | Bullet |
| `3+2` | 180 s per side | 2 s | Blitz |
| `10+0` | 600 s per side | 0 | Rapid |
| `custom` | player base, seconds | player increment, seconds | — |

Base and increment are per side, starting equal. Custom values are stored in the same `localStorage` appearance blob only as a preference for the next start. They are not saved on `GameSession`.

## Running clocks

Each side has its own remaining time in milliseconds. Only the side to move counts down. After a legal ply commits, that side receives the Fischer increment (add the increment, including on a ply that started at 0 if the flag has not yet fallen).

The active chip shows `m:ss`, or `ss.d` under 20 seconds so the last moments are readable. Under 10 seconds the active chip pulses. There is no sound in the first clock pass.

Pause (`App` screen `paused`) freezes both clocks. The bot thinking interval still counts on the bot's clock: the human is not charged for engine time, and the bot is. Hot-seat charges the side that has the move.

Versus bot: the human is White and has a clock; the bot has a matching clock. The camera still does not flip.

## Flag

When the side to move reaches 0 before a legal ply is committed, that side loses. Result `0-1` if White flagged, `1-0` if Black flagged.

Exception: if the opponent has insufficient material to checkmate (king alone, or king and one minor piece against a lone king — the same cases chessops would treat as a draw if the game ended that way), the result is a draw instead of a loss.

A flag does not depend on check. Checkmate and stalemate still take priority if they are already the position result before the clock hits 0.

The game-over overlay gains a short reason ("White flagged") beside the result string.

## Where it lives

- State on the client next to `GameState`, not in Babylon meshes: `whiteMs`, `blackMs`, `incrementMs`.
- The render loop or a short interval updates the active clock. Do not reuse the 1-second `timeElapsed` interval for rated precision; a 100 ms tick is enough for the tenths display.
- Phase 4 multiplayer: the server is the clock authority later. This note is local hot-seat and versus bot only. The shared schema now exists ([protocol](../architecture/protocol.md)); clock fields would extend `state` and `move`.
