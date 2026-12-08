# Run State Machine Audit (0.9.0 preparation)

## Transition policy

- `not_started` / `armed` -> `running`: manual or eligible scheduled start.
- `running` -> `paused` -> `running`: accumulated elapsed time retained; repeated Start/Arm commands cannot replace the run.
- `running` / `paused` -> `finished`: existing manual/T15 rules retained. Further zone transitions do not mutate the finished timer or its zone-time history.
- Reset: explicit timer reset retains its existing semantics (optional save in companion); local-progress reset still archives using the preceding Data Integrity patch.
- Restore: archive the outgoing checkpoint if it has data and is not already archived; apply the selected save and its campaign profile in the same durable update. Restored timer is paused. A legacy archive without progress restores timing only, not the outgoing character's level, bonuses, route or reminders.
- Profile switch: mixed-run marker and profile are saved together.
- New-character confirmation: accept only if the timer state/profile still match the request. Include progress edits made while the dialog is open; replay queued log events on cancellation. No automatic reset.
- Exit: failure to save a running timer must keep the app open.

## Regression coverage

`tests/run-state-machine.test.ts` and the additional cases in `tests/new-run-detection.test.ts` exercise duplicate commands, invalid start anchors, frozen finished timings, pause/resume zone timestamps, restored finished timing, profile persistence, archiving outgoing progress, legacy restoration, failed quit persistence and stale confirmation.

No visual, FX, timer heartbeat or game-data changes. The companion restore confirmation is updated in RU/EN to explain the new preservation policy.

## Boundaries / runtime verification

- Log-based new-character detection remains a heuristic, not character identity. Returning to Riverbank may legitimately prompt; confirmation is required.
- Real 1.0 act 5/6 and T15 events have not been supplied. Keep existing completion and pause policy. The wall-clock timer intentionally retains its existing behavior on sleep/clock adjustment; this audit does not define a new timekeeping policy.
- `Reset without saving` remains an intentional destructive timer operation. The save-and-reset UI still makes two IPC requests; test concurrent actions from multiple windows before release.
- Timer/zone totals are persisted using the existing synchronous ConfigStore. Full transactional processing of every log event, process termination during each write, multi-hour Windows/Electron runs and actual GPU/CPU performance are outside these automated tests.
