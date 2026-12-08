import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCampaignActLabel, formatCampaignBonusGroupLabel, getCampaignBonusGroupKey } from '../src/i18n/campaign-labels';
import { translate } from '../src/i18n/translations';
import { formatGuideLabel, formatZoneOption } from '../src/renderer/utils';
import { isCampaignBonusInProfile, isCampaignBonusAutoTrackable, isGuideInCampaign } from '../src/shared/campaign-profile';
import type { GuideEntry, CampaignBonusDefinition } from '../src/shared/types';
import { readJson } from './helpers/loadJson';

const guides = readJson<{ zones: GuideEntry[] }>('src/data/guide.json').zones;
const bonuses = readJson<{ bonuses: CampaignBonusDefinition[] }>('src/data/campaign-bonuses.json').bonuses;

test('legacy split 5 is displayed as Interludes in both languages without changing release act numbers', () => {
  for (const language of ['ru', 'en'] as const) {
    const label = language === 'ru' ? 'Интерлюдии' : 'Interludes';
    assert.equal(formatCampaignActLabel(5, language, 'legacy-0.5'), label);
    assert.equal(formatCampaignActLabel('interlude', language, 'legacy-0.5'), label);
    assert.equal(formatCampaignActLabel(5, language, 'release-1.0'), translate(language, 'route.act', { act: 5 }));
    assert.equal(formatCampaignActLabel(6, language, 'release-1.0'), translate(language, 'route.act', { act: 6 }));
    assert.equal(formatCampaignActLabel(6, language, 'legacy-0.5'), translate(language, 'route.endgameToT15'));
    assert.equal(formatCampaignActLabel(7, language, 'release-1.0'), translate(language, 'route.endgameToT15'));
    assert.equal(formatCampaignActLabel(4, language, 'legacy-0.5'), translate(language, 'route.act', { act: 4 }));
  }
});

test('legacy reward groups retain Interludes and explicitly restored rewards appear under Acts 5–6', () => {
  const legacyBonuses = bonuses.filter(b => b.act === 5 || b.act === 'interlude');
  assert.ok(legacyBonuses.length > 0);
  for (const bonus of legacyBonuses) {
    assert.equal(getCampaignBonusGroupKey(bonus.act, 'legacy-0.5'), 'interlude');
    assert.equal(isCampaignBonusInProfile(bonus, 'release-1.0'), true);
    assert.equal(isCampaignBonusAutoTrackable(bonus, 'release-1.0'), false);
    assert.equal(isCampaignBonusAutoTrackable(bonus, 'legacy-0.5'), true);
  }
  assert.equal(legacyBonuses.length, 6);
  assert.equal(getCampaignBonusGroupKey(5, 'release-1.0'), '5-6');
  assert.equal(getCampaignBonusGroupKey(6, 'release-1.0'), '5-6');
  for (const act of [5, 6] as const) {
    assert.equal(formatCampaignBonusGroupLabel(act, 'ru', 'release-1.0'), 'Акты 5–6');
    assert.equal(formatCampaignBonusGroupLabel(act, 'en', 'release-1.0'), 'Acts 5–6');
  }
  assert.equal(getCampaignBonusGroupKey(4, 'legacy-0.5'), '4');
  assert.equal(isCampaignBonusInProfile({ act: 5, campaignProfiles: ['release-1.0'] }, 'release-1.0'), true);
});

test('manual zone selection labels future Act 5 and 6 in both languages', () => {
  for (const act of [5, 6] as const) {
    const future = { ...guides[0], act } as GuideEntry;
    assert.equal(isGuideInCampaign(future, 'release-1.0'), true);
    assert.equal(isGuideInCampaign(future, 'legacy-0.5'), false);
    assert.match(formatZoneOption(future, 'ru', 'release-1.0'), new RegExp(`^Акт ${act} · `));
    assert.match(formatZoneOption(future, 'en', 'release-1.0'), new RegExp(`^Act ${act} · `));
  }
});


test('settings current-route label renders for every guide and both campaign profiles', () => {
  for (const language of ['ru', 'en'] as const) {
    for (const profile of ['legacy-0.5', 'release-1.0'] as const) {
      assert.equal(formatGuideLabel(null, language, profile), translate(language, 'common.notAvailable'));
      assert.equal(formatGuideLabel(undefined, language, profile), translate(language, 'common.notAvailable'));
      for (const guide of guides.filter(g => isGuideInCampaign(g, profile))) {
        assert.equal(formatGuideLabel(guide, language, profile), formatZoneOption(guide, language, profile));
      }
    }
    const future = { ...guides[0], act: 5, campaignProfiles: ['release-1.0'] } as GuideEntry;
    assert.match(formatGuideLabel(future, language, 'release-1.0'), language === 'ru' ? /^Акт 5 / : /^Act 5 /);
  }
});


test('implicit current profile labels Act 5 and Act 6 as campaign acts', () => {
  for (const act of [5, 6]) {
    for (const language of ['ru', 'en'] as const) {
      const entry = { ...guides[0], act };
      assert.match(formatZoneOption(entry, language), new RegExp(`^${language === 'ru' ? 'Акт' : 'Act'} ${act} · `));
      assert.equal(formatGuideLabel(entry, language), formatZoneOption(entry, language));
    }
  }
});
