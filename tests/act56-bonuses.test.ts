import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAppLogLine, createTestAppInstance } from './helpers/zoneTestUtils';
import { getCampaignBonuses } from './helpers/bonusTestUtils';

const thrax = 'int1_wolvenholt_olswin_weapon_points';
const armando = 'int2_khari_crossing_aktu_anundr_weapon_points';
const oriana = 'int3_howling_caves_yeti_weapon_points';
const final = 'int3_final_zolin_zelina_weapon_points';
const ru = ': Вы получили 2 очка пассивных умений для набора оружия.';
const en = ': You have received 2 Weapon Set Passive Skill Points.';
const generic = ': Вы получили очков пассивных умений: 2.';
const enter = (app: ReturnType<typeof createTestAppInstance>, area: string, name: string, level: number) => {
  applyAppLogLine(app, `Generating level ${level} area "${area}" with seed 1`);
  applyAppLogLine(app, `[SCENE] Set Source [${name}]`);
};
const done = (app: ReturnType<typeof createTestAppInstance>) => Object.keys(app.getSnapshot().config.campaignBonusProgress).sort();

for (const language of ['ru','en'] as const) {
  test(`Act 5/6 reward replay (${language}) marks exactly the four distinct weapon-set books`, () => {
    const app = createTestAppInstance();
    const reward = language === 'ru' ? ru : en;
    const emit = (time: string) => {
      applyAppLogLine(app, `${time} 123 3ef23181 [INFO Client 1] ${generic}`);
      applyAppLogLine(app, `${time} 123 3ef23181 [INFO Client 1] ${reward}`);
      applyAppLogLine(app, `${time} 123 3ef23181 [INFO Client 1] ${reward}`);
    };
    enter(app,'G5_6',language === 'ru' ? 'Великая арена' : 'The Grand Arena',56);
    enter(app,'G5_town',language === 'ru' ? 'Укрытие' : 'The Hideaway',60);
    const routeProgress = JSON.stringify(app.getSnapshot().config.zoneProgress);
    emit('2026/12/12 21:33:19'); // Client.txt lines 1728408–1728409 (RU)
    assert.deepEqual(done(app),[thrax]);
    assert.equal(JSON.stringify(app.getSnapshot().config.zoneProgress), routeProgress);
    enter(app,'G5_4',language === 'ru' ? 'Притон удовольствий' : 'Den of Pleasure',59);
    emit('2026/12/12 23:33:08'); // 1730373–1730374
    assert.deepEqual(done(app),[thrax,armando].sort());
    enter(app,'G6_5',language === 'ru' ? 'Сон Орианы' : "Oriana's Dream",63);
    emit('2026/12/13 00:39:07'); // 1731733–1731734
    assert.deepEqual(done(app),[thrax,armando,oriana].sort());
    enter(app,'G6_6_2',language === 'ru' ? 'Средоточие кошмара' : 'Nexus of Nightmare',64);
    enter(app,'G_Endgame_Town',language === 'ru' ? 'Убежище в зиккурате' : 'The Ziggurat Refuge',65);
    emit('2026/12/13 00:54:13'); // 1732056–1732057
    assert.deepEqual(done(app),[thrax,armando,oriana,final].sort());
  });
}

test('unrelated locations, chat and generic points never mark the new books', () => {
  const app = createTestAppInstance();
  enter(app,'G5_town','Укрытие',60);
  applyAppLogLine(app,ru);
  enter(app,'G5_6','Великая арена',56);
  applyAppLogLine(app,ru); // book is turned in in town
  enter(app,'G5_4','Притон удовольствий',59);
  applyAppLogLine(app,generic);
  applyAppLogLine(app,`2026/12/12 23:33:08 123 3ef23181 [INFO Client 1] #Tester${ru}`);
  enter(app,'G_Endgame_Town','Убежище в зиккурате',65);
  applyAppLogLine(app,ru); // no observed finale in this run
  assert.deepEqual(done(app),[]);
});

test('six stable reward IDs are linked to distinct new cards without changing totals', () => {
  const late = getCampaignBonuses().filter(b => Number(b.act) >= 5);
  assert.equal(late.length,6);
  assert.equal(new Set(late.map(b => b.zoneId)).size,6);
  assert.equal(late.filter(b => b.act === 5).length,4);
  assert.equal(late.filter(b => b.act === 6).length,2);
  assert.equal(late.filter(b => b.reward.type === 'weapon_set_passive_points').reduce((n,b) => n+b.reward.value,0),8);
});
