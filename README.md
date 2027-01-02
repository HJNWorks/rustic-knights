<p align="center">
  <img src="assets/banner.png" alt="Rustic Knights: a riveted rust knight on a chessboard next to the game modes hot-seat, vs Stockfish, online and desktop" width="800"/>
</p>

<div align="center">

# Rustic Knights

[![CI](https://img.shields.io/github/actions/workflow/status/HJNWorks/rustic-knights/ci.yml?branch=main&label=ci&color=cc5500)](https://github.com/HJNWorks/rustic-knights/actions/workflows/ci.yml)
[![TypeScript](https://img.shields.io/badge/typescript-5-cc5500?logo=typescript&logoColor=ffffff)](https://www.typescriptlang.org/)
[![Babylon.js](https://img.shields.io/badge/babylon.js-6-cc5500)](https://www.babylonjs.com/)
[![Rust](https://img.shields.io/badge/rust-actix-cc5500?logo=rust&logoColor=ffffff)](https://actix.rs/)
[![License](https://img.shields.io/github/license/HJNWorks/rustic-knights?color=cc5500)](LICENSE)
[![GitHub Stars](https://img.shields.io/github/stars/HJNWorks/rustic-knights?color=cc5500)](https://github.com/HJNWorks/rustic-knights/stargazers)

**3D chess in the browser. Play a friend on one screen, Stockfish, or someone online.**

A Babylon.js board with FIDE-legal rules (chessops), Stockfish compiled to WebAssembly for the bot, and a Rust (Actix) server that checks every online move.

</div>

## Screenshots

<table>
  <tr>
    <td><img src="assets/screenshots/rustic-table.png" alt="Rustic table theme with the rustic piece set, mid-game, elapsed-time HUD"/></td>
    <td><img src="assets/screenshots/wood-hall.png" alt="Wood hall theme with the wood Staunton set and a 3+2 clock running"/></td>
  </tr>
  <tr>
    <td align="center"><sub>Rustic table · rustic pieces · hot-seat</sub></td>
    <td align="center"><sub>Wood hall · wood Staunton · 3+2 clock</sub></td>
  </tr>
  <tr>
    <td><img src="assets/screenshots/marble-court.png" alt="Marble court theme with the marble club set against the Stockfish bot"/></td>
    <td><img src="assets/screenshots/menu.png" alt="Main menu with Play vs Self, Play vs Bot, Play Online, Settings and How to Play"/></td>
  </tr>
  <tr>
    <td align="center"><sub>Marble court · marble club · vs Stockfish</sub></td>
    <td align="center"><sub>Main menu</sub></td>
  </tr>
</table>

## Game modes

| Mode | What it is | Needs the server |
| --- | --- | --- |
| **Play vs Self** | Hot-seat on one screen. The camera swings to the side to move after every move. | no |
| **Play vs Bot** | You play White against Stockfish 19 (lite, single-threaded WebAssembly) on Easy, Normal, Hard or Strong. Runs offline. | no |
| **Play Online** | Create a game and send the invite link, or join by game id. The server validates every move; extra visitors watch. | yes |
| **Timed games** | Local games can use a clock: untimed, 1+0 bullet, 3+2 blitz, 10+0 rapid, or custom. Online games are untimed for now. | no |

Also in the game:

- **Three scene themes**: rustic table, wood hall, marble court. **Three piece sets**: rustic, wood Staunton, marble club. Switch them live from Settings or Pause.
- Captured pieces are set down on the capturer's tray beside the board.
- Legal-move, check and last-move highlights. Promotion picker, game-over screen, pause.
- Guest, login and register accounts for online play. Local modes work without an account.

## Requirements

- Node.js 24 (pinned in `.node-version`), with npm
- For online play: Rust (stable) to run the server in `backend/`. MongoDB is optional; without `MONGODB_URI` the server keeps everything in memory.

## Setup

```bash
git clone https://github.com/HJNWorks/rustic-knights.git
cd rustic-knights
npm install
```

`npm install` also copies the Stockfish WebAssembly files into `frontend/public/stockfish/` and installs the husky git hooks.

For online play, copy `backend/.env.example` to `backend/.env` and set `JWT_SECRET`.

## Usage

**Development server**

```bash
npm run dev
```

Open http://localhost:5173/games/rustic-knights/

**Built game** (no Vite dev server, reachable from other devices on your network)

```bash
./play --build
```

Open http://localhost:4173/games/rustic-knights/ . Later runs can omit `--build` until the client changes.

**Windows app**

```bash
npm run desktop:win
```

This writes `desktop-dist/win-unpacked/RusticKnights.exe`. The exe serves the built game on `127.0.0.1` and opens its own window. Stockfish is bundled, so the bot works without a network connection.

**Online play**

```bash
cd backend
cargo run
```

Run it from `backend/` so it picks up `backend/.env`. The server listens on http://localhost:8080 (`GET /health`). Start the client, choose **Play Online**, then create a game or paste an invite link. The message format is in [docs/architecture/protocol.md](docs/architecture/protocol.md).

**Start from a position**: add `?fen=<FEN>` to the URL to start the next local game from that position.

## Tests

```bash
npm run lint
npm run typecheck
npm run build
cargo check --manifest-path backend/Cargo.toml
```

CI runs the same commands on every pull request and on pushes to `main` and `develop`.

## Layout

```text
frontend/   React + Babylon.js client (src/game: scene, rules, meshes, engine)
backend/    Actix server: auth, game rooms, websocket protocol
electron/   Windows desktop shell
scripts/    ./play server, banner and screenshot generators
docs/       design notes: architecture, rendering, visuals, mechanics, git workflow
```

Start with [docs/README.md](docs/README.md) and the [roadmap](docs/ROADMAP.md). Contributing: [CONTRIBUTING.md](CONTRIBUTING.md).

The banner is drawn by `python scripts/make_banner.py` (Pillow and DejaVu, no downloaded images). The screenshots come from `node scripts/take-screenshots.mjs`.

## License

MIT, see [LICENSE](LICENSE).
