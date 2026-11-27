# Zone Layout — image gallery (Act 1)

Base: CG-04 Diamond Act 1, after the rollback of the previous layout engine. This patch does not change guide.json, translations of guide content, timer, rewards, or progress.

Open via Ctrl+Shift+F10, tray, or Companion → More → Zone Layout. The separate resizable always-on-top window remembers position, size and opacity. Automatic mode follows the recognized gameplay zone. Manual preview works without the game when Settings → Developer → Show diagnostics panel is enabled; open the gear menu in the map window to select a zone. Disabling diagnostics immediately returns to automatic mode. The frameless compact window defaults to 360 × 460; previously saved large bounds are reduced once, then intentional resizing is preserved. Use previous/next to browse images and +/- to zoom; click the zoom percentage to fit. No textual guide or synthetic map is rendered. Unsupported zones show an empty state.

## Image source

Images are upstream Act-Decoder examples, requested on demand from Lailloken/Exile-UI (not bundled). The 109 file names across 14 Act 1 zones are from https://raw.githubusercontent.com/Lailloken/Exile-UI/main/img/GUI/act-decoder/file-list%202.json as accessed on 2026-11-28. Path verified against upstream module `modules/act-decoder.ahk` and sample images. Hierarchical leaf images are shown first; other images can include partial maps and selection clues. The gallery index counts images, not distinct seeds. No claim of exhaustiveness, exact geometry, or compatibility with 0.5.5/1.0. Images preserve upstream marks; no inferred route arrows. Riverbank and the camp have no matching image in this manifest. Source images are not translated or modified.

Upstream repository: https://github.com/Lailloken/Exile-UI
Upstream license: https://github.com/Lailloken/Exile-UI/blob/main/LICENSE.md (MIT; see EXILE_UI_LICENSE.md). This notice covers the upstream project license; third-party game artwork remains subject to its owners' rights.

Network: only the current selected image is requested from a fixed allowlisted raw GitHub path, no referrer, no log or character data sent in the URL. Other windows' CSP remains unchanged. An image load failure offers retry. Network access to GitHub raw is required; no guarantee of offline availability. Upstream main can change or remove files. No runtime fetch of arbitrary manifests or remote scripts.

## Smoke checks on Windows

- Run npm test / npm run dist:checked, open via each entry point and verify packaging.
- Preview Freythorn (2 images), Manor Ramparts, Clearfell; compare actual image to game, switch images and zoom; shrink and move window.
- Check connection error, retry, unsupported zone, manual preview, and auto zone transitions. Check RU/EN and themes. Existing source image annotations are unchanged.
- Check opacity in settings, close/reopen, and hotkey conflicts. Check overlay, timer and progress remain independent.

Local sandbox could not download raw GitHub files or install project npm dependencies. Sample images were opened via web, not via Electron; full Windows smoke testing remains required.
