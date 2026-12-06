# Update & Migration Audit

Scope: application source at version 0.6.1 after Log Parser Fuzz & Stress Testing. Target release 0.9.0 has not been published or installed by this audit. Package version, app ID, product name, GitHub repository, NSIS options and visual effects are unchanged.

## Changes

- Single-flight native update checks (startup and manual), serialized against downloads. Keep a downloaded installer available until installation or error. Native download requires a successful availability check; a failed download must be checked again. Ignore progress outside an active download. Missing download completion event produces an error rather than an indefinite busy state.
- Installation is accepted only after download, once per attempt. Pause and persist the active run and bounds before asking the updater to install. Do not tear down background services before the updater has actually requested application quit. Handle synchronous installation exceptions and native error events; clear renderer busy state on error. An active run remains paused on an installation failure, allowing the user to resume it.
- GitHub Releases fallback has a 15-second fetch abort signal; absence of installer assets on the same or an older version is not an available-update error. The native electron-updater network timeouts are unchanged.
- Configuration schema 4 marks the new persistence contract (unbounded run history, archived progress and per-campaign records). When migrating an older configuration, retain exact original bytes in `config.json.pre-migration-<sha256>.json` before replacing the primary. This copy is separate from the rotating `.bak`; an archive error prevents overwriting original data on this or subsequent saves until retry succeeds. No automatic deletion. This is local recovery, not a disk-failure backup or supported downgrade. Older binaries may not recognize the newer schema and may overwrite or truncate it; do not open a newer profile with an older binary. Do not restore an old backup over later progress without first copying the current data directory.
- Explicit `npm run release:install` checks release files with the existing size/SHA-512 gate, then launches the exact package-version Windows installer directly (no shell). CI and `dist:checked` still only build and verify. CI rejects a release tag that differs from `package.json` before dependency installation.

## Automated validation

Use `npm test` and `npm run dist:checked` on the actual Windows development machine. `tests/update-migration-audit.test.ts` includes mocked native updater transitions, a synthetic schema-3 profile, archive rotation and write-failure recovery, release tag checks and a mocked launcher. The Linux audit uses separate TS transpilation because project dependencies (including vite/client) are absent. It does not execute a real NSIS installer or native electron-updater against GitHub.

## Mandatory Windows acceptance before publishing

Use a disposable Windows VM or test account, not the only copy of your real campaign progress. Back up the userData folder before each destructive test. Preserve the actual installed 0.6.1 and its data until comparisons are complete.

1. Install public 0.6.1, change RU/EN, theme, FX, overlay scale/opacity, all window modes/bounds, shortcuts, log path and setup wizard. Create a paused run, campaign progress, saved runs and any valid records. Save the config directory and record expected values.
2. Install a locally built newer version (0.9.0 once ready) over 0.6.1. Verify identity/install location, shortcuts, preferences, legacy campaign routing, timer and history. Verify original migration file and matching SHA-256; change settings twice and re-open to verify it survives rotation.
3. Exercise native update with a controlled test feed or test release, not a published production tag: duplicate checks from windows, offline check, missing latest.yml, interrupted download, retry, corrupted installer/checksum, successful download and install, installer refusal/cancellation. Verify running timer is paused before installer starts and the app remains usable on a reported failure. Test Windows file sharing/permission errors.
4. Test a clean offline install, launch from Git Bash and PowerShell with `npm run release:install`, reinstall of the same version, and all supported DPI/monitor scenarios. Inspect latest.yml, exe, blockmap and signature. Do not treat synthetic fixtures as a real upgrade result.

Known limits: no real Windows installer run, no actual 0.6.1 -> 0.9.0 upgrade, no code-signing/SmartScreen verification, no test of actual native updater cancellation or a hanging native check. A native install that fails silently without an error event remains outside the tested contract. Schema-3 test fixture is synthetic, not copied from a public installation.
