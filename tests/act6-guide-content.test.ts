import test from 'node:test';
import assert from 'node:assert/strict';
import { getGuideView } from '../src/i18n/data';
import type { CampaignBonusDefinition, GuideEntry } from '../src/shared/types';
import { readJson } from './helpers/loadJson';

const zones = readJson<{ zones: GuideEntry[] }>('src/data/guide.json').zones;
const byId = new Map(zones.map(z => [z.id, z]));
const act6 = zones.filter(z => z.act === 6);
const fields = ['rewards', 'skip', 'important', 'after', 'boss_tips', 'xp_notes', 'crafting_tips'] as const;

test('all 8 Act 6 cards contain bilingual actionable content, preserving the original manual task IDs', () => {
  assert.equal(act6.length, 8);
  const numbers = (s: string) => s.match(/\d+(?:[.,]\d+)?%?/g) ?? [];
  for (const zone of act6) {
    assert.ok(zone.checklist?.length, zone.id);
    assert.equal(zone.checklist[0].id, `${zone.id}_task_1`);
    assert.ok(zone.details && !Array.isArray(zone.details), zone.id);
    assert.deepEqual(zone.details.route, zone.checklist.map(task => task.text));
    assert.ok(zone.details.overlay_speedrun?.length, zone.id);
    for (const field of fields) assert.deepEqual(zone.details[field], zone[field], `${zone.id}.${field}`);
    assert.ok(zone.checklist.every(task => !task.required && task.autoCompleteMode === 'manual' && !task.autoCompleteKeywords?.length));
    assert.doesNotMatch(JSON.stringify(zone), /Предварительная карточка|Продолжить сюжет в области/);
    const ru = getGuideView(zone, 'ru')!, en = getGuideView(zone, 'en')!;
    assert.doesNotMatch(JSON.stringify(en), /[А-Яа-яЁё]/, zone.id);
    assert.deepEqual(numbers(JSON.stringify(ru)), numbers(JSON.stringify(en)), zone.id);
  }
  const ids = act6.flatMap(zone => zone.checklist!.map(task => task.id));
  assert.equal(new Set(ids).size, ids.length);
});

test('all three companion dreams have a boss, release interaction and return route, with no fixed order', () => {
  const hub = byId.get('a6_corrupted_expanse')!;
  assert.match(hub.checklist!.map(t => t.text).join(' '), /в любом порядке/);
  for (const id of ['a6_asalas_dream', 'a6_tavakais_dream', 'a6_doryanis_dream']) {
    const zone = byId.get(id)!;
    const route = zone.checklist!.map(t => t.text).join(' ');
    assert.match(route, /победи/);
    assert.match(route, /Открой кокон.*освободи.*диалог/);
    assert.equal(zone.next_zone_ru, hub.zone_ru);
    assert.ok(zone.boss_tips?.length);
  }
  assert.match(byId.get('a6_asalas_dream')!.rewards.join(' '), /Калади.*уникальный предмет/);
});

test('Act 6 explicitly guides both permanent rewards and keeps optional loot out of the registry', () => {
  const bonuses = readJson<{ bonuses: CampaignBonusDefinition[] }>('src/data/campaign-bonuses.json').bonuses.filter(b => b.act === 6);
  assert.equal(bonuses.length, 2);
  for (const id of ['a6_orianas_dream', 'a6_nexus_of_nightmare']) {
    assert.ok(bonuses.some(b => b.zoneId === id), id);
    assert.match(byId.get(id)!.rewards.join(' '), /\+2 пассивных.*\+2 очка для наборов оружия/);
  }
  const end = byId.get('a6_nexus_of_nightmare')!;
  assert.match(end.checklist!.map(t => t.text).join(' '), /В Убежище в зиккурате снова поговори с Дориани, получи и используй книгу/);
  assert.match(end.skip.join(' '), /2 ларца/);
  assert.match(byId.get('a6_domain_of_the_beast')!.rewards.join(' '), /2 контрольные точки с эссенциями/);
});

test('Act 5 final polish identifies valuable optional loot and corrects the key and bust navigation', () => {
  const harbor = byId.get('a5_oriath_harbour')!;
  assert.match(harbor.skip.join(' '), /ключ.*лодочном сарае/);
  assert.match(harbor.rewards.join(' '), /3 редких самоцвета/);
  const slums = byId.get('a5_slums_of_theopolis')!;
  assert.match(slums.rewards.join(' '), /Большая сфера златокузнеца.*Урсею/);
  assert.match(slums.skip.join(' '), /необязательна.*стоит убить/);
  const estate = byId.get('a5_estate_of_high_templar')!;
  assert.ok(estate.details && !Array.isArray(estate.details));
  const navigation = estate.details.navigation;
  assert.ok(Array.isArray(navigation));
  assert.match(navigation.join(' '), /4 бюста: по 2 на каждом из первых двух этажей/);
  assert.match(byId.get('a5_noble_terraces')!.rewards.join(' '), /Сфера удачи.*Сфера алхимии.*Большая сфера царей/);
});

test('route labels explain both Act 6 stages and both Den exits without changing canonical next zone names', () => {
  const hub = byId.get('a6_corrupted_expanse')!;
  const den = byId.get('a5_den_of_pleasure')!;
  assert.equal(getGuideView(hub, 'ru')!.nextZoneName, 'Сон Орианы');
  assert.match(getGuideView(hub, 'ru')!.nextRouteLabel!, /Три сна, затем Сон Орианы/);
  assert.match(getGuideView(hub, 'en')!.nextRouteLabel!, /Three dreams, then Oriana's Dream/);
  assert.match(getGuideView(den, 'ru')!.nextRouteLabel!, /Павшие усадьбы или Подполье/);
  assert.match(getGuideView(den, 'en')!.nextRouteLabel!, /Fallen Estates or The Undercroft/);
});
