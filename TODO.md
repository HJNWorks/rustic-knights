- Docstring generation

- Mobile view

- play modi
    - play vs self (camera flips)
    - play vs bot (Stockfish lite-single, Phase 2 done)
    - play vs other user (Phase 4 done: create/join, invite link)

- Backend
    - Actix 8080, health, JWT on `/game/*`, bcrypt both backends (Phase 3 done)
    - WebSocket rooms + shakmaty (Phase 4 done)

- Presentation leftovers
    - menu background: CSS rust gradient (Phase 2)
    - explicit camera.fov 0.8 (Phase 2)

- Appearance and clocks (designed, not started; see `docs/`)
    - scene themes, enclosure, graveyard: `docs/visual/themes.md`
    - three piece silhouettes: `docs/rendering/piece-sets.md`
    - settings and HUD: `docs/visual/interface.md`
    - restricted-time games: `docs/mechanics/clocks.md`
