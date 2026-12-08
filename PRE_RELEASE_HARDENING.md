# Pre-release hardening (0.9.0 preparation)

Audit scope: current baseline plus the previous twelve patches. No guide data, release version, game hooks or native GPU/compositor configuration changed.

| Area | Result / remaining validation |
| --- | --- |
| Run integrity | Distinguish manual finish from automatic T15 completion. Full-run comparisons require all strictly increasing splits for the active profile; mixed profiles excluded. Manual final segment is not a confirmed act. Manual saves include progress; restoring them drops the synthetic final split. Existing history retained. Invalid old full-run PB values are filtered; old structurally complete records have no historical proof of finish reason. |
| React | Subscribe before requesting initial IPC state, discard stale initial responses, clean up subscriptions. No independent live timer ticks on route/bonus/reminder tabs. |
| Main/log | Coalesce file reads, guard concurrent seek requests, batch metadata per read chunk; preserve all gameplay callbacks. No async rewrite of synchronous atomic config persistence. |
| GPU/CSS | Effective FX toggle is propagated to settings/companion/lightweight utility snapshots; ambient timer animation disabled on off/subtle. No measured GPU/FPS improvement. Headless Chromium timed out. |
| Lifecycle | Cancel stale transition callbacks and clean up active pointer handlers on unmount; verify repeated real window creation/closing and heap growth in Electron. |
| Races | Guard overlapping drag/resize, reject stale bounds response, ignore stale transition completion, resolve queued new-run events before profile switch. Busy guards and error states prevent duplicate local commands/false success. Cross-window transaction stress still needed. |
| Stress | 12,000 synthetic append lines, 1,092,890 bytes, all ordered, baseline 12,001 metadata updates vs patched 18. This measures callback count, not CPU time or IPC bytes. Existing large-log, rotation, restore and history tests run. |
| Security | Reviewed role/frame validation, navigation and external-link policy, context isolation, preload surface. Added invalid bonus payload and stale run ID rejection. No claim of exhaustive security assessment; packaged Electron sandbox/preload still needs runtime verification. |

## Verification

500/500 transpiled Node regression tests passed on Node 22.16, including 8 additional tests. 11 standalone project check commands passed. Actual `npm test` blocked by missing `vite/client` (TS2688). This test pass does not establish full TS type checking or real Electron behaviour. Run locally with installed dependencies:

- npm test
- npm run dist:checked
- Repeat UI_V2_FINAL_SMOKE.md in Windows with game running.
- Compare CPU/GPU/RAM at idle and in-game, FX off/subtle/normal/rich, full/compact/timer-only, companion open/closed.
- Open/close utility windows repeatedly and compare retained heap after GC; inspect IPC and event listener counts.
- Repeat profile switches, rapid resize, new character confirmation, save/reset/restore from multiple windows.
- Verify real T15 detection on release 1.0 logs when available. No invented new act data.

The pace model remains a zone-entry estimate, not exact wall-clock checkpoint telemetry; suppress estimates from saved tails at the 240-row cap because the original prefix is unknown. No forecast from unfinished runs.
