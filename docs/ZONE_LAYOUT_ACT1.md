# CG-L04 — Act 1 zone layout coverage

Apply **after CG-04, CG-L03 and CG-L02**, in that order. Target research version: 0.5.5; no game verification or 1.0 compatibility claim. All 16 Act 1 guide IDs now have a matching record; 15 gameplay cards and one town reminder (manual preview only, by design). Other acts return the existing no-data state. Existing pilot IDs and variant IDs remain unchanged.

## Content and source decisions

Primary reference: CG-L01 Act 1 Layout Research (27.11.2026). Reopened [Cyclon's Clearfell](https://www.definitivguide.com/docs/PoE2/Act%201/Clearfell), [Mud Burrow](https://www.definitivguide.com/docs/PoE2/Act%201/Mud%20Burrow), [Grim Tangle](https://www.definitivguide.com/docs/PoE2/Act%201/Grim%20Tangle), [Ogham Village](https://www.definitivguide.com/docs/PoE2/Act%201/Ogham%20Village), [Ogham Manor](https://www.definitivguide.com/docs/PoE2/Act%201/Ogham%20Manor), [Campaign Codex](https://mobalytics.gg/poe-2/guides/campaign-layout-act-1) and [Domistae 0.5.5](https://domistae.github.io/poe2-leveling/poe2_act1_guide.html). Cyclon's observation version is not established; Campaign Codex predates the 0.5 launch. The target version is not a verified version for all geometry. Sources for each record are also included in its data. No source map images or other assets are copied.

| Zone ID | Mode | Schematic variants / scope |
|---|---|---|
| a0_riverbank_miller | sequence | Starter items, Miller, camp; no spatial assumptions |
| a1_clearfell_encampment | hub | Manual preview reminder, no geometry |
| a1_clearfell | pattern | Camp / Burrow opposite edges, 2 alternatives; no Beira or Grelwood coordinates |
| a1_mud_burrow | pattern | Vertical / horizontal long shape, 2 alternatives; no exact turns |
| a1_grelwood | landmarks | Existing river, roots, mushrooms cues, unchanged |
| a1_red_vale | landmarks + sequence | Three obelisks, final activation triggers boss; no fixed locations or invented eight-family maps |
| a1_grim_tangle | pattern + landmarks | Long wall and V/U bend, 2 partial hypotheses; spiral/hook deferred |
| a1_cemetery | landmarks + sequence | Two tombs in either order, return to gate; positions unknown |
| a1_tomb_of_the_consort | landmarks + sequence | Asinia, key, optional treasure, cemetery return |
| a1_mausoleum | pattern | Existing 2 search alternatives unchanged |
| a1_hunting_grounds | landmarks | Existing blood trails, signpost, ritual swarm cues unchanged |
| a1_freythorn | landmarks + sequence | Three rituals, final altar, permanent Spirit; no positions assumed |
| a1_ogham_farmlands | pattern | Existing 2 alternatives unchanged |
| a1_ogham_village | pattern + landmarks | 2 mirrored search directions, smithy may be on either edge |
| a1_manor_ramparts | pattern | Existing 2 mirrored search alternatives unchanged |
| a1_ogham_manor | pattern / pages | Floor 1: 2 search directions; floor 2: 2 directions; floor 3: 1 arena search. Candlemass is a clue, not a fixed POI. |

Totals: 8 pattern records, 6 landmark records, one sequence, one hub; 19 selectable schematic alternatives including the five floor-specific alternatives (13 new, 6 retained). These are illustrative search hypotheses, not a claim of 19 distinct real map seeds or exhaustive coverage. Each alternative requires explicit selection; unknown floor and unknown generation remain the default.

Direct zone connections are kept separately from the recommended next guide goal. They are not a guarantee of traversability in every quest state. Town portals, waypoint travel and cross-act transitions are excluded. The UI displays source URLs and fallback navigation in both languages. All existing application data, timers, IPC, window geometry, hotkeys, themes and priorities are unchanged. The only window UI adjustment is to show non-redundant general hints alongside new pattern/sequence records and to explain direct connections.

## Validation and manual acceptance

Six new regression tests cover coverage and titles against guide.json, physical links, uncertain modes, Clearfell/Mud Burrow, the three floors and Grim Tangle/Village. Two existing pilot-count tests were extended to cover all records and page variants. Pure model/data TypeScript strict check passed; full renderer typecheck requires installed npm dependencies (`vite/client` missing in the review environment).

Windows acceptance: open Ctrl+Shift+F10, cycle all 16 preview entries in RU and EN, select/clear each of the 19 schemes, change floors and ensure the variant resets; test both themes, min window width, manual/auto switch and unsupported later zones. Town remains manual preview only. Before calling a pattern game-verified, record actual instances and compare clues/paths per CG-L01; mismatches must fall back to hints. Revalidate after 1.0. No live gameplay checks or native Electron smoke were performed in this change.
