# Windows Compatibility Audit

Scope: the source after Campaign Simulator; version stays 0.6.1. This audit changes window reachability and hotkey handling, not rendering or campaign/timer behavior.

## Findings and changes

- The bounding rectangle of all monitors can include empty space, especially with different heights or negative desktop coordinates. Overlay normalization now verifies the required visible top strip against real work areas. The existing overlay visibility thresholds are retained. Normal windows that become inaccessible are moved to the closest reachable work area, preserving size. Accessible windows are left alone. An oversized window is not forcibly resized by recovery.
- A single coalesced 200 ms recovery runs on display addition/removal/metrics changes (including DPI/work-area changes) or resume. Hidden windows are not shown; minimized, maximized, fullscreen and destroyed windows are skipped. Normal windows are also checked on restore/unmaximize and explicit show. Recovery does not call focus, show, change topmost state or alter DirectComposition. On shutdown the listeners and pending timeout are removed. Modal dialogs are not part of this recovery.
- Resume requests a read through the existing LogWatcher instead of restarting it or seeking. Timer accounting, including time spent asleep, is unchanged; this does not promise to reconstruct gameplay during sleep.
- Companion position persistence uses `getNormalBounds()` so minimization/maximization does not replace the restorable rectangle. Settings/companion toggles restore minimized windows rather than hiding them.
- Local hotkey fallback accepts modified Space, rejects multi-primary-key accelerators, ignores repeated local keydown and shutdown input, and uses the same collision priority as global registration. A registration exception cannot stop registration of subsequent shortcuts. OS-reserved or occupied global shortcuts are not forcibly claimed; the existing local fallback still requires focus. Global autorepeat and existing modifier/keyboard-layout semantics are unchanged.
- No CSS, rendering flags, priority settings, update service, campaign data, dependencies or app version changed. No recurring timers or diagnostic polling were added.

API references: https://www.electronjs.org/docs/latest/api/screen/ and https://www.electronjs.org/docs/latest/api/browser-window/ (work areas in DIP, screen events, normal bounds and native window states).

## Automated validation

`tests/windows-compatibility.test.ts` uses mocked Electron and real configuration handling to exercise 10 scenarios: monitor gaps/negative coordinates, overlay normalization, hidden/special window states, display and resume event lifecycle, normal bounds persistence, modified Space and invalid accelerators, registration failure, local hotkey precedence and repeat handling, minimized toggle, and narrow-overlay partial visibility.

The tests do not execute the real Windows window manager. Use `npm test` and `npm run dist:checked` on the Windows project before merging.

## Windows manual smoke matrix (not executed in Linux)

| Scenario | Expected |
| --- | --- |
| Two monitors, one to the left and vertically offset; 100%/150% scaling | Valid negative coordinates remain; no orphaned window in a gap |
| Move overlay, settings and companion to secondary display; unplug it while open and while hidden | Inaccessible normal windows move to usable area; hidden windows stay hidden; no unexpected focus change |
| Reconnect the display, switch primary display, change scaling and taskbar work area | Reachable windows remain where they are; recovery does not force a resize |
| Maximize companion, hide/reopen, restore and restart app | Restorable window rectangle is retained rather than full-desktop dimensions |
| Minimize settings and companion, invoke toggle | Restored on first toggle; next toggle hides |
| Set Ctrl+Space; occupy another global shortcut in a separate app | Remaining shortcuts register; local fallback when focused; no multi-key binding accepted |
| Hold a locally handled toggle shortcut | Local repeat does not repeatedly toggle; native global repeat remains platform-specific |
| Sleep/resume with overlay visible and hidden; append a new test-log line | No automatic window activation; reading resumes; no timer policy changes |
| Restart Explorer; open tray menu and double-click tray icon | Existing tray functionality works (no custom tray recreation added) |
| Alt+Tab in borderless and exclusive fullscreen, including new-run dialog | Existing focus/topmost behavior unchanged; no changes to compatibility flags |
| Repeat opening/hiding utility windows; close app after display events | No duplicate recovery subscriptions or pending recovery after quit; compare memory with Performance Monitor |

Unverified: real mixed-DPI native positioning, monitor hotplug, sleep, Explorer restart, exclusive fullscreen and long-session memory. Recovery intentionally does not shrink windows on very small work areas or add a new sleep accounting policy. Real native shortcut behavior and modal-dialog repositioning remain separate validation items.
