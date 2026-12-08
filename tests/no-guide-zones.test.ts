import test from 'node:test';
import assert from 'node:assert/strict';
import { getCurrentActElapsedMsForAct } from '../src/renderer/companion-helpers';
import { withMockedNow } from './helpers/timerTestUtils';
import {
  applyAppLogLine,
  createTestAppInstance,
  getGuideZones,
  getZoneAreaIds,
  normalizeAreaId
} from './helpers/zoneTestUtils';

function getRepresentativeZone(prefix: string) {
  const normalizedPrefix = prefix.toLowerCase();

  for (const zone of getGuideZones()) {
    for (const areaId of getZoneAreaIds(zone)) {
      if (normalizeAreaId(areaId).startsWith(`${normalizedPrefix}_`)) {
        return { zone, areaId };
      }
    }
  }

  throw new Error(`No guide zone found for prefix ${prefix}`);
}

test('no-guide zones keep raw name, act timer and guide recovery for every populated release act', () => {
  const cases = [
    ['G1', 'G1', 1],
    ['G2', 'G2', 2],
    ['G3', 'G3', 3],
    ['G4', 'G4', 4]
  ] as const;

  for (const [unknownPrefix, knownPrefix, expectedAct] of cases) {
    const { zone, areaId } = getRepresentativeZone(knownPrefix);
    const app = createTestAppInstance();
    const rawUnknownName = `No Guide ${unknownPrefix}`;

    withMockedNow(1_000, () => {
      applyAppLogLine(app as never, `2026/05/16 22:00:10 123 [DEBUG Client] Generating level 1 area "${areaId}" with seed 1`);
      applyAppLogLine(app as never, `[SCENE] Set Source [${zone.zone_en}]`);
      (app as any).startRunTimerFromAnchor(1_000);
    });

    withMockedNow(2_000, () => {
      applyAppLogLine(app as never, `2026/05/16 22:01:10 123 [DEBUG Client] Generating level 1 area "${unknownPrefix}_unknown_test" with seed 1`);
      applyAppLogLine(app as never, `[SCENE] Set Source [${rawUnknownName}]`);
    });

    let runTimer = (app as any).config.runTimer;
    assert.equal((app as any).currentZone.guide, null, `${unknownPrefix}: guide card must be cleared`);
    assert.equal((app as any).currentZone.rawZoneName, rawUnknownName, `${unknownPrefix}: raw no-guide name must stay visible`);
    assert.equal((app as any).currentZone.actHint, expectedAct, `${unknownPrefix}: act hint must come from area-id prefix`);
    assert.equal((app as any).runtime.lastGameplayAct, expectedAct, `${unknownPrefix}: last gameplay act must stay available`);
    assert.equal(runTimer.actSplits.length, 0, `${unknownPrefix}: same-act no-guide zone must not create a false split`);
    assert.equal(
      getCurrentActElapsedMsForAct(runTimer, expectedAct, 2_000),
      1_000,
      `${unknownPrefix}: current act timer must stay visible in no-guide zone`
    );

    withMockedNow(3_000, () => {
      applyAppLogLine(app as never, `2026/05/16 22:02:10 123 [DEBUG Client] Generating level 1 area "${areaId}" with seed 1`);
      applyAppLogLine(app as never, `[SCENE] Set Source [${zone.zone_en}]`);
    });

    runTimer = (app as any).config.runTimer;
    assert.equal((app as any).currentZone.guide?.id, zone.id, `${unknownPrefix}: guide card must recover on next known zone`);
    assert.equal(
      getCurrentActElapsedMsForAct(runTimer, expectedAct, 3_000),
      2_000,
      `${unknownPrefix}: act timer must continue after returning from a no-guide zone`
    );
  }
});

