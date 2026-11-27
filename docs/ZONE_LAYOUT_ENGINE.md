# CG-L02 — Zone Layout Engine

Apply after CG-04 and CG-L03, not before CG-L03. No changes to guide.json, campaign rewards, snapshots, native window, IPC, timers, progress, or shortcuts. Existing five zone IDs and six variant IDs retained.

## Data contract

`src/renderer/zone-layout-engine.ts` defines the schema and pure geometry. `zone-layout-data.ts` is the research-backed pilot registry; `pages/ZoneLayoutDiagram.tsx` renders schematic graphs and non-spatial clue-to-target cards. `ZoneLayoutPage` owns the manual selection state.

- `gameVersion`, `mode`, `verification`, `sources`, `fallback`, bilingual labels and hints are mandatory. `source-supported` means documented in research, not game-tested; `hypothesis` is an unverified search pattern; `game-verified` is reserved for future in-game observations. All current variants remain hypotheses for the 0.5.5 research target, not verified in 1.0.
- Modes: pattern, landmarks, sequence, hub. Sequence can supply `steps`; landmarks can supply `landmarks` (clue, target, hint, type). Optional `physicalExits` must be separately sourced; never derive them from guide's next recommended goal. No new physical exits or floor geometry are asserted by this patch.
- A layout contains root variants or named pages (e.g. floors), never both. Every page has its own hints and variants. Page and variant selection default to unknown; changing page resets variant. Changing zone/profile or auto/manual mode remounts the content. No automatic generation/floor detection.
- Node types: start, landmark, boss, exit, optional, reward, waypoint, transition. Coordinates use a fixed 320 × 250 logical SVG canvas, not game coordinates. Edges `[from,to,kind?]` reference local node indices: `search` (default) is a suggested search direction; `optional` is a directional optional branch; `connection` is an undirected possible connection. None imply exact geometry. Render arrows away from markers, wrap and clamp labels in both languages.
- `mirrorVariant` is an explicit authoring helper (horizontal reflection); it does not infer a real layout or manufacture evidence. Only existing ramparts left/right hypotheses use it. No arbitrary rotations are offered to users.
- Validation rejects missing sources/metadata, invalid labels, missing entry, bad coordinates, dangling/self/duplicate/too-short edges, disconnected graphs, duplicate page/variant IDs, invalid exits. Invalid typed authored layouts are omitted from the registry and invalid selected variants resolve to the landmark fallback. This is not a general untrusted JSON parser.

## CG-L04 usage

Add verified zone records against existing guide IDs. For Ogham Manor use pages only when floor-specific evidence is recorded. For Riverbank use sequence, not a fabricated spatial map. For hubs use a neutral reminder. For variable/unverified maps retain the landmark fallback; do not convert the eight Red Vale family names into geometry without observations. Use CG-L01 verification protocol and recheck against 1.0.

## Checks

Eight new tests in `tests/zone-layout-engine.test.ts`: pilot registry, malformed typed graph data, evidence/metadata, edge arrows, mirror immutability, bilingual label bounds, manual page/variant selection, non-spatial fallback. The legacy IPC and window tests remain unchanged. Native Electron visual smoke and game validation are still required.
