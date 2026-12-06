# Renderer CSS modules

`src/renderer/styles.css` is the only stylesheet entry imported by the app.

The app uses the numbered CSS partials in this folder as the single source of truth:

1. `01-overlay-core.css` — base overlay, shared HUD, timer-only early rules.
2. `02-settings-shell.css` — settings and app shell layout.
3. `03-route-reminders-bonuses.css` — route density, reminders dashboard, bonus tabs.
4. `04-overlay-data-timer-base.css` — zone bonus cards, league rewards, timer-only base.
5. `05-overlay-layout-modes.css` — companion header, adaptive overlay, compact and timer-only modes.
6. `06-report-community-support.css` — report window and companion community/support tabs.
7. `07-ui-polish-settings-support.css` — late UI polish, companion actions, settings/support overrides.
8. `08-route-density.css` — final route overlap and density fixes.
9. `09-overlay-chrome-controls.css` — overlay chrome, controls, icons, header pass.
10. `10-typography-refresh.css` — typography refresh and text weight tuning.
11. `11-overlay-header-actions.css` — header layout, close UX, intent hover/focus colors, compact header fixes.
12. `12-localization-toggle.css` — very narrow overlay and RU/EN language toggle.
13. `13-guide-update-highlights.css` and later numbered partials — focused late-stage overlay/companion polish. Keep new overrides at the end of the numbered chain.
14. `36-companion-cohesion.css` — final companion panel pass that aligns tab surfaces, current states and theme-specific accents.
15. `37-icon-system.css` — shared vector icon sizing, alignment, state motion and theme-aware accents.
16. `38-close-confirm-polish.css` — unclipped fixed-window layout for the running-timer close confirmation.
17. `39-overlay-mode-stability.css` — compositor-stable overlay mode swaps without root-surface animation.

Keep imports in `src/renderer/styles.css` in numeric order unless you intentionally change cascade priority.

Do not add parallel folder copies like `styles/base/*`, `styles/overlay/*`, `styles/pages/*`, `styles/polish/*` or `styles/settings/*`.
Those used to exist as duplicate sources and made it too easy to edit a CSS file that the app never imported.

40. `40-overlay-structure.css` — test pass for overlay structure refinement and select chevron alignment.
41. `41-typography-readability.css` — reversible readability experiment: Segoe UI Variable body copy on Windows, Geist headings, size and weight polish for RU/EN.
42. `42-overlay-guidance-groups.css` — reversible reading order and grouped secondary tips in the full overlay; preserves RU/EN and core gameplay list.
43. `43-settings-sidebar.css` — reversible settings navigation sidebar, scrollable content and responsive compact layout.
44. `44-companion-sidebar.css` — reversible companion navigation sidebar; all seven tabs remain available in RU/EN, with compact horizontal navigation in narrow windows.
45. `45-overlay-narrow-localization.css` — reversible narrow-overlay wrapping/layout for RU/EN and all four overlay modes.

46. `46-overlay-narrow-header-toolbar.css` — reversible fix for narrow full overlay headers so the quick-action toolbar stays beside the zone title when width still allows it, with stacked fallback only at smaller widths.

47. `47-pace-layout-recap.css` — ghost pace, layout editor and run recap visual support.
48. `48-settings-overlay-live-preview.css` — actual overlay renderer preview embedded in settings with RU/EN, width and density controls.
49. `49-overlay-preview-width-border.css` — live width preset feedback and restored masked edge orbit without animating the Electron shell.
50. `50-act-route-atlas.css` — responsive Act 1 route map with fixed marker anchors, route states, bonus badges and the details panel.

51. `51-interlude-atlas.css` — three-branch Interlude parchment selector, miniature bonus markers, finale, and responsive per-chapter maps.
52. `52-overlay-visual-polish.css` — overlay-only hierarchy, contextual icons, timer typography and campaign act accents.
53. `53-companion-now-polish.css` — current run hub hierarchy, route segments, XP and shared event feedback.
54. `54-companion-route-list-polish.css` — route list and atlas polish.
55. `55-companion-bonuses-polish.css` — full-width bonus tracker, filters and reward states.
56. `56-companion-reminders-polish.css` — progression roadmap, flask metrics, vendor milestones and power spike timeline.
57. `57-companion-timer-polish.css` - companion timer.
58. `58-companion-act-times-polish.css` - campaign split comparison and separate T15 segment.
59. `59-companion-results-polish.css` - responsive run recap and history.
60. `60-settings-visual-polish.css` - scoped settings dashboard, profile cards and controls.