test('no-guide zone without explicit area id falls back to the last gameplay act', () => {
  const { zone, areaId } = getRepresentativeZone('G3');
  const app = createTestAppInstance();

  withMockedNow(1_000, () => {
    applyAppLogLine(app as never, `2026/05/16 22:10:10 123 [DEBUG Client] Generating level 1 area "${areaId}" with seed 1`);
    applyAppLogLine(app as never, `[SCENE] Set Source [${zone.zone_en}]`);
    (app as any).startRunTimerFromAnchor(1_000);
  });

  withMockedNow(2_000, () => {
    applyAppLogLine(app as never, '[SCENE] Set Source [Forgotten Causeway]');
  });

  const runTimer = (app as any).config.runTimer;
  assert.equal((app as any).currentZone.guide, null);
  assert.equal((app as any).currentZone.rawZoneName, 'Forgotten Causeway');
  assert.equal((app as any).currentZone.actHint, 3);
  assert.equal((app as any).runtime.lastGameplayAct, 3);
  assert.equal(getCurrentActElapsedMsForAct(runTimer, 3, 2_000), 1_000);
});

test('no-guide zone between acts keeps the split and does not break the next act transition', () => {
  const act1 = getRepresentativeZone('G1');
  const act2 = getRepresentativeZone('G2');
  const app = createTestAppInstance();

  withMockedNow(1_000, () => {
    applyAppLogLine(app as never, `2026/05/16 22:20:10 123 [DEBUG Client] Generating level 1 area "${act1.areaId}" with seed 1`);
    applyAppLogLine(app as never, `[SCENE] Set Source [${act1.zone.zone_en}]`);
    (app as any).startRunTimerFromAnchor(1_000);
  });

  withMockedNow(2_000, () => {
    applyAppLogLine(app as never, '2026/05/16 22:21:10 123 [DEBUG Client] Generating level 1 area "G2_unknown_test" with seed 1');
    applyAppLogLine(app as never, '[SCENE] Set Source [Dusty Pass]');
  });

  let runTimer = (app as any).config.runTimer;
  assert.deepEqual(runTimer.actSplits.map((split: { act: number }) => split.act), [1]);
  assert.equal((app as any).currentZone.guide, null);
  assert.equal((app as any).currentZone.actHint, 2);
  assert.equal((app as any).runtime.lastGameplayAct, 2);

  withMockedNow(3_000, () => {
    applyAppLogLine(app as never, `2026/05/16 22:22:10 123 [DEBUG Client] Generating level 1 area "${act2.areaId}" with seed 1`);
    applyAppLogLine(app as never, `[SCENE] Set Source [${act2.zone.zone_en}]`);
  });

  runTimer = (app as any).config.runTimer;
  assert.deepEqual(runTimer.actSplits.map((split: { act: number }) => split.act), [1]);
  assert.equal((app as any).currentZone.guide?.id, act2.zone.id);
  assert.equal(getCurrentActElapsedMsForAct(runTimer, 2, 3_000), 1_000);
});


test('new unmapped town with a known act prefix does not carry the old guide across acts', () => {
  for (const source of ['append', 'bootstrap'] as const) {
    const app = createTestAppInstance() as any;
    applyAppLogLine(app, '[SCENE] Set Source [Kingsmarch]', source);
    applyAppLogLine(app, 'Generating level 55 area "G5_unknown_test" with seed 1', source);
    applyAppLogLine(app, '[SCENE] Set Source [Fixture Camp]', source);
    assert.equal(app.currentZone.sceneKind, 'town');
    assert.equal(app.currentZone.actHint, 5);
    assert.equal(app.currentZone.guide, null);
    assert.equal(app.runtime.lastGameplayAct, 5);
  }
});

test('saved run in an uncharted release area restores raw zone and actual act, not the last known guide', () => {
  const app = createTestAppInstance() as any;
  withMockedNow(1000, () => {
    applyAppLogLine(app, '[SCENE] Set Source [Hunting Grounds]');
    app.startRunTimerNow();
  });
  withMockedNow(2000, () => {
    applyAppLogLine(app, 'Generating level 55 area "G6_unknown_test" with seed 1');
    applyAppLogLine(app, '[SCENE] Set Source [Fixture Uncharted Area]');
  });
  withMockedNow(3000, () => app.saveCurrentRunToHistory('unknown area'));
  const saved = app.config.runHistory[0];
  assert.equal(saved.currentAct, 6);
  assert.equal(saved.progress.lastZoneName, 'Fixture Uncharted Area');
  withMockedNow(4000, () => app.restoreSavedRun(saved.id));
  assert.equal(app.currentZone.guide, null);
  assert.equal(app.currentZone.actHint, 6);
  assert.equal(app.currentZone.rawZoneName, 'Fixture Uncharted Area');
  assert.equal(app.config.runTimer.status, 'paused');
  assert.equal(app.config.runTimer.elapsedMs, 2000);
});


