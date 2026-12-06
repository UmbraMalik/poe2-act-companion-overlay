import test from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createTestAppInstance } from './helpers/zoneTestUtils';
import { isComparableSavedRun } from '../src/shared/run-completion';

interface Step { label: string; lines: string[]; expected: { guideId?: string; level?: number; bonusId?: string; unknown?: boolean; finished?: boolean } }
const { buildScenario, encodeStep, parseArgs } = require(join(process.cwd(), 'scripts/campaign-simulator.cjs')) as {
  buildScenario(options: { profile: string; language: string; chaos?: boolean }): Step[];
  encodeStep(step: Step, index: number): string;
  parseArgs(args: string[]): unknown;
};

for (const profile of ['legacy-0.5', 'release-1.0']) for (const language of ['ru', 'en']) {
  test(`campaign replay through actual LogWatcher and Main Process: ${profile}/${language}`, async () => {
    const app: any = createTestAppInstance();
    const dir = mkdtempSync(join(tmpdir(), 'poe-sim-test-'));
    const path = join(dir, 'Client.txt');
    writeFileSync(path, '');
    const realNow = Date.now;
    let now = Date.UTC(2026, 0, 1);
    try {
      Date.now = () => now;
      app.config = app.configStore.update({ campaignProfile: profile });
      app.loadGuide();
      await app.logWatcher.start(path, { skipBootstrap: true });
      const steps = buildScenario({ profile, language, chaos: true });
      const expectedBonuses = new Set<string>();
      let startedAt = 0;
      let pausedMs = 0;
      for (const [index, step] of steps.entries()) {
        now += 1000;
        appendFileSync(path, encodeStep(step, index));
        await app.logWatcher.checkNow();
        const { expected } = step;
        if (expected.guideId) assert.equal(app.currentZone.guide?.id, expected.guideId, step.label);
        if (expected.level) assert.equal(app.config.currentLevel, expected.level, step.label);
        if (expected.unknown) assert.equal(app.currentZone.guide, null, step.label);
        if (expected.bonusId) {
          expectedBonuses.add(expected.bonusId);
          assert.equal(app.config.campaignBonusProgress[expected.bonusId]?.state, 'done', step.label);
          assert.deepEqual(Object.keys(app.config.campaignBonusProgress).filter(id => app.config.campaignBonusProgress[id].state === 'done').sort(), [...expectedBonuses].sort(), step.label);
        }
        if (step.label === 'a0_riverbank_miller') { app.startRunTimerNow(); startedAt = now; }
        if (startedAt && !expected.finished) assert.equal(app.config.runTimer.status, 'running', step.label);
        if (step.label === 'a1_grelwood') {
          app.pauseRunTimer();
          const elapsed = app.getRunTimerDisplayElapsedMs(now);
          now += 5000; pausedMs += 5000;
          assert.equal(app.getRunTimerDisplayElapsedMs(now), elapsed);
          app.resumeRunTimer();
        }
      }
      assert.equal(app.pendingNewRun, null);
      if (profile === 'legacy-0.5') {
        assert.equal(app.config.runTimer.status, 'finished');
        assert.equal(app.config.runTimer.elapsedMs, now - startedAt - pausedMs);
        assert.deepEqual(app.config.runTimer.actSplits.map((s: any) => s.act), [1, 2, 3, 4, 5, 6]);
        assert.equal(app.config.runHistory.length, 1);
        assert.equal(isComparableSavedRun(app.config.runHistory[0]), true);
      } else {
        assert.equal(app.config.runTimer.status, 'running');
        assert.deepEqual(app.config.runTimer.actSplits.map((s: any) => s.act), [1, 2, 3]);
        assert.equal(app.config.runHistory.length, 0);
        assert.ok(steps.every(step => !step.label.startsWith('interlude_')));
      }
      const persisted = app.configStore.load();
      assert.deepEqual(persisted.runTimer, app.config.runTimer);
      assert.deepEqual(persisted.campaignBonusProgress, app.config.campaignBonusProgress);
      assert.deepEqual(persisted.runHistory, app.config.runHistory);
      if (profile === 'legacy-0.5') {
        const saved = app.config.runHistory[0];
        now += 1000;
        app.restoreSavedRun(saved.id);
        assert.equal(app.config.runTimer.status, 'paused');
        assert.equal(app.config.runTimer.elapsedMs, saved.totalElapsedMs);
        assert.deepEqual(app.config.campaignBonusProgress, saved.progress.campaignBonusProgress);
      }
    } finally {
      Date.now = realNow;
      app.prepareForQuit();
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

test('simulator accepts only bounded options and never accepts output paths', () => {
  for (const args of [['--output=C:/Games/Client.txt'], ['--interval-ms=-1'], ['--wait-ms=999999999'], ['--profile=bogus'], ['--lang=xx']]) assert.throws(() => parseArgs(args));
  assert.doesNotThrow(() => parseArgs(['--lang=en', '--profile=release-1.0', '--chaos', '--interval-ms=0', '--wait-ms=0']));
});

for (const response of [0, 1]) {
  test(`live second character confirmation through file watcher: ${response === 0 ? 'archive and reset' : 'keep current run'}`, async () => {
    const app: any = createTestAppInstance();
    const dir = mkdtempSync(join(tmpdir(), 'poe-sim-new-run-'));
    const path = join(dir, 'Client.txt');
    writeFileSync(path, '');
    let prompts = 0;
    let resolvePrompt: ((value: { response: number }) => void) | undefined;
    app.showNewRunConfirmation = () => {
      prompts++;
      return new Promise<{ response: number }>(resolve => { resolvePrompt = resolve; });
    };
    try {
      await app.logWatcher.start(path, { skipBootstrap: true });
      const steps = buildScenario({ profile: 'legacy-0.5', language: 'ru' });
      const rewardIndex = steps.findIndex(step => step.expected.bonusId === 'act1_freythorn_king_mists_spirit');
      for (let i = 0; i <= rewardIndex; i++) {
        appendFileSync(path, encodeStep(steps[i], i));
        await app.logWatcher.checkNow();
        if (steps[i].label === 'a0_riverbank_miller') app.startRunTimerNow();
      }
      const oldLevel = app.config.currentLevel;
      const oldStartedAt = app.config.runTimer.startedAt;
      assert.equal(app.config.campaignBonusProgress.act1_freythorn_king_mists_spirit?.state, 'done');
      // A second real login+Riverbank sequence, then a buffered level-up.
      appendFileSync(path, encodeStep(steps[0], rewardIndex + 1) + encodeStep(steps[1], rewardIndex + 2));
      await app.logWatcher.checkNow();
      assert.equal(prompts, 1);
      assert.ok(resolvePrompt);
      assert.equal(app.config.currentLevel, oldLevel);
      resolvePrompt({ response });
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(app.pendingNewRun, null);
      assert.equal(app.currentZone.guide?.id, 'a0_riverbank_miller');
      assert.equal(app.config.runTimer.status, 'running');
      if (response === 0) {
        assert.equal(app.config.runHistory.length, 1);
        assert.equal(app.config.runHistory[0].progress.currentLevel, oldLevel);
        assert.equal(app.config.runHistory[0].progress.campaignBonusProgress.act1_freythorn_king_mists_spirit.state, 'done');
        assert.deepEqual(app.config.campaignBonusProgress, {});
        assert.equal(app.config.currentLevel, 1);
      } else {
        assert.equal(app.config.runHistory.length, 0);
        assert.equal(app.config.runTimer.startedAt, oldStartedAt);
        assert.equal(app.config.campaignBonusProgress.act1_freythorn_king_mists_spirit.state, 'done');
      }
    } finally {
      app.prepareForQuit();
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
