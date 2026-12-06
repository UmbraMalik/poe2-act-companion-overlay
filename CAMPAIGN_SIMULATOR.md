# Campaign Simulator

Development-only replay tool. No changes to production Main/Renderer, dependencies, updater, FX or timer implementation. Zone names and area IDs come from `src/data/guide.json`; levels and route order are synthetic test inputs, not authoritative game levels or a speedrun route.

## Automated integration checks (safe for normal user data)

Run `npm test`. The seven cases in `tests/campaign-simulator.test.ts` are included automatically. For a focused run:

```sh
npx tsc -p tsconfig.test.json && node --test .tmp-tests/tests/campaign-simulator.test.js
```

Tests use the real LogWatcher, zone extractor, Main Process class, timer, reward matching and ConfigStore. Electron windows and APIs are mocked; each test uses isolated mock userData under `.tmp-tests` and a fresh temporary log. Four full replays assert mapped guide IDs, level, selected permanent bonuses (including repeated reward lines), unknown-area recovery, timer and persisted state. They exercise death/re-entry and login/reconnect input, pause/resume, completion and restoring history. Two further cases replay a second-character login and verify archive/reset versus keeping the current run. The clock advances in synthetic one-second increments and excludes a five-second pause; it is not a real-time performance measurement.

Current dataset: legacy route covers 92 concrete guide entries and the endgame/T15 entry (6 timing splits). The release profile covers 70 entries in Acts 1–4 only (3 completed act splits). The contextual `post_interludes_kingsmarch` guide has no independent area ID and is not simulated here; its branch-completion/manual checklist scenarios remain covered by existing regression tests. Entering a zone does not complete its quests; entering T15 exercises the app's existing To T15 finish condition, not actual map completion. Update release-profile expectations when real Acts 5 and 6 data is added.

## Live replay for manual UI/performance tests

**Use a disposable app profile (e.g. a separate Windows user or Windows Sandbox).** Do not point your normal app profile at a synthetic log: the application will process synthetic events as real input, potentially changing your actual saved progress/history. The script itself never changes app settings or app data.

From the source checkout:

```sh
npm run simulate:campaign -- --profile=legacy-0.5 --lang=ru --chaos --interval-ms=1000 --wait-ms=60000
```

1. The command prints a newly created temporary `Client.txt` path and waits (60 seconds in the example).
2. In the **disposable** app instance select that log file manually and select the matching campaign profile. Start the timer at Riverbank manually (or configure an existing supported auto-start option). Do not point a live game at the file.
3. Observe the overlay, companion, settings and Performance Monitor as the tool appends events. Use Ctrl+C to stop. The synthetic log remains in the printed directory for inspection; remove that directory when finished.

Options: `--lang=ru|en`, `--profile=legacy-0.5|release-1.0`, `--chaos` for death/re-entry, reconnect and unknown-area recovery, `--interval-ms=0..60000` per step, `--wait-ms=0..600000` before starting. Defaults: legacy/RU, no chaos, 1000 ms per step, 30000 ms initial wait. Use `--help` for syntax. Interval zero is a burst-style replay, not normal gameplay cadence. The initial wait must be long enough to bind the watcher; historical bootstrap intentionally differs from live processing.

The writer never accepts an output path, discovers game logs, touches the real Client.txt or invokes Electron/IPC. Each invocation creates a new OS temporary directory. No simulator code is imported into the app or listed in the release package build files. Only the npm script entry appears in package metadata.

## Limitations

File-to-main integration harness, not an actual game or full GUI E2E test. It does not drive combat, manually completed checklist tasks, every bonus, actual network disconnects, GPU rendering, Windows focus or NSIS builds. Synthetic events and pacing are not evidence of the game's exact new log formats. Use real logs after launch to extend fixtures.
