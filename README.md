# Rustic-Knights

<div align="center">
  <img src="assets/board_picture_0.1.0.png" alt="Rustic Knights Logo" width="700"/>
  <h1></h1>
  <p></p>
</div>

Development server:

```bash
npm install
npm run dev
```

Open http://localhost:5173/games/rustic-knights/

Built game (no Vite dev server):

```bash
./play --build
```

Open http://localhost:4173/games/rustic-knights/ . Later runs can omit `--build` until the client changes.

Windows app:

```bash
npm run desktop:win
```

This writes `desktop-dist/win-unpacked/RusticKnights.exe`. The exe serves the built game on `127.0.0.1` and opens its own window. Stockfish is the local lite-single WebAssembly already in the build, so play vs bot does not need a network connection.
