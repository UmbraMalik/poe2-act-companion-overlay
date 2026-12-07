import test from 'node:test';
import { getCampaignBonuses } from './helpers/bonusTestUtils';
import { createTestAppInstance } from './helpers/zoneTestUtils';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import type { Socket } from 'node:net';
import { DEFAULT_CONFIG, DEFAULT_RUN_TIMER } from '../src/shared/defaults';
import { buildDiscordActivity, DEFAULT_DISCORD_PRESENCE, DISCORD_APPLICATION_ID, DISCORD_IMAGE_KEY, DISCORD_RELEASE_URL, normalizeDiscordPresence } from '../src/shared/discord-presence';
import { DiscordFrameDecoder, DiscordPresenceService, encodeDiscordFrame } from '../src/main/services/discord-presence-service';
import type { AppConfig, CurrentZoneState, CampaignBonusDefinition } from '../src/shared/types';
import { normalizeAppConfig } from '../src/main/services/config-store';
import { getSettingsSearchResult } from '../src/renderer/settings-search';

const guide = { act: 3, zone_en: 'The Lost City', zone_ru: 'Затерянный город' } as CurrentZoneState['guide'];
const zone: CurrentZoneState = { guide, actHint: 3, sceneKind: 'gameplay', rawZoneName: 'private raw log' };
const config: AppConfig = { ...DEFAULT_CONFIG, appLanguage: 'en', currentLevel: 34,
  discordPresence: { ...DEFAULT_DISCORD_PRESENCE, enabled: true },
  runTimer: { ...DEFAULT_RUN_TIMER, status: 'running', resumedAt: 1700000000000, elapsedMs: 120000 },
  campaignBonusProgress: { one: { state: 'done', timestamp: '2026-01-01', detectedBy: 'manual', logLine: 'private' } } };
const bonuses = [{ id: 'one', act: 3 }, { id: 'two', act: 3 }, { id: 'new', act: 5, campaignProfiles: ['release-1.0'] }] as CampaignBonusDefinition[];

test('Rich Presence defaults to enabled; explicit opt-out and partial settings are preserved', () => {
  assert.equal(DEFAULT_CONFIG.discordPresence.enabled, true);
  assert.equal(normalizeAppConfig({}).discordPresence.enabled, true);
  assert.equal(normalizeAppConfig({ discordPresence: { enabled: 'true' } } as never).discordPresence.enabled, true);
  assert.equal(normalizeAppConfig({ discordPresence: { ...DEFAULT_DISCORD_PRESENCE, enabled: false } }).discordPresence.enabled, false);
  assert.equal(normalizeDiscordPresence({ showLevel: false }, { ...DEFAULT_DISCORD_PRESENCE, enabled: false }).enabled, false);
  assert.deepEqual(normalizeDiscordPresence({ showLevel: false, enabled: 1 }, config.discordPresence), { ...config.discordPresence, showLevel: false });
});
test('activity uses actual campaign profile, correct timer anchor and official configured assets', () => {
  const activity = buildDiscordActivity(config, zone, 'log', bonuses)!;
  assert.equal(activity.details, 'Act 3 — The Lost City');
  assert.equal(activity.state, 'Level 34 · Bonuses 1/2');
  assert.deepEqual(activity.timestamps, { start: 1699999880 });
  assert.equal(activity.assets.large_image, DISCORD_IMAGE_KEY);
  assert.equal(activity.buttons?.[0].url, DISCORD_RELEASE_URL);
  assert.doesNotMatch(JSON.stringify(activity), /private/);
});
test('privacy controls, simulation and disabled states', () => {
  assert.equal(buildDiscordActivity({ ...config, discordPresence: { ...DEFAULT_DISCORD_PRESENCE, enabled: false } }, zone, 'log', bonuses), null);
  assert.equal(buildDiscordActivity(config, zone, 'simulation', bonuses), null);
  const hidden = buildDiscordActivity({ ...config, discordPresence: { enabled: true, showLocation: false, showLevel: false, showBonuses: false, showTimer: false, showDownload: false, showCompletion: false } }, zone, 'log', bonuses)!;
  assert.equal(hidden.details, 'Campaign progression');
  assert.equal(hidden.state, undefined);
  assert.equal(hidden.timestamps, undefined);
  assert.equal(hidden.buttons, undefined);
});
test('paused timer is frozen; manual finish is not a campaign completion; RU supported', () => {
  const paused = buildDiscordActivity({ ...config, appLanguage: 'ru', runTimer: { ...config.runTimer, status: 'paused' } }, zone, 'log', bonuses)!;
  assert.equal(paused.details, 'Забег на паузе');
  assert.equal(paused.timestamps, undefined);
  assert.match(paused.state!, /02:00$/);
  assert.equal(buildDiscordActivity({ ...config, runTimer: { ...config.runTimer, status: 'finished', finishReason: 'manual' } }, zone, 'log', bonuses)?.details, 'Run ended');
  assert.equal(buildDiscordActivity({ ...config, runTimer: { ...config.runTimer, status: 'finished', finishReason: 'endgame_t15' } }, zone, 'log', bonuses)?.details, 'Run completed · T15');
  assert.equal(buildDiscordActivity(config, { ...zone, guide: null, actHint: 6 }, 'log', bonuses)?.details, 'Endgame');
});
test('Discord settings discoverable in both languages', () => {
  for (const query of ['discord', 'дискорд']) assert.equal(getSettingsSearchResult(query).visibleSectionIds.has('settings-discord'), true);
});
test('IPC decoder handles split and combined frames and rejects oversized messages', () => {
  const decoder = new DiscordFrameDecoder();
  const packet = encodeDiscordFrame(1, { evt: 'READY' });
  assert.deepEqual(decoder.push(packet.subarray(0, 5)), []);
  assert.equal(decoder.push(Buffer.concat([packet.subarray(5), packet])).length, 2);
  const bad = Buffer.alloc(8); bad.writeUInt32LE(0xffffffff, 4);
  assert.throws(() => decoder.push(bad), /Invalid Discord IPC frame/);
});
class FakeSocket extends EventEmitter {
  destroyed = false; writable = true; written: Buffer[] = [];
  write(data: Buffer) { this.written.push(data); return true; }
  end(data: Buffer) { this.written.push(data); this.destroy(); return this; }
  destroy() { this.destroyed = true; this.emit('close'); return this; }
}
const decode = (data: Buffer) => new DiscordFrameDecoder().push(data)[0].payload as Record<string, any>;

