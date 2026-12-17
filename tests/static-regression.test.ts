// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJson, readMainProcessSource, readText } from './test-utils';

const readRendererStyles = () => {
  const index = readText('src/renderer/styles.css');
  const imported = Array.from(index.matchAll(/@import\s+['"]\.\/(styles\/[^'"]+)['"];/g))
    .map((match) => readText(`src/renderer/${match[1]}`));

  return [index, ...imported].join('\n');
};


test('main-process timer heartbeat exists and renderer exposes visual tick API', () => {
  const main = readMainProcessSource();
  const preload = readText('src/main/preload.ts');
  const types = readText('src/shared/types.ts');

  assert.match(main, /TIMER_VISUAL_HEARTBEAT_MS\s*=\s*250/);
  assert.match(main, /timer:visual-tick/);
  assert.match(main, /startTimerVisualHeartbeat/);
  assert.match(preload, /onTimerVisualTick/);
  assert.match(preload, /timer:visual-tick/);
  assert.match(types, /TimerVisualTickPayload/);
});

test('timer diagnostics stay env-gated and keep anomaly thresholds explicit', () => {
  const main = readMainProcessSource();
  const preload = readText('src/main/preload.ts');
  const hooks = [readText('src/renderer/snapshot-hooks.ts'), readText('src/renderer/hooks.ts')].join('\n');
  const helper = readText('src/main/timer-diagnostics-log.ts');
  const overlay = [readText('src/renderer/pages/overlay-content.ts'), readText('src/renderer/pages/OverlayPage.tsx')].join('\n');
  const visualHook = hooks.slice(hooks.indexOf('export function useLiveRunTimerText'));

  assert.match(preload, /POE2_TIMER_DIAGNOSTICS/);
  assert.match(main, /app:timer-diagnostics/);
  assert.match(main, /timer-diagnostics-enabled/);
  assert.match(main, /TIMER_DIAGNOSTICS_TICK_DELAY_THRESHOLD_MS\s*=\s*250/);
  assert.match(hooks, /TIMER_DIAGNOSTICS_TICK_DELAY_THRESHOLD_MS\s*=\s*250/);
  assert.match(hooks, /TIMER_DIAGNOSTICS_DISPLAY_JUMP_THRESHOLD_MS\s*=\s*1500/);
  assert.match(hooks, /TIMER_DIAGNOSTICS_VISUAL_UPDATE_DELAY_THRESHOLD_MS\s*=\s*1200/);
  assert.match(hooks, /TIMER_DIAGNOSTICS_VISUAL_STALE_THRESHOLD_MS\s*=\s*1500/);
  assert.match(hooks, /timer-diagnostics-enabled/);
  assert.match(hooks, /timer-visual-diagnostics-ready/);
  assert.match(hooks, /timer-visual-update-delay/);
  assert.match(hooks, /timer-visual-display-jump/);
  assert.match(hooks, /timer-visual-elapsed-backwards/);
  assert.match(visualHook, /timer-renderer-mount/);
  assert.match(visualHook, /timer-renderer-unmount/);
  assert.match(visualHook, /const statusChanged/);
  assert.match(visualHook, /Start\/resume\/reset\/finish transitions intentionally reset/);
  assert.match(visualHook, /if \(!shouldTick\) \{/);
  assert.doesNotMatch(visualHook, /if \(!shouldTick \|\| usesExternalVisualTick\)/);
  assert.match(overlay, /timer-only-run-time-text/);
  assert.match(overlay, /timer-only-act-time-text/);
  assert.match(overlay, /overlay-run-time-text/);
  assert.match(overlay, /overlay-act-time-text/);
  assert.match(helper, /timer-diagnostics\.log/);
  assert.match(helper, /process\.env\[TIMER_DIAGNOSTICS_ENV_FLAG\]\s*===\s*'1'/);
});

test('overlay Windows compositor compatibility mode is finalized without obsolete env experiments', () => {
  const main = readMainProcessSource();
  const startup = readText('src/main/electron-startup.ts');
  const preload = readText('src/main/preload.ts');
  const hooks = [readText('src/renderer/snapshot-hooks.ts'), readText('src/renderer/hooks.ts')].join('\n');
  const overlay = [readText('src/renderer/pages/overlay-content.ts'), readText('src/renderer/pages/OverlayPage.tsx')].join('\n');
  const types = readText('src/shared/types.ts');

  assert.match(startup, /DIRECT_COMPOSITION_COMPAT_ENABLED\s*=\s*process\.platform\s*===\s*'win32'/);
  assert.match(startup, /disable-direct-composition/);
  assert.match(startup, /disable-direct-composition-video-overlays/);
  assert.match(main, /overlay-direct-composition-compat-enabled/);
  assert.match(types, /overlay-direct-composition-compat-enabled/);

  assert.match(main, /transparent:\s*true/);
  assert.match(main, /backgroundColor:\s*'#00000000'/);
  assert.match(main, /setOpacity\(this\.config\.overlayOpacity\)/);

  const combined = [main, startup, preload, hooks, overlay, types].join('\n');
  assert.doesNotMatch(combined, /POE2_DISABLE_DIRECT_COMPOSITION_TEST/);
  assert.doesNotMatch(combined, /POE2_OVERLAY_OPAQUE_TEST/);
  assert.doesNotMatch(combined, /POE2_OVERLAY_RENDER_KEEPALIVE/);
  assert.doesNotMatch(combined, /overlay-opaque-test-enabled/);
  assert.doesNotMatch(combined, /overlay-render-keepalive/);
  assert.doesNotMatch(combined, /isOverlayRenderKeepAliveEnabled/);
  assert.doesNotMatch(combined, /useOverlayRenderKeepAlive/);
});

test('snapshot updates use the shared render scheduler with a timeout fallback', () => {
  const hooks = [readText('src/renderer/snapshot-hooks.ts'), readText('src/renderer/hooks.ts')].join('\n');
  const scheduler = readText('src/renderer/render-scheduler.ts');
  const diagnostics = readText('src/renderer/render-diagnostics.ts');
  const types = readText('src/shared/types.ts');
  const main = readMainProcessSource();
  const snapshotHook = hooks.slice(
    hooks.indexOf('export function useAppSnapshot'),
    hooks.indexOf('export function useLiveNow')
  );

  assert.match(snapshotHook, /pendingRenderTask/);
  assert.match(snapshotHook, /clearPendingFlush/);
  assert.match(snapshotHook, /scheduleOverlayRenderCommit/);
  assert.match(snapshotHook, /fallbackMs:\s*16/);
  assert.match(snapshotHook, /overlay-render-scheduler-ready/);
  assert.match(snapshotHook, /overlay-render-commit-delay/);

  assert.match(scheduler, /requestAnimationFrame/);
  assert.match(scheduler, /setTimeout/);
  assert.match(scheduler, /timeout-fallback/);
  assert.match(diagnostics, /RENDER_DIAGNOSTICS_DELAY_THRESHOLD_MS\s*=\s*64/);
  assert.match(types, /overlay-render-scheduler-ready/);
  assert.match(types, /overlay-render-commit-delay/);
  assert.match(main, /renderDelayMs/);
  assert.match(main, /BROADCAST_THROTTLE_MS\s*=\s*32/);
});

test('snapshot broadcast skips destroyed webContents before sending', () => {
  const stateController = readText('src/main/app-state-controller.ts');
  const flushState = stateController.slice(
    stateController.indexOf('export function runFlushBroadcastState'),
    stateController.indexOf('export function runBroadcastState')
  );

  assert.match(flushState, /!win\.isDestroyed\(\)/);
  assert.match(flushState, /!win\.webContents\.isDestroyed\(\)/);
  assert.match(flushState, /!win\.webContents\.isLoading\(\)/);
  assert.match(flushState, /webContents\.send\('app:state-changed'/);
});

test('window page routing uses explicit html markers before URL fallback', () => {
  const rendererMain = readText('src/renderer/main.tsx');
  const windowController = readText('src/main/app-window-controller.ts');

  assert.match(rendererMain, /new URLSearchParams\(window\.location\.search\)/);
  assert.match(rendererMain, /params\.get\('page'\)/);
  assert.match(rendererMain, /window\.location\.pathname\.split\('\/'\)\.pop\(\)/);
  assert.match(rendererMain, /__POE2_RENDERER_PAGE__/);
  assert.match(rendererMain, /const explicitPage = getRendererPageCandidate\(window\.__POE2_RENDERER_PAGE__\)/);
  assert.match(rendererMain, /const bodyPage = getRendererPageCandidate\(document\.body\.dataset\.page\)/);
  assert.match(rendererMain, /return explicitPage \?\? bodyPage \?\? getRendererPageFromLocation\(\) \?\? 'overlay'/);
  assert.match(readText('companion.html'), /data-page="companion"/);
  assert.doesNotMatch(readText('companion.html'), /<script>/);
  assert.match(windowController, /const pageSearch = `\?page=\$\{encodeURIComponent\(pageName\)\}`/);
  assert.match(windowController, /loadURL\(`\$\{devServerUrl\}\/\$\{pageName\}\.html\$\{pageSearch\}`\)/);
  assert.match(
    windowController,
    /loadFile\(resolveRuntimePath\('dist', `\$\{pageName\}\.html`\), \{ search: pageSearch \}\)/
  );
});

test('electron renderer html entrypoints define CSP without unsafe-eval', () => {
  const rendererHtmlFiles = [
    'overlay.html',
    'settings.html',
    'companion.html',
    'info.html',
    'community.html',
    'support.html',
    'report.html',
    'close-confirm.html',
    'new-run-confirm.html',
    'update.html'
  ];

  for (const file of rendererHtmlFiles) {
    const html = readText(file);

    assert.match(html, /http-equiv="Content-Security-Policy"/, `${file} must define a CSP`);
    assert.match(html, /script-src 'self' 'unsafe-inline'/, `${file} CSP must avoid unsafe-eval`);
    assert.match(html, /connect-src 'self' http:\/\/127\.0\.0\.1:5173 ws:\/\/127\.0\.0\.1:5173/, `${file} CSP must allow Vite dev websocket`);
    assert.doesNotMatch(html, /unsafe-eval/, `${file} CSP must not allow unsafe-eval`);
  }
});

test('run timer snapshot sync tracks act split content changes', () => {
  const hooks = [readText('src/renderer/snapshot-hooks.ts'), readText('src/renderer/hooks.ts')].join('\n');
  const runTimerHook = hooks.slice(
    hooks.indexOf('export function useRunTimerState'),
    hooks.indexOf('export function useLiveRunTimerDisplay')
  );

  assert.match(hooks, /function getRunTimerActSplitsSignature/);
  assert.match(runTimerHook, /runTimerActSplitsSignature/);
  assert.doesNotMatch(runTimerHook, /runTimer\?\.actSplits\.length/);
});

test('settings page memoizes repeated snapshot-derived option lists', () => {
  const settingsPage = [readText('src/renderer/pages/settings-formatters.ts'), readText('src/renderer/pages/SettingsPage.tsx')].join('\n');

  assert.match(settingsPage, /import\s*\{\s*useEffect,\s*useMemo,\s*useRef,\s*useState/);
  assert.match(settingsPage, /const zoneOptions = useMemo\(/);
  assert.match(settingsPage, /\[snapshot\?\.guideEntries, snapshot\?\.config\.campaignProfile, language, snapshot\?\.config\.gameNamesLanguage, simulateAct\]/);
  assert.match(settingsPage, /const settingsQuickLinks = useMemo\(/);
  assert.doesNotMatch(settingsPage, /const zoneOptions = snapshot\.guideEntries\.map/);
  assert.doesNotMatch(settingsPage, /const settingsQuickLinks = SETTINGS_QUICK_LINKS\.filter/);
});

test('seasonal reward cards use the shared profile-gated lookup in overlay and companion', () => {
  const companion = readText('src/renderer/CurrentRunHub.tsx');
  const overlay = [readText('src/renderer/pages/overlay-content.ts'), readText('src/renderer/pages/OverlayPage.tsx')].join('\n');
  const settings = [readText('src/renderer/pages/settings-formatters.ts'), readText('src/renderer/pages/SettingsPage.tsx')].join('\n');
  assert.match(overlay, /getLeagueReward\(config.campaignProfile, visibleSections.league/);
  assert.match(overlay, /league-reward-section/);
  assert.match(companion, /getLeagueReward\(snapshot.config.campaignProfile, snapshot.config.overlayVisibleSections.league/);
  assert.match(settings, /overlayShowLeagueRewards/);
});


test('timer text updates are routed through the shared render scheduler', () => {
  const hooks = [readText('src/renderer/snapshot-hooks.ts'), readText('src/renderer/hooks.ts')].join('\n');
  const overlay = [readText('src/renderer/pages/overlay-content.ts'), readText('src/renderer/pages/OverlayPage.tsx')].join('\n');
  const visualHook = hooks.slice(hooks.indexOf('export function useLiveRunTimerText'));

  assert.match(visualHook, /schedulePublishText/);
  assert.match(visualHook, /timer-text:.*renderSource/);
  assert.match(visualHook, /main-visual-heartbeat/);
  assert.match(visualHook, /renderer-local-timeout/);
  assert.match(visualHook, /snapshot-or-timer-state/);
  assert.match(visualHook, /rendererVisualTickCountRef/);
  assert.match(visualHook, /renderCommitCount/);
  assert.match(visualHook, /fallbackMs:\s*16/);
  assert.match(overlay, /adaptive-overlay-height/);
  assert.match(overlay, /scheduleOverlayRenderCommit/);
  assert.match(overlay, /fallbackMs:\s*16/);
});

test('timer diagnostics IPC is registered before the overlay renderer can emit startup events', () => {
  const main = readMainProcessSource();
  const registerIpcIndex = main.indexOf('this.registerIpc();');
  const createOverlayWindowIndex = main.indexOf('this.createOverlayWindow();');

  assert.notEqual(registerIpcIndex, -1);
  assert.notEqual(createOverlayWindowIndex, -1);
  assert.ok(registerIpcIndex < createOverlayWindowIndex);
});

test('town timer legacy surface stays intentionally disabled', () => {
  const timerController = readText('src/main/app-timer-controller.ts');
  const guideLogController = readText('src/main/app-guide-log-controller.ts');

  assert.match(timerController, /Town timer is intentionally disabled/);
  assert.match(timerController, /runGetCurrentTownElapsedMs[\s\S]*?return 0;/);
  assert.match(timerController, /runGetTotalTownElapsedMs[\s\S]*?return 0;/);
  assert.match(guideLogController, /Town timer removed/);
  assert.match(guideLogController, /Towns no longer close or pause the active gameplay zone timer/);
});


test('real-time priority remains opt-in and is controlled from settings', () => {
  const main = readMainProcessSource();
  const performance = readText('src/main/app-performance-priority.ts');
  const settingsPage = [readText('src/renderer/pages/settings-formatters.ts'), readText('src/renderer/pages/SettingsPage.tsx')].join('\n');
  const defaults = readText('src/shared/defaults.ts');
  const configStore = readText('src/main/services/config-store.ts');
  const translations = readText('src/i18n/translations.ts');

  assert.match(defaults, /realtimePriorityEnabled:\s*false/);
  assert.match(configStore, /safeBoolean\(rawConfig\.realtimePriorityEnabled/);
  assert.match(configStore, /patch\.realtimePriorityEnabled/);
  assert.match(settingsPage, /checked=\{config\.realtimePriorityEnabled\}/);
  assert.match(settingsPage, /realtimePriorityEnabled:\s*event\.target\.checked/);
  assert.match(translations, /Экстремальный режим отрисовки/);
  assert.match(translations, /Extreme rendering mode/);
  assert.match(main, /scheduleRealtimePriorityApply\(this\.config\.realtimePriorityEnabled\)/);
  assert.match(main, /previousRealtimePriorityEnabled/);
  assert.match(performance, /POE2_TARGET_PROCESS_PATH/);
  assert.match(performance, /POE2_TARGET_PRIORITY_CLASS/);
  assert.match(performance, /RealTime/);
  assert.match(performance, /Normal/);
  assert.match(performance, /process\.platform !== 'win32'/);
});

test('settings search keeps performance toggles under advanced grouping', () => {
  const settingsPage = [readText('src/renderer/pages/settings-formatters.ts'), readText('src/renderer/pages/SettingsPage.tsx')].join('\n');
  const settingsSearch = readText('src/renderer/settings-search.ts');
  const overlayStart = settingsPage.indexOf('id="settings-overlay"');
  const detailPanelStart = settingsPage.indexOf('id="settings-detail-panel"');
  const advancedStart = settingsPage.indexOf('id="settings-advanced"');
  const developerStart = settingsPage.indexOf('id="settings-developer"');

  assert.notEqual(overlayStart, -1);
  assert.notEqual(detailPanelStart, -1);
  assert.notEqual(advancedStart, -1);
  assert.notEqual(developerStart, -1);
  assert.doesNotMatch(settingsPage.slice(overlayStart, detailPanelStart), /realtimePriorityEnabled/);
  assert.match(settingsPage.slice(advancedStart, developerStart), /realtimePriorityEnabled/);
  assert.match(settingsPage, /getSettingsSearchResult\(settingsSearchQuery, SHOW_DEVELOPER_SETTINGS\)/);
  assert.match(settingsSearch, /settings-log-file/);
  assert.match(settingsSearch, /settings-advanced/);
});

test('overlay visual effects can be disabled independently from global FX intensity', () => {
  const overlay = [readText('src/renderer/pages/overlay-content.ts'), readText('src/renderer/pages/OverlayPage.tsx')].join('\n');
  const settingsPage = [readText('src/renderer/pages/settings-formatters.ts'), readText('src/renderer/pages/SettingsPage.tsx')].join('\n');
  const defaults = readText('src/shared/defaults.ts');
  const configStore = readText('src/main/services/config-store.ts');
  const translations = readText('src/i18n/translations.ts');

  assert.match(defaults, /overlayEffectsEnabled:\s*true/);
  assert.match(configStore, /safeBoolean\(rawConfig\.overlayEffectsEnabled/);
  assert.match(configStore, /patch\.overlayEffectsEnabled/);
  assert.match(settingsPage, /checked=\{config\.overlayEffectsEnabled\}/);
  assert.match(settingsPage, /overlayEffectsEnabled:\s*event\.target\.checked/);
  assert.match(overlay, /config\.overlayEffectsEnabled\s*\?\s*`fx-\$\{config\.visualFxIntensity\}`\s*:\s*'fx-off'/);
  assert.match(translations, /Эффекты оверлея/);
  assert.match(translations, /Overlay effects/);
});

test('app theme is persisted and available in overlay and settings', () => {
  const overlay = [readText('src/renderer/pages/overlay-content.ts'), readText('src/renderer/pages/OverlayPage.tsx')].join('\n');
  const setupWizard = readText('src/renderer/FirstRunWizard.tsx');
  const settingsPage = [readText('src/renderer/pages/settings-formatters.ts'), readText('src/renderer/pages/SettingsPage.tsx')].join('\n');
  const companionPage = [readText('src/renderer/pages/companion-route-model.ts'), readText('src/renderer/pages/CompanionPage.tsx')].join('\n');
  const defaults = readText('src/shared/defaults.ts');
  const types = readText('src/shared/types.ts');
  const configStore = readText('src/main/services/config-store.ts');
  const stylesIndex = readText('src/renderer/styles.css');
  const styleCheck = readText('scripts/check-style-partials.cjs');
  const themeStyles = readText('src/renderer/styles/35-dark-fantasy-theme.css');
  const translations = readText('src/i18n/translations.ts');

  assert.match(types, /export type AppTheme = 'classic' \| 'dark_fantasy'/);
  assert.match(defaults, /theme:\s*'classic'/);
  assert.match(defaults, /themePreferencePrompted:\s*false/);
  assert.match(defaults, /setupWizardCompleted:\s*false/);
  assert.match(configStore, /normalizeAppTheme\(rawConfig\.theme\)/);
  assert.match(configStore, /safeBoolean\(rawConfig\.themePreferencePrompted/);
  assert.match(configStore, /rawConfig\.setupWizardCompleted/);
  assert.match(configStore, /patch\.theme/);
  assert.match(configStore, /patch\.themePreferencePrompted/);
  assert.match(configStore, /patch\.setupWizardCompleted/);
  assert.match(overlay, /FirstRunWizard/);
  assert.match(overlay, /!config\.setupWizardCompleted/);
  assert.match(setupWizard, /themePreferencePrompted:\s*true/);
  assert.match(setupWizard, /setupWizardCompleted:\s*true/);
  assert.match(setupWizard, /SETUP_WIZARD_STEP_COUNT = 4/);
  assert.doesNotMatch(setupWizard, /WizardMode|updateMode|setupWizard\.mode\./);
  assert.doesNotMatch(overlay, /overlay-theme-icon-button/);
  assert.match(settingsPage, /<SettingsThemeChoices language=\{appLanguage\}/);
  assert.match(readText('src/renderer/settings/SettingsPolish.tsx'), /className="sp-theme-choice"/);
  assert.match(settingsPage, /updateSettings\(\{ theme, themePreferencePrompted:\s*true \}\)/);
  assert.match(companionPage, /getAppThemeClassName\(config\.theme\)/);
  assert.match(stylesIndex, /35-dark-fantasy-theme\.css/);
  assert.match(styleCheck, /35-dark-fantasy-theme\.css/);
  assert.match(themeStyles, /\.theme-dark-fantasy/);
  assert.match(themeStyles, /\.theme-dark-fantasy\.overlay-page\s*\{\s*background:\s*transparent !important;/);
  assert.match(themeStyles, /overlay-shell::after[\s\S]*content:\s*none !important/);
  assert.match(themeStyles, /\.theme-dark-fantasy\.overlay-page \.resize-grip:not\(\.is-disabled\)/);
  assert.match(translations, /Тёмное фэнтези/);
  assert.match(translations, /Первый запуск/);
  assert.match(translations, /Dark fantasy/);
});

test('renderer uses bundled app fonts with shared theme metrics and centered act status pills', () => {
  const packageJson = readJson('package.json') as any;
  const stylesIndex = readText('src/renderer/styles.css');
  const typography = readText('src/renderer/styles/10-typography-refresh.css');
  const cohesion = readText('src/renderer/styles/36-companion-cohesion.css');

  assert.equal(packageJson.devDependencies['@fontsource-variable/geist'], '^5.2.9');
  assert.equal(packageJson.devDependencies['@fontsource-variable/jetbrains-mono'], '^5.2.8');
  assert.match(stylesIndex, /@import '@fontsource-variable\/geist';/);
  assert.match(stylesIndex, /@import '@fontsource-variable\/jetbrains-mono';/);
  assert.match(typography, /--font-ui:[\s\S]*"Geist Variable"/);
  assert.match(typography, /--font-mono:[\s\S]*"JetBrains Mono Variable"/);
  assert.match(typography, /\.timer-only-time \{[\s\S]*font-family: var\(--font-mono\) !important;/);
  assert.match(cohesion, /App typography guard/);
  assert.match(
    cohesion,
    /\.theme-classic\.companion-page,\s*[\r\n]+\.theme-dark-fantasy\.companion-page \{[\s\S]*font-family: var\(--font-ui\) !important;/
  );
  assert.match(
    cohesion,
    /\.theme-classic\.companion-page \.timer-main-readout h3,[\s\S]*\.theme-dark-fantasy\.companion-page \.summary-act-breakdown-row small \{[\s\S]*font-family: var\(--font-mono\) !important;[\s\S]*letter-spacing: 0 !important;[\s\S]*line-height: 1\.08 !important;/
  );
  assert.match(
    cohesion,
    /\.theme-classic\.companion-page \.act-split-table-head span:last-child,[\s\S]*\.theme-dark-fantasy\.companion-page \.act-time-status-pill \{[\s\S]*width: 92px !important;[\s\S]*justify-self: center !important;/
  );
  assert.match(
    cohesion,
    /\.theme-classic\.companion-page \.route-step-index,[\s\S]*\.theme-classic\.companion-page \.act-time-status-pill,[\s\S]*\.theme-dark-fantasy\.companion-page \.act-time-status-pill,[\s\S]*\.theme-dark-fantasy\.companion-page \.summary-history-stats span \{[\s\S]*align-items: center !important;[\s\S]*justify-content: center !important;[\s\S]*text-align: center !important;/
  );
});

test('no forbidden performance hacks are reintroduced', () => {
  const source = [
    readMainProcessSource(),
    readText('src/main/preload.ts'),
    [readText('src/renderer/pages/overlay-content.ts'), readText('src/renderer/pages/OverlayPage.tsx')].join('\n')
  ].join('\n');

  assert.doesNotMatch(source, /powerSaveBlocker/);
  assert.doesNotMatch(source, /setPriority\s*\(/);
  assert.doesNotMatch(source, /\[Perf\].*(priority|power save)/i);
});

test('quality gates keep source reachability and release artifact checks wired', () => {
  const packageJson = readJson('package.json') as any;
  const mainCheck = readText('scripts/check-main-modules.cjs');
  const rendererCheck = readText('scripts/check-renderer-source-modules.cjs');
  const releaseCheck = readText('scripts/check-release-files.cjs');

  assert.match(packageJson.scripts['test:regression'], /check:main-modules/);
  assert.match(packageJson.scripts['test:regression'], /check:renderer-modules/);
  assert.match(packageJson.scripts['dist:checked'], /check:release/);
  assert.deepEqual(
    packageJson.scripts['dist:checked'].split('&&').map((step: string) => step.trim()),
    ['npm run clean:release', 'npm run build:checked', 'electron-builder', 'npm run check:release']
  );
  assert.match(mainCheck, /collectReachableSources/);
  assert.match(mainCheck, /Unreachable main-process source files/);
  assert.match(mainCheck, /page-model/i);
  assert.match(rendererCheck, /src\/renderer\/main\.tsx/);
  assert.match(rendererCheck, /is not reachable from src\/renderer\/main\.tsx/);
  assert.match(rendererCheck, /page-model/i);
  assert.match(releaseCheck, /packageJson\.version/);
  assert.match(releaseCheck, /expectedExeName/);
  assert.match(releaseCheck, /latestFileEntries/);
  assert.match(releaseCheck, /duplicate installer entries/);
  assert.match(releaseCheck, /file entry sha512 does not match top-level sha512/);
  assert.match(releaseCheck, /latest\.yml sha512 does not match/);
  assert.match(releaseCheck, /latest\.yml installer size/);
});

test('secondary app windows share smooth show/focus handling', () => {
  const controller = readText('src/main/app-window-controller.ts');

  assert.match(controller, /function showWindowWhenReady/);
  assert.match(controller, /webContents\.isLoading\(\)/);
  assert.match(controller, /did-finish-load/);
  assert.match(controller, /did-fail-load/);
  assert.match(controller, /afterShow\?:\s*\(\)\s*=>\s*void/);
  assert.match(controller, /afterShow:\s*\(\)\s*=>\s*this\.broadcastState\(\)/);
  assert.doesNotMatch(
    controller,
    /this\.(settings|companion|info|community|support|report)Window\.show\(\);\s*this\.\1Window\.focus\(\);/
  );
});

test('settings window opens comfortably and remains shrinkable', () => {
  const controller = readText('src/main/app-window-controller.ts');
  const resizeModel = readText('src/shared/settings-window-resize.ts');
  const resizeGrip = readText('src/renderer/settings/SettingsWindowResizeGrip.tsx');
  const settingsWindowBlock = controller.slice(
    controller.indexOf('this.settingsWindow = new BrowserWindow({'),
    controller.indexOf('attachWindowNavigationGuards(this.settingsWindow);')
  );
  const styles = readRendererStyles();

  assert.match(resizeModel, /SETTINGS_WINDOW_MINIMUM_SIZE\s*=\s*\{\s*width:\s*560,\s*height:\s*420\s*\}\s*as const/);
  assert.match(resizeModel, /SETTINGS_WINDOW_PREFERRED_SIZE\s*=\s*\{\s*width:\s*1120,\s*height:\s*900\s*\}\s*as const/);
  assert.match(resizeModel, /UTILITY_WINDOW_MINIMUM_SIZES/);
  assert.match(controller, /getSettingsWindowInitialSize\(screen\.getPrimaryDisplay\(\)\.workArea\)/);
  assert.match(settingsWindowBlock, /\.\.\.settingsWindowInitialSize/);
  assert.match(settingsWindowBlock, /minWidth:\s*SETTINGS_WINDOW_MINIMUM_SIZE\.width/);
  assert.match(settingsWindowBlock, /minHeight:\s*SETTINGS_WINDOW_MINIMUM_SIZE\.height/);
  assert.match(settingsWindowBlock, /resizable:\s*true/);
  assert.doesNotMatch(settingsWindowBlock, /minHeight:\s*600/);
  assert.doesNotMatch(settingsWindowBlock, /height:\s*840/);
  assert.match(resizeGrip, /startBounds:\s*SettingsWindowBounds/);
  assert.match(resizeGrip, /buildSettingsWindowResizeRequest/);
  assert.match(resizeGrip, /resizeRequestInFlight/);
  assert.doesNotMatch(resizeGrip, /queuedDeltaX|queuedDeltaY/);
  assert.match(readText('src/main/app-ipc-handlers.ts'), /targetWindow === this\.settingsWindow[\s\S]*?UTILITY_WINDOW_MINIMUM_SIZES\.settings/);
  const ipcHandlers = readText('src/main/app-ipc-handlers.ts');
  const settingsResizeStart = ipcHandlers.indexOf("ipcMain.handle('app:resize-settings-window'");
  const settingsResizeEnd = ipcHandlers.indexOf("ipcMain.handle('app:set-overlay-auto-resize-suspended'", settingsResizeStart);
  assert.ok(settingsResizeStart >= 0 && settingsResizeEnd > settingsResizeStart);
  assert.doesNotMatch(ipcHandlers.slice(settingsResizeStart, settingsResizeEnd), /targetWindow\.getMinimumSize\(\)/);
  assert.match(styles, /@media \(max-width:\s*640px\)[\s\S]*?\.settings-page:not\(\.companion-page\) \.settings-header\.window-drag-strip[\s\S]*?flex-direction:\s*column/);
  assert.match(styles, /@media \(max-height:\s*560px\)[\s\S]*?--settings-quick-nav-offset:\s*170px/);
});

test('standalone utility windows reuse the Settings frame and manual resize surface', () => {
  const frame = readText('src/renderer/UtilityWindowFrame.tsx');
  const controller = readText('src/main/app-window-controller.ts');
  const ipcHandlers = readText('src/main/app-ipc-handlers.ts');
  const styles = readRendererStyles();

  for (const pagePath of [
    'src/renderer/pages/InfoPage.tsx',
    'src/renderer/pages/CommunityPage.tsx',
    'src/renderer/pages/SupportPage.tsx',
    'src/renderer/pages/ReportIssuePage.tsx'
  ]) {
    const page = readText(pagePath);
    assert.match(page, /UtilityWindowFrame/);
    assert.doesNotMatch(page, /<main className=.*settings-page/);
    assert.doesNotMatch(page, /<header className="settings-header/);
  }

  assert.match(frame, /settings-header window-drag-strip utility-window-header/);
  assert.match(frame, /settings-shell.*utility-window-shell/);
  assert.match(frame, /SettingsWindowShellEffects/);
  assert.match(frame, /SettingsWindowResizeGrip/);
  assert.match(controller, /this\.infoWindow = new BrowserWindow\([\s\S]*?transparent:\s*true/);
  assert.match(controller, /this\.communityWindow = new BrowserWindow\([\s\S]*?transparent:\s*true/);
  assert.match(controller, /this\.supportWindow = new BrowserWindow\([\s\S]*?transparent:\s*true/);
  assert.match(controller, /this\.reportWindow = new BrowserWindow\([\s\S]*?transparent:\s*true/);
  assert.match(ipcHandlers, /const utilityWindows = \[/);
  assert.match(ipcHandlers, /window\.webContents === event\.sender/);
  assert.match(styles, /\.utility-window-page \.utility-window-header/);
  assert.match(styles, /\.utility-window-page \.utility-window-header[\s\S]*?flex-direction:\s*row\s*!important/);
  assert.match(styles, /\.utility-window-page \.utility-window-header \.utility-window-close[\s\S]*?align-self:\s*center\s*!important/);
  assert.match(styles, /\.companion-page \.companion-card > \.companion-primary-nav button[\s\S]*?font-size:\s*12px/);
  assert.match(styles, /\.companion-page \.companion-subtab-row button[\s\S]*?font-size:\s*11px/);
});

test('route filter labels stay centered when their selected style changes', () => {
  const controls = readText('src/renderer/RouteTabControls.tsx');
  const styles = readRendererStyles();

  assert.match(controls, /route-filter-button/);
  assert.match(controls, /route-filter-button-label/);
  assert.match(styles, /\.route-filter-button[\s\S]*?place-items:\s*center\s*!important/);
  assert.match(styles, /\.route-filter-button-label[\s\S]*?text-align:\s*center/);
});

test('hidden windows and unchanged bounds do not trigger unnecessary smoothness work', () => {
  const stateController = readText('src/main/app-state-controller.ts');
  const boundsController = readText('src/main/app-overlay-bounds-controller.ts');
  const windowController = readText('src/main/app-window-controller.ts');
  const ipcHandlers = readText('src/main/app-ipc-handlers.ts');
  const configStore = readText('src/main/services/config-store.ts');
  const main = readText('src/main/main.ts');
  const overlaySnapshotBuilder = stateController.slice(
    stateController.indexOf('export function runGetOverlaySnapshot'),
    stateController.indexOf('export function runGetUiPreferencesSnapshot')
  );

  assert.match(stateController, /function runGetOverlaySnapshot/);
  assert.doesNotMatch(overlaySnapshotBuilder, /guideEntries/);
  assert.match(stateController, /const overlayTargets = targetWindows\.filter/);
  assert.match(stateController, /const appTargets = targetWindows\.filter/);
  assert.match(main, /getOverlaySnapshot\(\)/);
  assert.match(stateController, /win\.isVisible\(\)/);
  assert.match(stateController, /!win\.webContents\.isLoading\(\)/);
  assert.match(stateController, /if \(targetWindows\.length === 0\)/);
  assert.match(windowController, /showInactive\(\);\s*this\.broadcastState\(\);/);
  assert.match(boundsController, /areOverlayBoundsEqual\(currentBounds, normalizedBounds\)/);
  assert.match(boundsController, /return this\.persistOverlayBoundsForState/);
  assert.match(boundsController, /if \(changed\) \{\s*this\.broadcastState\(\);/);
  assert.match(boundsController, /areOverlayBoundsEqual\(this\.config\.companionBounds, bounds\)/);
  assert.match(ipcHandlers, /areOverlayBoundsEqual\(currentBounds, nextBounds\)/);
  assert.match(ipcHandlers, /const changed = this\.persistOverlayBoundsForCurrentState/);
  assert.match(configStore, /JSON\.stringify\(nextConfig\) === JSON\.stringify\(this\.config\)/);
});

test('overlay renderer memoizes heavy derived view state and throttles layout IPC', () => {
  const overlay = [readText('src/renderer/pages/overlay-content.ts'), readText('src/renderer/pages/OverlayPage.tsx')].join('\n');
  const types = readText('src/shared/types.ts');

  assert.match(overlay, /useMemo/);
  assert.match(overlay, /const overlayDerived = useMemo/);
  assert.match(overlay, /getImportantOverlayLines\(snapshot, language\)/);
  assert.match(overlay, /getCurrentZoneCampaignBonuses\(snapshot\)/);
  assert.match(overlay, /getOverlayUpcomingReminders\(snapshot, language\)/);
  assert.match(overlay, /lastAdaptiveOverlayHeightRequestRef/);
  assert.match(overlay, /lastAdaptiveOverlaySuspensionSyncAtRef/);
  assert.match(overlay, /now - lastAdaptiveOverlaySuspensionSyncAtRef\.current > 500/);
  assert.match(overlay, /event:\s*'overlay-render-frequency'/);
  assert.match(types, /'overlay-render-frequency'/);
});

test('companion route tab memoizes route card derived labels outside render map', () => {
  const companion = [readText('src/renderer/pages/companion-route-model.ts'), readText('src/renderer/pages/CompanionPage.tsx')].join('\n');
  const helpers = readText('src/renderer/companion-helpers.ts');
  const routeCardModelsStart = companion.indexOf('{visibleRouteCardModels.map');
  const routeCardModelsEnd = companion.indexOf('const activeZoneLabel', routeCardModelsStart);
  const routeCardRender = companion.slice(routeCardModelsStart, routeCardModelsEnd);
  const routeActsMemoStart = companion.indexOf('const routeActs = useMemo');
  const routeActsMemoEnd = companion.indexOf('const selectedRouteAct', routeActsMemoStart);
  const routeActsMemo = companion.slice(routeActsMemoStart, routeActsMemoEnd);

  assert.notEqual(routeCardModelsStart, -1);
  assert.notEqual(routeCardModelsEnd, -1);
  assert.match(companion, /function getRouteCardModels/);
  assert.match(companion, /const routeCardModels = useMemo/);
  assert.match(companion, /const visibleRouteCardModels = useMemo/);
  assert.match(companion, /getRequiredRewardLabelsForZone\(entry\.guide, snapshot, language\)/);
  assert.doesNotMatch(routeCardRender, /getRequiredRewardLabelsForZone/);
  assert.doesNotMatch(routeCardRender, /getRouteFallbackLabels/);
  assert.doesNotMatch(routeCardRender, /getGuideView\(entry\.guide/);
  assert.match(routeCardRender, /model\.visibleRouteLabels/);
  assert.match(routeCardRender, /model\.recommendedLevelLabel/);
  assert.doesNotMatch(routeActsMemo, /currentZone\.actHint/);
  assert.doesNotMatch(routeActsMemo, /currentGuideEntry\?\.act/);
  assert.match(helpers, /const visitedZoneIds = new Set\(snapshot\.config\.visitedZones\.map/);
  assert.match(helpers, /getRouteZoneStatus\(guide, snapshot, visitedZoneIds\)/);
});

test('companion route tab keeps search and filters in helper-backed memoized flow', () => {
  const companion = [readText('src/renderer/pages/companion-route-model.ts'), readText('src/renderer/pages/CompanionPage.tsx')].join('\n');
  const routeControls = readText('src/renderer/RouteTabControls.tsx');
  const routeSearch = readText('src/renderer/route-tab-search.ts');
  const routeBonuses = readText('src/renderer/RouteCardBonuses.tsx');

  assert.match(companion, /RouteTabControls/);
  assert.match(companion, /filterRouteCards\(routeCardModels/);
  assert.match(companion, /getRouteFilterEmptyText/);
  assert.match(companion, /getRouteCampaignBonusModels\(entry\.guide, snapshot, language\)/);
  assert.doesNotMatch(companion, /const hasBonusRewards = entry\.rewardItems\.length > 0/);
  assert.match(routeControls, /getRouteFilterSummary/);
  assert.match(routeControls, /getRouteJumpDisabledReason/);
  assert.match(routeControls, /routeText\('quickJump', language\)/);
  assert.match(routeSearch, /current_zone/);
  assert.match(routeSearch, /hasBonusRewards/);
  assert.match(routeBonuses, /route-card-bonus-panel/);
  assert.match(routeBonuses, /routeBonusNotTaken/);
  assert.doesNotMatch(routeSearch, /'current_next'/);
  assert.doesNotMatch(routeSearch, /'missed',/);
  assert.doesNotMatch(routeControls, /canJumpNext|canJumpMissed|onJumpNext|onJumpMissed/);
  assert.doesNotMatch(routeControls, /routeText\('next'|routeText\('missed'/);
});

test('companion bonus manual marks keep visible source-specific feedback', () => {
  const companion = readText('src/renderer/CompanionBonuses.tsx');
  const page = readText('src/renderer/pages/CompanionPage.tsx');
  const provenance = readText('src/shared/campaign-bonus-provenance.ts');
  const translations = readText('src/i18n/translations.ts');
  const css = readText('src/renderer/styles/55-companion-bonuses-polish.css');

  assert.match(companion, /getCampaignBonusProvenanceView\(mark, language\)/);
  assert.match(companion, /className=\{`cb-provenance is-\$\{provenance\.source\}`\}/);
  assert.match(companion, /provenance\.line/);
  assert.match(provenance, /log_reward_line/);
  assert.match(translations, /Detected from reward line/);
  assert.match(css, /\.cb-provenance\.is-manual/);
  assert.match(css, /\.companion-page \.cb-dashboard \{[\s\S]*overflow: auto !important;/);
  assert.match(css, /\.cb-card-grid \{[\s\S]*grid-template-columns: repeat\(auto-fit/);
  assert.match(companion, /done && pulseIds\.includes\(bonus\.id\)/);
  assert.match(page, /setCampaignBonusDone\(id, done\)/);
  assert.match(page, /setCampaignBonusChoice\(id, value\)/);
});

test('current-zone details drawer reuses the Settings select chevron state contract', () => {
  const hub = readText('src/renderer/CurrentRunHub.tsx');
  const settingsSelect = readText('src/renderer/settings/SettingsSelect.tsx');
  const iconSystem = readText('src/renderer/styles/37-icon-system.css');
  const cohesion = readText('src/renderer/styles/36-companion-cohesion.css');

  assert.match(hub, /const \[zoneDetailsOpen, setZoneDetailsOpen\] = useState\(false\)/);
  assert.match(hub, /zone-detail-drawer settings-select\$\{zoneDetailsOpen \? ' is-open' : ''\}/);
  assert.match(hub, /onToggle=\{\(event\) => setZoneDetailsOpen\(event\.currentTarget\.open\)\}/);
  assert.match(hub, /settings-select-chevron[\s\S]*<UiIcon name="chevron-down"/);
  assert.match(settingsSelect, /settings-select-chevron[\s\S]*<UiIcon name="chevron-down"/);
  assert.match(iconSystem, /\.settings-select\.is-open \.settings-select-chevron > \.ui-icon \{[\s\S]*rotate\(180deg\)/);
  assert.doesNotMatch(hub, /zone-detail-toggle/);
  assert.doesNotMatch(cohesion, /zone-detail-toggle/);
});

test('companion theme toggle uses centered animated SVG icons at header-control height', () => {
  const header = readText('src/renderer/CompanionHeader.tsx');
  const cohesion = readText('src/renderer/styles/36-companion-cohesion.css');

  assert.match(header, /companion-theme-icon companion-theme-icon-sun/);
  assert.match(header, /companion-theme-icon companion-theme-icon-moon/);
  assert.doesNotMatch(header, /className="companion-theme-(sun|moon)"/);
  assert.match(cohesion, /Final theme switch:[\s\S]*width: 74px;[\s\S]*height: 38px;[\s\S]*grid-template-columns: repeat\(2, 36px\);/);
  assert.match(cohesion, /companion-theme-toggle\.is-dark-fantasy > \.companion-theme-toggle-indicator \{[\s\S]*translate3d\(36px, 0, 0\)/);
  assert.match(cohesion, /\.companion-theme-icon \{[\s\S]*width: 16px;[\s\S]*height: 16px;[\s\S]*transform 280ms/);
  assert.match(cohesion, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*\.companion-page \.companion-theme-icon/);
});

test('settings control uses the shared compact-friendly solid gear in both windows', () => {
  const icon = readText('src/renderer/UiIcon.tsx');
  const styles = readText('src/renderer/styles/37-icon-system.css');
  const header = readText('src/renderer/CompanionHeader.tsx');
  const overlay = readText('src/renderer/pages/OverlayPage.tsx');
  assert.match(icon, /case 'settings':[\s\S]*?<path[^>]+fill="currentColor" fillRule="evenodd" stroke="none"/);
  assert.match(header, /companion-header-icon is-settings[\s\S]*?<UiIcon name="settings"/);
  assert.match(overlay, /overlay-settings-icon-button[\s\S]*?<UiIcon name="settings" className="overlay-icon-glyph overlay-icon-glyph-settings"/);
  assert.match(styles, /\.companion-page \.settings-header button\.companion-header-icon\.is-settings \{\s*position: relative;\s*padding: 0;/);
  assert.match(styles, /\.companion-page \.settings-header button\.companion-header-icon\.is-settings > \.ui-icon \{\s*position: absolute;\s*inset: 0;\s*margin: auto;\s*width: 22px;\s*height: 22px;\s*transform: none;/);
  assert.match(styles, /svg\.overlay-icon-glyph-settings\.ui-icon \{\s*width: 18px !important;\s*height: 18px !important;/);
});

test('interactive chrome uses the shared typed SVG icon system instead of font glyphs', () => {
  const icon = readText('src/renderer/UiIcon.tsx');
  const iconSystem = readText('src/renderer/styles/37-icon-system.css');
  const stylesIndex = readText('src/renderer/styles.css');
  const header = readText('src/renderer/CompanionHeader.tsx');
  const overlay = [readText('src/renderer/pages/overlay-content.ts'), readText('src/renderer/pages/OverlayPage.tsx')].join('\n');
  const currentRun = readText('src/renderer/CurrentRunHub.tsx');
  const closeConfirm = readText('src/renderer/pages/CloseConfirmPage.tsx');
  const update = readText('src/renderer/pages/UpdatePage.tsx');
  const legacyGlyphPattern = /⚙|⋯|×|☰|▶|⏸|🔒|🔓|▴|▾|✓|○|→|◆/;

  assert.match(icon, /export type UiIconName/);
  assert.match(icon, /export function UiIcon/);
  assert.match(stylesIndex, /37-icon-system\.css/);
  assert.match(iconSystem, /\.ui-icon/);
  assert.match(iconSystem, /prefers-reduced-motion/);
  assert.match(header, /<UiIcon name="settings"/);
  assert.match(header, /<UiIcon name="more"/);
  assert.match(header, /<UiIcon name="close"/);
  assert.match(overlay, /name=\{getOverlayLockButtonIcon/);
  assert.match(overlay, /name=\{isOverlayCollapsed \? 'chevron-down' : 'chevron-up'\}/);
  assert.match(currentRun, /name=\{done \? 'check' : 'circle'\}/);

  for (const source of [header, overlay, currentRun, closeConfirm, update]) {
    assert.doesNotMatch(source, legacyGlyphPattern);
  }
});

test('timer play and pause SVGs stay centered in every overlay layout', () => {
  const overlay = [readText('src/renderer/pages/overlay-content.ts'), readText('src/renderer/pages/OverlayPage.tsx')].join('\n');
  const iconSystem = readText('src/renderer/styles/37-icon-system.css');

  assert.match(overlay, /overlay-timer-icon-control/);
  assert.match(overlay, /<UiIcon name=\{timerPrimaryIcon\} className="timer-button-icon"/);
  assert.doesNotMatch(overlay, /<span className="timer-button-glyph"/);
  assert.match(iconSystem, /\.overlay-page button\.overlay-timer-icon-control \{[\s\S]*position: relative !important;[\s\S]*place-items: center !important;[\s\S]*padding: 0 !important;/);
  assert.match(iconSystem, /\.overlay-page button\.overlay-timer-icon-control > \.timer-button-icon\.ui-icon \{[\s\S]*width: 14px !important;[\s\S]*height: 14px !important;[\s\S]*align-self: center !important;[\s\S]*justify-self: center !important;[\s\S]*transform: none !important;/);
});

test('running-timer close confirmation fits its fixed Electron window without clipping', () => {
  const main = readText('src/main/app-close-confirmation.ts');
  const page = readText('src/renderer/pages/CloseConfirmPage.tsx');
  const polish = readText('src/renderer/styles/38-close-confirm-polish.css');
  const stylesIndex = readText('src/renderer/styles.css');

  assert.match(main, /width: 540,[\s\S]*height: 320,[\s\S]*minWidth: 500,[\s\S]*minHeight: 300/);
  assert.match(page, /className="close-confirm-shell"/);
  assert.match(page, /className="button-row close-confirm-actions no-drag"/);
  assert.match(stylesIndex, /38-close-confirm-polish\.css/);
  assert.match(polish, /\.close-confirm-page \{[\s\S]*height: 100vh;[\s\S]*box-sizing: border-box;[\s\S]*overflow: hidden;/);
  assert.match(polish, /\.close-confirm-page \.close-confirm-shell \{[\s\S]*max-height: calc\(100vh - 32px\);[\s\S]*overflow: hidden;/);
  assert.match(polish, /\.close-confirm-page \.close-confirm-actions \{[\s\S]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
});

test('companion run history details button opens a stable detached detail card', () => {
  const detailPanel = readText('src/renderer/RunHistoryDetailPanel.tsx');
  const companion = [readText('src/renderer/pages/companion-route-model.ts'), readText('src/renderer/pages/CompanionPage.tsx')].join('\n');
  const translations = readText('src/i18n/translations.ts');
  const cohesion = readText('src/renderer/styles/36-companion-cohesion.css');

  assert.match(detailPanel, /const \[isDetailOpen,\s*setIsDetailOpen\] = useState\(false\)/);
  assert.match(detailPanel, /const openRunDetails = useCallback\(\(runId: string\)/);
  assert.match(detailPanel, /setSelectedRunId\(runId\);\s*setIsDetailOpen\(true\);/);
  assert.doesNotMatch(detailPanel, /setPendingRunId/);
  assert.doesNotMatch(detailPanel, /window\.setTimeout/);
  assert.doesNotMatch(detailPanel, /RunHistoryDetailLoading/);
  assert.match(detailPanel, /run-history-detail-dock/);
  assert.match(detailPanel, /RunHistoryDetailPlaceholder/);
  assert.match(detailPanel, /<RunHistoryDetailCard model=\{model\} language=\{language\} names=\{names\} \/>/);
  assert.match(detailPanel, /<RunHistoryDetailPlaceholder language=\{language\} \/>/);
  assert.doesNotMatch(detailPanel, /<Fragment/);
  assert.match(translations, /runHistoryDetailEmptyTitle/);
  assert.match(translations, /runHistoryDetailEmptyText/);
  assert.match(cohesion, /summary-history-panel \.run-history-detail-layout/);
  assert.match(cohesion, /grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(cohesion, /summary-history-panel \*,/);
  assert.doesNotMatch(cohesion, /run-history-detail-dock \{\s*position: sticky/);
  assert.match(detailPanel, /detailModelCacheRef/);
  assert.match(detailPanel, /getDetailModelCacheKey\(historySignature, selectedRunId\)/);
  assert.match(detailPanel, /previous\.historySignature === next\.historySignature/);
  assert.match(detailPanel, /previous\.onRestore === next\.onRestore/);
  assert.match(detailPanel, /previous\.onDelete === next\.onDelete/);
  assert.match(detailPanel, /export const RunHistoryDetailPanel = memo\(RunHistoryDetailPanelInner, areRunHistoryDetailPanelPropsEqual\)/);
  assert.doesNotMatch(detailPanel, /getRunHistorySignature\(previous\.history\)/);
  assert.match(companion, /stableRunHistoryRef/);
  assert.match(companion, /const runHistorySignature = useMemo\(\s*\(\) => getRunHistorySignature\(rawRunHistory\),/);
  assert.match(companion, /historySignature=\{runHistorySignature\}/);
  assert.match(companion, /const restoreSavedRun = useCallback/);
  assert.match(companion, /const deleteSavedRun = useCallback/);

  const snapshotLoadingGuardIndex = companion.indexOf('if (!snapshot) {');
  assert.notEqual(snapshotLoadingGuardIndex, -1);
  const afterSnapshotLoadingGuard = companion.slice(snapshotLoadingGuardIndex);
  assert.doesNotMatch(
    afterSnapshotLoadingGuard,
    /\buse(?:State|Effect|Memo|Ref|Callback|Reducer|LayoutEffect)\s*\(/,
    'CompanionPage hooks must stay before the snapshot loading guard to preserve hook order'
  );
});

test('default motion avoids continuous compositor-heavy ambient animations', () => {
  const fxControls = readText('src/renderer/styles/28-fx-controls-debug.css');
  const modeTransitions = readText('src/renderer/styles/32-overlay-mode-transitions.css');
  const modeStability = readText('src/renderer/styles/39-overlay-mode-stability.css');

  assert.match(fxControls, /\.overlay-page\.fx-normal:not\(\.overlay-page-timer-only\):not\(\.is-overlay-collapsed\) \.overlay-shell/);
  assert.match(fxControls, /poe2-panel-enter var\(--motion-medium, 180ms\)/);
  assert.match(fxControls, /\.companion-page\.fx-normal \.route-overview-card\.status-current:not\(\.is-focus-flash\)/);
  assert.match(fxControls, /\.companion-page\.fx-subtle \.bonuses-tab-layout \.bonus-row\.is-pending/);
  assert.doesNotMatch(modeTransitions, /@keyframes|will-change:|is-overlay-mode-transitioning/);
  assert.match(modeStability, /\.overlay-page \.overlay-shell,[\s\S]*\.overlay-page \.overlay-main-compact \{[\s\S]*animation: none !important;/);
  assert.match(modeStability, /\.overlay-page \.overlay-shell::after,[\s\S]*animation: none !important;/);
});

test('overlay local frame effects preserve intensity, motion preference and setup status alignment', () => {
  const frames = readText('src/renderer/styles/49-overlay-preview-width-border.css');
  const setup = readText('src/renderer/styles/36-companion-cohesion.css');
  assert.match(frames, /@media \(prefers-reduced-motion: no-preference\)/);
  assert.match(frames, /:is\(\.fx-subtle, \.fx-normal, \.fx-rich\)/);
  assert.match(frames, /\.theme-dark-fantasy\.overlay-page[^\n]+\.overlay-shell::before/);
  assert.match(frames, /\.overlay-guidance-stack \.hud-block::after \{\s*display: block !important;/);
  assert.match(frames, /animation: poe2-overlay-local-edge-glow var\(--overlay-local-card-duration\)/);
  assert.match(frames, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*\.overlay-shell::before \{\s*animation: none !important;/);
  assert.match(setup, /\.overlay-setup-ready-list > div \{\s*display: grid;\s*grid-template-columns: 20px minmax\(0, 1fr\);/);
  assert.match(setup, /\.overlay-setup-ready-list > div > \.ui-icon \{[^}]*margin: 0;[^}]*justify-self: center;/);
});

test('overlay mode changes use one latest-layout resize without transition-shell flashes', () => {
  const overlay = [readText('src/renderer/pages/overlay-content.ts'), readText('src/renderer/pages/OverlayPage.tsx')].join('\n');

  assert.match(overlay, /scheduleAdaptiveOverlayHeightRef\.current = scheduleAdaptiveOverlayHeight/);
  assert.match(overlay, /window\.setTimeout\(\(\) => \{[\s\S]*scheduleAdaptiveOverlayHeightRef\.current\?\.\(\{ force: true, allowBelowMinimum \}\);[\s\S]*\}, 48\)/);
  assert.match(overlay, /generation === overlayModeTransitionGenerationRef\.current\) scheduleOverlayModeSettledResize\(allowBelowMinimum\)/);
  assert.doesNotMatch(overlay, /setOverlayModeTransition|OVERLAY_MODE_ENTER_MS|overlayModeTransitionClass/);
  assert.doesNotMatch(overlay, /setTimeout\(forceResize, (?:90|240)\)/);
});

test('overlay supports full left-click drag with an icon-only lock toggle', () => {
  const overlay = [readText('src/renderer/pages/overlay-content.ts'), readText('src/renderer/pages/OverlayPage.tsx')].join('\n');
  const drag = readText('src/shared/overlay-drag.ts');
  const preload = readText('src/main/preload.ts');
  const styles = readRendererStyles();
  const types = readText('src/shared/types.ts');
  const lock = readText('src/renderer/overlay-lock.ts');

  assert.match(overlay, /getOverlayBounds/);
  assert.match(overlay, /setOverlayPosition/);
  assert.match(overlay, /startMouseScreenX/);
  assert.match(overlay, /startWindowX/);
  assert.match(overlay, /latestMouseScreenX - state\.startMouseScreenX/);
  assert.match(overlay, /latestMouseScreenY - state\.startMouseScreenY/);
  assert.match(overlay, /shouldStartOverlayDrag/);
  assert.match(overlay, /overlayMovementLockedRef\.current/);
  assert.match(preload, /getOverlayBounds/);
  assert.match(preload, /setOverlayPosition/);
  assert.match(types, /getOverlayBounds/);
  assert.match(types, /setOverlayPosition/);
  assert.doesNotMatch(overlay, /clientX/);
  assert.doesNotMatch(overlay, /clientY/);
  assert.doesNotMatch(overlay, /outerWidth/);
  assert.doesNotMatch(overlay, /outerHeight/);
  assert.match(drag, /button !== 0/);
  assert.match(drag, /button/);
  assert.match(drag, /resize-grip/);
  assert.doesNotMatch(drag, /window-drag-strip/);
  assert.match(overlay, /window-drag-strip/);
  assert.doesNotMatch(overlay, /Зажми ЛКМ в любой свободной части оверлея/);
  assert.doesNotMatch(overlay, /Оверлей закреплён/);
  assert.match(overlay, /overlay-lock-icon-button/);
  assert.match(overlay, /getOverlayLockButtonIcon/);
  assert.match(overlay, /toggleOverlayMovementLock/);
  assert.match(overlay, /getResizeGripClassName/);
  assert.match(lock, /'unlock'/);
  assert.match(lock, /'lock'/);
  assert.match(styles, /overlay-lock-icon-button/);
  assert.match(styles, /resize-grip\.is-disabled/);
  assert.doesNotMatch(overlay, /unlockDragGuardActiveRef/);
  assert.doesNotMatch(overlay, /getWindowDragStripClassName/);
});



test('overlay drag suspends adaptive auto-resize to avoid high-DPI window growth', () => {
  const overlay = [readText('src/renderer/pages/overlay-content.ts'), readText('src/renderer/pages/OverlayPage.tsx')].join('\n');
  const main = readMainProcessSource();
  const preload = readText('src/main/preload.ts');
  const types = readText('src/shared/types.ts');

  assert.match(overlay, /suspendAdaptiveOverlayHeight/);
  assert.match(overlay, /isAdaptiveOverlayHeightSuspended/);
  assert.match(overlay, /setOverlayAutoResizeSuspended/);
  assert.match(overlay, /setOverlayDragActive/);
  assert.match(main, /app:set-overlay-auto-resize-suspended/);
  assert.match(main, /app:set-overlay-drag-active/);
  assert.match(main, /overlayAutoResizeSuspendedUntil/);
  assert.match(preload, /setOverlayAutoResizeSuspended/);
  assert.match(preload, /setOverlayDragActive/);
  assert.match(types, /setOverlayAutoResizeSuspended/);
  assert.match(types, /setOverlayDragActive/);
});

test('main overlay no longer shows old F9/F10 hint text', () => {
  const overlay = [readText('src/renderer/pages/overlay-content.ts'), readText('src/renderer/pages/OverlayPage.tsx')].join('\n');
  assert.doesNotMatch(overlay, /РџРѕРґСЂРѕР±РЅРѕСЃС‚Рё:\s*F9\s*В·\s*F10 СЃРІРµСЂРЅСѓС‚СЊ/);
  assert.doesNotMatch(overlay, /F10 СЃРІРµСЂРЅСѓС‚СЊ/);
});

test('unknown/no-guide zones keep act context available for act timer display', () => {
  const main = readMainProcessSource();
  const overlay = [readText('src/renderer/pages/overlay-content.ts'), readText('src/renderer/pages/OverlayPage.tsx')].join('\n');
  assert.match(main, /inferActHintFromInternalAreaId/);
  assert.match(main, /lastGameplayAct/);
  assert.match(overlay, /currentZone\.actHint/);
  assert.match(overlay, /lastGameplayAct/);
});

test('Act 1 route map keeps every marker decoration on one fixed anchor', () => {
  const component = readText('src/renderer/ActRouteMap.tsx');
  const atlasStyles = readText('src/renderer/styles/50-act-route-atlas.css');
  const clickFeedbackStyles = readText('src/renderer/styles/33-click-feedback.css');
  const renderer = readText('src/renderer/main.tsx');

  assert.match(component, /data-click-feedback="off"/);
  assert.match(component, /bonusDone = bonusCount > 0 && zone\.bonusRewards\.every\(\(bonus\) => bonus\.done\)/);
  assert.match(component, /point\[0\] > 70 && 'edge-right'/);
  assert.match(component, /point\[1\] < 22 && 'edge-top'/);
  assert.match(atlasStyles, /\.route-polish-layout\.is-map-view \{[\s\S]*?grid-template-rows:\s*auto auto auto !important;[\s\S]*?overflow-x:\s*hidden !important;[\s\S]*?overflow-y:\s*auto !important;/);
  assert.match(atlasStyles, /\.act-atlas-node \{[\s\S]*?width:\s*38px;[\s\S]*?height:\s*38px;[\s\S]*?min-width:\s*0;/);
  assert.match(atlasStyles, /\.act-atlas-node \{[\s\S]*?transform:\s*translate\(-50%, -50%\);/);
  assert.match(atlasStyles, /\.act-atlas-node-ring::after \{[\s\S]*?position:\s*absolute;[\s\S]*?inset:\s*-8px;[\s\S]*?border-radius:\s*999px;/);
  assert.match(atlasStyles, /\.act-atlas-node-caption \{[\s\S]*?position:\s*absolute;/);
  assert.match(atlasStyles, /\.act-atlas-bonus \{[\s\S]*?position:\s*absolute;/);
  assert.match(atlasStyles, /\.act-atlas-node\.edge-right \.act-atlas-bonus \{[\s\S]*?right:\s*calc\(50% \+ 10px\);/);
  assert.match(atlasStyles, /\.act-atlas-scroll \{[\s\S]*?max-width:\s*100%;[\s\S]*?overflow:\s*hidden;/);
  assert.match(atlasStyles, /\.act-atlas-info \{[\s\S]*?height:\s*0;[\s\S]*?min-height:\s*100%; max-height:\s*100%;/);
  assert.match(atlasStyles, /@media \(max-width:\s*970px\)[\s\S]*?\.act-atlas-layout \{[\s\S]*?display:\s*flex;[\s\S]*?flex-direction:\s*column;[\s\S]*?overflow:\s*visible;/);
  assert.match(atlasStyles, /@media \(max-width:\s*970px\)[\s\S]*?\.act-atlas-info \{[\s\S]*?width:\s*100%;[\s\S]*?max-height:\s*520px;/);
  assert.match(clickFeedbackStyles, /button:not\(\[data-click-feedback='off'\]\)/);
  assert.match(renderer, /button:not\(\[data-click-feedback="off"\]\)/);
});

test('Companion browser preview skips Electron-only reset subscriptions', () => {
  const companion = [readText('src/renderer/pages/companion-route-model.ts'), readText('src/renderer/pages/CompanionPage.tsx')].join('\n');

  assert.match(companion, /const api = window\.poe2Overlay;/);
  assert.match(companion, /typeof api\.onRunResetConfirmationRequested !== 'function'/);
});

test('retired route atlas is removed and actual Act 5–6 maps remain supported', () => {
  const map = readText('src/renderer/ActRouteMap.tsx');
  const companion = readText('src/renderer/pages/CompanionPage.tsx');
  assert.doesNotMatch(map + companion, /InterludeAtlas|interlude-atlas-data|hasConfirmedInterludeBranch/);
  assert.match(map, /buildReleaseActPositions/);
  assert.match(companion, /<ActRouteMap/);
});


test('overlay frame rotates a static texture without entering adaptive layout or changing FX settings', () => {
  const frames = readText('src/renderer/styles/49-overlay-preview-width-border.css');
  const overlay = readText('src/renderer/pages/OverlayPage.tsx');
  assert.equal((overlay.match(/className="overlay-orbit-layer" aria-hidden="true"/g) ?? []).length, 4);
  assert.match(overlay, /child\.classList\.contains\('overlay-orbit-layer'\)/);
  assert.match(frames, /@supports \(container-type: size\) and \(width: 1cqh\)/);
  assert.match(frames, /\.overlay-hud > \.overlay-orbit-layer \{\s*display: none;/);
  assert.match(frames, /animation: poe2-ambient-edge-orbit-composited var\(--overlay-local-orbit-duration\) linear infinite;/);
  assert.match(frames, /@keyframes poe2-ambient-edge-orbit-composited \{\s*from \{ transform: rotate\(0deg\); \}\s*to \{ transform: rotate\(360deg\); \}/);
  assert.match(frames, /width: calc\(var\(--orbit-diameter\) \/ 2\);/);
  assert.match(frames, /height: calc\(var\(--orbit-diameter\) \* 0\.54\);/);
  assert.match(frames, /height: calc\(var\(--orbit-diameter\) \* 0\.68\);/);
  assert.match(frames, /background-size: var\(--orbit-diameter\) var\(--orbit-diameter\);/);
  assert.match(frames, /transform-origin: 0 calc\(var\(--orbit-diameter\) \/ 2\);/);
  assert.match(frames, /mask-composite: exclude;/);
  assert.match(frames, /pointer-events: none;/);
  assert.match(frames, /--overlay-local-orbit-duration: 12s;/);
  assert.match(frames, /--overlay-local-orbit-duration: 8\.8s;/);
  assert.match(frames, /--overlay-local-orbit-duration: 6\.2s;/);
});