test('older release save with an out-of-act guide name cannot restore that stale guide', () => {
  const app = createTestAppInstance() as any;
  withMockedNow(1000, () => {
    applyAppLogLine(app, '[SCENE] Set Source [Hunting Grounds]');
    app.startRunTimerNow();
  });
  withMockedNow(2000, () => app.saveCurrentRunToHistory('old checkpoint'));
  const saved = app.config.runHistory[0];
  app.config = app.configStore.update({ runHistory: [{ ...saved, currentAct: 6 }] });
  withMockedNow(3000, () => app.restoreSavedRun(saved.id));
  assert.equal(app.currentZone.guide, null);
  assert.equal(app.currentZone.actHint, 6);
  assert.equal(app.config.lastZoneName, null);
  assert.equal(app.config.runTimer.elapsedMs, 1000);
});

// Synthetic prefixes exercise the parser before real 1.0 area IDs are available.
// A reused town name must never take precedence over a contradictory act hint.
for (const source of ['append', 'bootstrap'] as const) {
  for (const language of ['ru', 'en'] as const) {
    test(`unmapped release town with reused name keeps the area act (${source}/${language})`, () => {
      const app = createTestAppInstance();
      const town = language === 'ru' ? 'Кингсмарш' : 'Kingsmarch';
      withMockedNow(1000, () => {
        applyAppLogLine(app, `[SCENE] Set Source [${town}]`, source);
        app.startRunTimerNow();
      });
      assert.equal(app.getSnapshot().currentZone.actHint, 4);
      for (const act of [5, 6]) {
        withMockedNow(act * 1000, () => {
          applyAppLogLine(app, `Generating level 55 area "G${act}_fixture_reused_town" with seed 1`, source);
          applyAppLogLine(app, `[SCENE] Set Source [${town}]`, source);
        });
        const snapshot = app.getSnapshot();
        assert.equal(snapshot.currentZone.sceneKind, 'town');
        assert.equal(snapshot.currentZone.rawZoneName, town);
        assert.equal(snapshot.currentZone.actHint, act);
        assert.equal(snapshot.currentZone.guide, null);
        assert.equal(snapshot.currentGuideEntry, null);
        app.rebindCurrentZoneAfterGuideReload();
        assert.equal(app.getSnapshot().currentZone.actHint, act);
        assert.equal(app.getSnapshot().currentZone.guide, null);
      }
      const splits = app.getSnapshot().config.runTimer.actSplits;
      assert.deepEqual(splits.map((split: { act: number }) => split.act), source === 'append' ? [4, 5] : []);
      assert.equal(app.getSnapshot().config.runTimer.status, 'running');
    });
  }
}

for (const source of ['append', 'bootstrap'] as const) {
  test(`known reused town name resolves to the matched area ID (${source})`, () => {
    const app = createTestAppInstance() as any;
    const service = app.guideService;
    const base = service.findById('a4_kingsmarch');
    const fixtures = [5, 6].map(act => ({ ...base, id: `fixture-town-${act}`, act, aliases: [], aliases_en: [], zone_aliases: [], area_ids: [`G${act}_fixture_town`], areaIds: [] }));
    service.entries = [...service.entries, ...fixtures];
    service.rebuildCampaignIndexes();
    for (const act of [4, 5, 6]) {
      const entry = act === 4 ? base : fixtures[act - 5];
      applyAppLogLine(app, `Generating level 55 area "${entry.area_ids[0]}" with seed 1`, source);
      applyAppLogLine(app, '[SCENE] Set Source [Kingsmarch]', source);
      assert.equal(app.currentZone.sceneKind, 'town');
      assert.equal(app.currentZone.guide?.id, entry.id);
      assert.equal(app.currentZone.actHint, act);
    }
  });
}
