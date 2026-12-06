# UI-V2 final smoke checklist

Run on Windows with the actual Electron windows, both themes and RU/EN.
Use a separate test run/log rather than a real league-start save. Keep a backup of local progress.

- [ ] `npm test`, `npm run dist:checked`; inspect installer and startup.
- [ ] Full, compact, collapsed, timer-only overlay: minimum and maximum width, each scale, long countdown and 100+ hour timer. No timer/button overlap or XP clipping.
- [ ] Companion: every tab in both profiles, narrow/wide window, collapsed sidebar; long labels; keyboard focus, scroll, middle mouse cancel.
- [ ] Sidebar uses active-profile bonus/act counts and actual visited-route progress; reminder count is current level through +2, not an unread counter.
- [ ] Bonus marks, XP penalty transition, level milestone, recorded act split: one notice per transition. Open/reopen, restore, profile switch and reset do not replay old notices. Turn notices off/on; save confirmations remain visible. FX off/reduced motion disable new animations.
- [ ] Legacy campaign: 4 acts + Interludes, T15 separate. Release profile: 6 acts, T15 separate. No fabricated Act 5–6 data. Final act manual finish must not show a campaign-clear card.
- [ ] Confirm a final act → endgame transition with real log evidence once data is available. Verify time is the final cumulative campaign split, not the T15/total time; no false record for mixed runs or different profiles. Result button only navigates; timer continues.
- [ ] Save, reset, resume, remove history (confirm/cancel); no history changes from new display components.
- [ ] Settings, first-run wizard, updates, close confirmation, info, community, support and report: keyboard navigation, long labels, correct actions, no clipping.
- [ ] Profile 1.0 actual log mappings, endgame condition and rewards still require verification after release.
- [ ] Profile performance with DevTools while timer running; check actual repaint and CPU/GPU. No new polling in final feedback. Do not infer Electron performance from isolated HTML fixtures.
