import test from 'node:test';
import assert from 'node:assert/strict';
import { installElectronMock } from './helpers/electron-mock';
import { readText } from './helpers/loadJson';

installElectronMock();
const { AutoUpdateService } = require('../src/main/services/auto-update-service') as typeof import('../src/main/services/auto-update-service');
const { autoUpdater } = require('electron-updater') as typeof import('electron-updater');

async function withMockCheck<T>(version: string | null, run: (service: InstanceType<typeof AutoUpdateService>) => Promise<T>): Promise<T> {
  const previousFetch = globalThis.fetch;
  const previousCheck = autoUpdater.checkForUpdates;
  autoUpdater.checkForUpdates = async () => null;
  globalThis.fetch = async () => {
    if (version === null) throw new Error('offline');
    return new Response(JSON.stringify({
      tag_name: version,
      name: 'Test release',
      assets: [{ name: 'Test-Setup.exe', browser_download_url: 'https://github.com/example/test.exe' }]
    }), { status: 200 });
  };
  try {
    return await run(new AutoUpdateService());
  } finally {
    globalThis.fetch = previousFetch;
    autoUpdater.checkForUpdates = previousCheck;
  }
}

test('skipped native update check falls back to GitHub and publishes a terminal status', async () => {
  await withMockCheck('0.2.3', async service => {
    const statuses: string[] = [];
    service.onStateChanged(state => statuses.push(state.status));
    const result = await service.checkForUpdates();
    assert.equal(result.status, 'not_available');
    assert.equal(result.latestVersion, '0.2.3');
    assert.deepEqual(statuses, ['checking', 'not_available']);
  });
});

test('skipped native check detects a newer release without offering native download', async () => {
  await withMockCheck('0.9.0', async service => {
    const result = await service.checkForUpdates();
    assert.equal(result.status, 'error');
    assert.equal(result.latestVersion, '0.9.0');
    assert.ok(result.errorMessage);
  });
});

test('offline fallback returns an error rather than leaving the check in progress', async () => {
  await withMockCheck(null, async service => {
    const result = await service.checkForUpdates();
    assert.equal(result.status, 'error');
    assert.ok(result.errorMessage);
  });
});

test('settings uses service checking status and handles rejected IPC checks', () => {
  const source = readText('src/renderer/pages/SettingsPage.tsx');
  assert.match(source, /const isUpdateChecking = isCheckingUpdates \|\| autoUpdateStatus === 'checking'/);
  assert.match(source, /const updateStatusText = isUpdateChecking/);
  assert.match(source, /disabled=\{isUpdateChecking \|\| autoUpdateStatus === 'downloading'\}/);
  assert.match(source, /const checkForUpdates = async \(\) => \{[\s\S]*?catch \{\s*setAutoUpdateState\(\{\s*status: 'error'/);
});

const { runRunStartupUpdateCheck } = require('../src/main/app-update-controller') as typeof import('../src/main/app-update-controller');

test('startup opens the verified manual fallback without making a second GitHub request', async () => {
  await withMockCheck('0.9.0', async service => {
    const opened: unknown[] = [];
    const fake = {
      isQuitting: false, isAutoUpdateCheckInFlight: false,
      autoUpdateService: service,
      openUpdateWindow: (info: unknown) => opened.push(info),
      checkForUpdates: async () => { throw new Error('unexpected duplicate check'); }
    };
    await runRunStartupUpdateCheck.call(fake);
    assert.equal(opened.length, 1);
    const state = service.getState();
    assert.equal(state.status, 'error');
    assert.equal((opened[0] as { latestVersion: string }).latestVersion, '0.9.0');
    assert.deepEqual(opened[0], state.manualUpdateInfo);
    assert.equal(fake.isAutoUpdateCheckInFlight, false);
  });
});

test('startup does not open a window if shutdown begins during an update check', async () => {
  let finish!: (state: { status: string }) => void;
  let opened = 0;
  const fake = {
    isQuitting: false, isAutoUpdateCheckInFlight: false,
    autoUpdateService: { checkForUpdates: () => new Promise<{ status: string }>(resolve => { finish = resolve; }) },
    openUpdateWindow: () => { opened++; }
  };
  const pending = runRunStartupUpdateCheck.call(fake);
  fake.isQuitting = true;
  finish({ status: 'available' });
  await pending;
  assert.equal(opened, 0);
  assert.equal(fake.isAutoUpdateCheckInFlight, false);
});

test('manual fallback metadata is cleared by a later successful check', async () => {
  await withMockCheck('0.9.0', async service => {
    const first = await service.checkForUpdates();
    assert.equal(first.manualUpdateInfo?.latestVersion, '0.9.0');
    assert.ok(first.manualUpdateInfo?.downloadUrl);
    first.manualUpdateInfo!.latestVersion = 'mutated';
    assert.equal(service.getState().manualUpdateInfo?.latestVersion, '0.9.0');
    globalThis.fetch = async () => new Response(JSON.stringify({ tag_name: '0.2.3', assets: [] }));
    const second = await service.checkForUpdates();
    assert.equal(second.status, 'not_available');
    assert.equal(second.manualUpdateInfo, undefined);
  });
});

test('both update views subscribe before loading initial state and recovery link stays available', () => {
  const settings = readText('src/renderer/pages/SettingsPage.tsx');
  const update = readText('src/renderer/pages/UpdatePage.tsx');
  for (const source of [settings, update]) {
    assert.match(source, /subscribeWithInitialState<AutoUpdateState>\(/);
  }
  assert.match(update, /const releasePageUrl = manualUpdateInfo\?\.releaseUrl \?\? PROJECT_RELEASES_URL/);
  assert.match(update, /autoUpdateState\?\.status === 'error'/);
  assert.match(update, /if \(await window\.poe2Overlay\.openUpdateDownload\(manualUpdateInfo\.downloadUrl\)\) \{/);
});
