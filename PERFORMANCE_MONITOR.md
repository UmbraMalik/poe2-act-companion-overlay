# Performance Monitor (audit 5/8)

## Usage

In both installed and development builds: Settings → Advanced → Performance → Performance monitor → Start measurement. Keep the same windows, overlay mode, timer state, scale and FX intensity for comparisons. The existing developer-only simulation tools remain developer-only. Wait for the single five-second measurement to complete, then inspect the process breakdown and report preview. Copy JSON or export a text report using the existing local save dialog. No telemetry or network requests are added.

## Measurement contract

- `app.getAppMetrics()` is called at the beginning and end of a user-initiated sample. Electron reports CPU over the interval between calls; the first reading primes the measurement. The actual elapsed time is measured with the monotonic Node clock and may exceed five seconds if the main thread stalls. CPU values are Electron's values, not a reproduction of Task Manager's calculation. A reused PID is detected using creation time. A changed endpoint process set makes aggregate CPU unavailable; short-lived processes that start and exit entirely within the interval are not detected.
- Memory is the end-of-sample process working set (KiB). The sum may count shared pages more than once. Private memory is reported where Electron provides it. GPU is the GPU *process CPU and system memory*, not GPU utilization or VRAM.
- Main-process IPC counts authorized invokes (excluding the monitor request itself) and successful calls to existing outbound `webContents.send` sites. The rates use the actual sample duration. They do not represent all Chromium IPC or acknowledge renderer receipt.
- Snapshot sizes are the UTF-8 JSON size of the first observed outbound broadcast payload of each kind, not Electron structured-clone message size. If no broadcast occurs, the value remains unavailable. No additional snapshots are constructed. The report retains only sizes, never payload content.
- Log count and time measure the synchronous main-process `handleIncomingLogLine` callback, not the watcher read or upstream matcher. Historical and live callbacks both count; no lines means no average/max in the UI.
- Visible/open window counts and renderer PID-to-window-role mapping are endpoint values. Shared renderer PIDs can have multiple roles.
- One in-flight sample is shared across repeated IPC requests. No polling or periodic metric collection outside a sample; instrumented call sites perform an inactive guard only. The single bounded sample finishes if the settings window closes. No configuration writes, new dependencies, renderer heartbeat changes, or FX changes.
- Export contains version, timestamp, uptime, logical CPU count, process IDs/types/fixed window roles, aggregate metrics and counters; no configuration, file paths, log contents or game state. JSON can be copied directly, or exported through the existing redacting text export. Review before sharing.

## Checks

- Six targeted tests cover inactivity, single-flight and counters, UTF-8 snapshot sizes, reset between samples, serialization errors, process churn/PID reuse, capture failure/retry, no payload retention, missing values, IPC permission and release visibility.
- Local Node regression: 559/559; static check groups: 11/11. Core monitor and targeted tests passed standalone strict TypeScript checking with Node types. Full npm test stops at missing vite/client in the available environment.
- Real Electron/Windows rendering, CPU/GPU measurement values, and native save dialog remain to be verified on the installed build.

## Windows smoke checks

1. Launch installed release and locate the monitor in RU and EN; verify both themes and narrow settings window. Leave the panel untouched and verify no spontaneous measurements.
2. Measure with FX off, then on, keeping other conditions fixed. Verify Main, GPU and Renderer roles/PIDs; compare several five-second readings with Task Manager over the same interval (expect different accounting).
3. During a sample, open/close the companion window and generate a live log event. Verify counters, snapshot availability and process-change warning when applicable.
4. Repeat a measurement, close/reopen settings mid-sample, and confirm the next measurement works. Copy and export; inspect the text and cancel a save dialog. No raw log lines or paths should appear.
5. Run normal regression/build on Windows; verify timer, updates and FX behavior are unchanged.

References: https://www.electronjs.org/docs/latest/api/structures/cpu-usage ; https://www.electronjs.org/docs/latest/api/structures/process-metric ; https://www.electronjs.org/docs/latest/api/structures/memory-info/
