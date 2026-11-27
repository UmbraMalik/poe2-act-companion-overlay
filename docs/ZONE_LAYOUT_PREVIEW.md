# CG-L03 — Zone Layout preview

Base: POE2ACTdd11222-source.zip + CG-04 Act 1 Diamond. CG-L02 was not present in the base; this patch adds the minimum schematic renderer and pilot data needed for the new window, not a completed layout engine or verified geometry database.

- Open/close: Ctrl+Shift+F10 (registered after existing shortcuts; if unavailable, use the tray or Companion → More → Zone Layout). Native resizable window, always on top, independent opacity (45–100%), position/size and opacity saved at close in `zone-layout-window.json` under Electron userData. It is not reopened automatically on startup.
- Automatic mode uses the recognized gameplay zone already tracked by the app. No player position, no map capture, no inference of the current generation, no game-memory access. Manual preview is explicitly marked and works without entering a pilot zone.
- Five pilot zones from CG-L01: Grelwood, Hunting Grounds (landmarks), Ogham Farmlands, Manor Ramparts, Mausoleum of the Praetor (two selectable search hypotheses each). Default is landmarks/unknown. Positions, lengths and angles are schematic. Research target 0.5.5; not validated in game or for 1.0. No changes to campaign guide, progress, timer, RealTime or existing window layout.
- Minimal event snapshot is sent only to the visible layout window, deduplicated; no polling or visual timer ticks. The new renderer cannot call privileged IPC handlers; only its specific snapshot/opacity handlers are allowed. It uses the existing secure window preferences and build CSP.

## Windows smoke test (not performed in the development sandbox)

1. Run npm test and npm run dist:checked; verify zone-layout.html exists in dist.
2. Open by tray, Companion menu and shortcut; check duplicate shortcut fallback, close/reopen, native resizing and move; test both themes and languages.
3. Use manual preview with no game running. Select each hypothesis, switch preview and return to Auto. Verify the default is unknown and unsupported zones show a neutral state.
4. Enter and leave supported zones, a town, an unsupported zone; verify automatic changes and no stale layout. The current layout variant is not inferred automatically. Check same-zone new instances manually.
5. Change opacity, move to another monitor, close/reopen and restart; check restoration and recovery after a disconnected monitor. Verify game focus on opening, game FPS, timer and checklist state, and fullscreen compatibility. No guarantee of display over exclusive fullscreen.
6. Compare actual in-game instances and record the results for CG-L04 before promoting a hypothesis to verified guidance.
