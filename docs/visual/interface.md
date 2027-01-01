# Menu and in-game bar

Implemented (Phase 5). `components/AppearanceSettings.tsx` is shared by the Settings dialog and the Pause overlay. Preferences live in `game/appearance.ts` (`getPrefs` / `setPrefs` / `subscribePrefs`, React hook `util/usePrefs.ts`). The accent is pushed into `--primary-color` / `--primary-hover`. Scene colors are in [themes.md](themes.md). Clocks are in [clocks.md](../mechanics/clocks.md).

The stored blob also carries `clock`, `customBaseSec`, `customIncSec` and `showFps`.

## Settings

The Settings dialog gains three sections. Nothing is sent to the Actix API.

1. **Scene** — `rustic-table`, `wood-hall`, `marble-court`. Each row is a name plus a small swatch of that theme's light square, dark square, and accent.
2. **Pieces** — `rustic`, `wood-staunton`, `marble-club`. Swatch is a light and dark chip in that set's materials, not a live Babylon preview in the first pass.
3. **Clock** — preset radio list plus custom base and increment in seconds. Applies to the next local game.

Choices persist in `localStorage` under `rustic-knights-appearance` as JSON: `{ "theme": "rustic-table", "pieceSet": "rustic" }`. Missing or unknown ids fall back to those defaults. Bot skill stays on Play vs Bot, not in this blob.

Apply on the next `GameView` mount, and immediately if a game is already running: theme rebuilds platform, fog, squares, labels, and trays; piece set rebuilds meshes from the current position. Pause may host the same controls so a player can switch without returning to the main menu. The main menu reads the same key for its accent.

## In-game bar

Replace the flat black strip with a row of chips on a translucent panel, the same family as the menu (`rgba(30, 30, 40, 0.9)`, 2 px accent border).

- Turn: a light chip or a dark chip, with contrasting text. Do not draw black text on the black bar for Black's turn.
- Move count stays secondary.
- Material scores stay as "White" and "Black" counts.
- One clock chip is reserved even before timed games exist. Until clocks ship it shows the current elapsed `timeElapsed`, labeled as elapsed, not as a side clock.
- FPS moves behind a debug flag (query `?fps=1` or a Settings toggle defaulting off). It is not part of the normal bar.
- Pause stays a button on the accent color.

"Bot thinking" stays visible while the worker is out.

## Accent

Each theme sets one accent used by the menu panel border, primary buttons, and the in-game chip border.

| Theme | Accent |
|-------|--------|
| `rustic-table` | `#cc5500` (current `--primary-color`) |
| `wood-hall` | one deeper amber |
| `marble-court` | stone grey with a thin warm edge |

Do not offer a free color picker. Highlight colors on the board do not follow the accent. Phase 0–4 code keeps the rust palette; this table applies only when the appearance phase is built. See the later note in [palette.md](palette.md).
