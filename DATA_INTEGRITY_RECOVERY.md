# Data Integrity & Recovery

## File protocol

The storage remains `app.getPath('userData')/config.json`. The schema version is unchanged. A successful write uses a flushed temporary file and an atomic rename; `config.json.bak` contains the previous successful commit (on initial setup it is seeded from the first valid commit). The backup is replaced atomically before replacing the primary. An unchanged update does not rotate the backup. On POSIX the parent directory is also flushed where supported. Windows file flushes are performed, but durability across an actual power loss is not guaranteed.

Startup rules:

- A valid primary always wins, even when an interrupted `.tmp` file exists.
- A missing or malformed primary is restored from a valid `.bak`, including history and settings. Recovery can roll back one successful write.
- Damaged files are preserved byte-for-byte in uniquely named `*.corrupt-*.json` files before replacement. If neither committed copy is valid, defaults are initialized only after preservation, with a startup warning.
- Unreadable files, access/sharing errors and a newer schema are not treated as an empty profile. Startup fails without replacing the files. If recovery cannot write, it also fails without replacing the backup with a damaged file.
- If backup rotation fails before a regular save, the save fails and the previous committed state stays in memory. The first backup seed is best effort after a valid primary commit; failures are logged. No periodic background writes were added.

This is a local rolling backup, not protection against destruction of the drive or entire data directory. Syntactically valid but logically incorrect data may still require manual recovery; the existing per-field normalizer continues to handle compatibility. `.tmp` files are uncommitted and are intentionally never used for recovery.

## History and reset

The 20-run cap was removed from loading, manual saves and new-run archival. Deletion remains explicit. Existing already-evicted entries cannot be recovered by this change. The existing 240-row cap for saved zone-time history is unchanged. Very old versions still have a 20-entry cap, so do not open a larger history with those versions without first copying the config and backup.

Manual **Reset progress** archives a non-empty run in the same config transaction, preserves personal records and previous saves, then clears current campaign state without starting a new timer. A genuinely empty run does not create an archive. Automatic new-character confirmation keeps the existing start behavior. Restore does not change runtime scene/act or clear its pending timer until the config commit succeeds.

## Validation and trade-offs

Synthetic Linux benchmark (30 timed synchronous settings updates after 5 warmups; medians; no Windows or game performance claim):

| Synthetic history | Primary bytes | Before | After |
|---|---:|---:|---:|
| Empty | 2,851 | 0.18 ms | 1.63 ms |
| 20 runs, 93 zones × 6 checklist marks each | 2,763,993 | 15.48 ms | 22.80 ms |
| 100 runs, same dense fixture | 13,808,633 | N/A (old cap) | 97.47 ms |

The backup requires extra disk space, flushes and a cached serialized previous commit. Large histories also increase serialization/IPC costs. Separate archive storage or journaling is a possible later change; it is not implemented here. The benchmark measures actual changes, not unchanged no-op updates. Do not claim an improvement to runtime performance from this durability change.

Manual Windows checks (use a separate test user-data directory or a copy; never damage the live profile):

1. Save several runs, change settings, close/reopen; verify exact history and records.
2. Reset via Settings and restore the archived run via Results.
3. With the application closed, corrupt a **copy** of the primary while keeping its valid backup; verify warning and restored state.
4. Test file sharing/permission errors and interruption during saving on a disposable profile or VM. Verify recovery, and that normal run/timer behavior has not changed.
5. Test large history write latency and update compatibility with a copy of an older config. Full Windows build/real Electron behavior still require verification.
