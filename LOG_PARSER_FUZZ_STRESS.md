# Log Parser Fuzz & Stress Testing

Scope: Client.txt watcher, parser, area matching and new-run detection. No UI, timer frequency, FX, DirectComposition or guide content changes.

## Confirmed defects and decisions

- Seeking to EOF of a partial line previously let its suffix become an append event. Inspect the trailing boundary on the same file handle and discard through the next newline only when necessary.
- A same-inode in-place rewrite/copy-truncate that regrows to the previous size or beyond previously bypassed resync. Keep a 256-byte raw boundary at the read offset. On size growth or modified mtime, compare the boundary before reading append bytes. A mismatch triggers the existing bounded historical bootstrap; old events are not replayed as live rewards. Ordinary unchanged polls do not read the boundary again.
- The level fallback truncated malformed large numbers and accepted fractional levels. Require a complete integer at the end of the level message and preserve the existing 1–100 range.
- Reset pending area ID/level on explicit client restart and login handshake, and before resolving login scenes. Reset pending new-run evidence on restart. Act-label and null/unknown intermediate scenes still retain the pending ID as before.
- PoE markup recognition must not consume an adjacent malformed opening bracket. Bound bracket classes to avoid repeated scans over malformed nested brackets.
- Anchor colon-delimited message patterns at the first colon-space separator. This preserves the observed client log envelope and avoids retrying all candidate delimiters. Avoid level regex scans when the line has no level marker and reject nested parentheses in class names.

## Tests

11 tests added in `tests/log-fuzz-stress.test.ts`. The initial eight tests had six failures and two passes on the previous source; all eleven pass after changes. Coverage includes seeded byte fragmentation of 160 UTF-8 lines with CRLF, oversized fragmented line recovery, rename rotation, same-inode rewrite with same/larger length, stale login context, malformed level numbers and a 2,000-iteration deterministic synthetic corpus. The 2 GiB sparse file case runs on Linux and is skipped on Windows to avoid potentially allocating 2 GiB of disk space; existing bounded-tail tests remain cross-platform. Existing 12,000-line burst test remains in the suite.

Synthetic Node 22.16.0 parser benchmark: 16,384 ASCII bytes (`': '.repeat(8192)`), 3 warmups, median of 7 calls to `parseLogLine`, before 422.98 ms, after 1.08 ms. Both return `none`. This is a pathological-input benchmark, not a prediction of normal game CPU usage.

Full transpiled regression: 540/540 passed on Linux with Electron mock. All 11 repository static checks passed. Standard `npm test` is blocked in the audit environment by missing `vite/client` (TS2688). No Windows/Electron runtime build tested.

## Remaining boundaries

- The 256-byte anchor is a bounded heuristic, not a complete file hash. A rewrite preserving the sampled bytes and compatible metadata may evade detection. Rotation/rewrite recovery deliberately treats the capped tail as historical; unread events across a rewrite cannot be reconstructed reliably.
- This is not exhaustive fuzzing of all possible regex inputs or every filesystem race. Actual simultaneous write/rename, Windows file sharing, permission failures, and multi-hour game sessions still need Windows tests.
- No reliable player identity or character-created marker established; live login + level-1 Riverbank remains a confirmation heuristic. Real 1.0 Client.txt and new zones/rewards are not yet verified.