test('IPC handshake, READY, acknowledgement, deduplication and clear on disable', () => {
  const socket = new FakeSocket(); const statuses: string[] = []; let count = 0;
  const service = new DiscordPresenceService(() => buildDiscordActivity(config, zone, 'log', bonuses), s => statuses.push(s), path => {
    count++; assert.equal(path, '\\\\?\\pipe\\discord-ipc-0'); return socket as unknown as Socket;
  }, 'win32');
  try {
    service.setEnabled(false); assert.equal(count, 0);
    service.setEnabled(true); service.setEnabled(true); assert.equal(count, 1);
    socket.emit('connect');
    assert.deepEqual(decode(socket.written[0]), { v: 1, client_id: DISCORD_APPLICATION_ID });
    socket.emit('data', encodeDiscordFrame(1, { cmd: 'DISPATCH', evt: 'READY' }));
    const message = decode(socket.written[1]);
    assert.equal(message.cmd, 'SET_ACTIVITY'); assert.equal(message.args.activity.details, 'Act 3 — The Lost City');
    assert.equal(statuses[statuses.length - 1], 'connecting');
    socket.emit('data', encodeDiscordFrame(1, { cmd: 'SET_ACTIVITY', nonce: message.nonce, evt: null }));
    assert.equal(statuses[statuses.length - 1], 'connected');
    // Invoke the scheduled tick with the write gate open, no wall-clock wait.
    const internals = service as unknown as { lastWriteAt: number; tick(): void };
    internals.lastWriteAt = 0; internals.tick(); assert.equal(socket.written.length, 2);
    service.setEnabled(false);
    assert.equal(decode(socket.written[2]).args.activity, null);
    assert.equal(statuses[statuses.length - 1], 'disabled');
  } finally { service.stop(); }
});
test('missing first pipe scans next, disconnect retries without crashing', () => {
  const sockets: FakeSocket[] = []; const statuses: string[] = [];
  const service = new DiscordPresenceService(() => null, s => statuses.push(s), () => {
    const socket = new FakeSocket(); sockets.push(socket); return socket as unknown as Socket;
  }, 'win32');
  try {
    service.setEnabled(true); sockets[0].emit('error', new Error('ENOENT')); assert.equal(sockets.length, 2);
    sockets[1].emit('connect'); sockets[1].emit('data', encodeDiscordFrame(1, { cmd: 'DISPATCH', evt: 'READY' }));
    sockets[1].emit('close'); assert.equal(statuses[statuses.length - 1], 'waiting');
    const internal = service as unknown as { nextAttempt: number; tick(): void }; internal.nextAttempt = 0; internal.tick();
    assert.equal(sockets.length, 3);
  } finally { service.stop(); }
});

test('standalone Node regression app never enables real Discord IPC', () => {
  assert.equal(process.versions.electron, undefined);
  const app = createTestAppInstance();
  const service = (app as unknown as { discordPresence: DiscordPresenceService }).discordPresence;
  let calls = 0;
  const original = service.setEnabled;
  service.setEnabled = () => { calls++; };
  try {
    app.broadcastState();
    assert.equal(calls, 0);
  } finally {
    service.setEnabled = original;
    service.stop();
    app.clearBroadcastTimer();
  }
});


test('release Discord presence uses the restored 32-reward total', () => {
  const actual = getCampaignBonuses();
  const previewId = actual.find(b => b.releaseActs56Preview)!.id;
  const activity = buildDiscordActivity({ ...config, campaignProfile: 'release-1.0', campaignBonusProgress: { [previewId]: config.campaignBonusProgress.one } }, zone, 'log', actual)!;
  assert.equal(activity.state, 'Level 34 · Bonuses 1/32');
});
