import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReminderRoadmap, filterReminderRoadmap, getRoadmapLevels, getCurrentHubReminder, nearestReminders, parseFlaskBase, reminderLevelState } from '../src/renderer/companion-reminders-model';
import type { LevelReminder, PowerSpike } from '../src/shared/types';
const vendor = (id: string, level: number, type: string): LevelReminder => ({ id, level, type, title: id, items: [] });
const power = (id: string, level: number): PowerSpike => ({ id, level, title: id, items: [] });
const rows = buildReminderRoadmap([vendor('f4',4,'flasks'),vendor('f10',10,'flasks'),vendor('g11',11,'weapon_armor_bases'),vendor('both16',16,'vendor_power_spike')], [power('p16',16),power('p28',28)]);
test('nearest reminders are ordered, preserve distinct reminders at same level', () => {
  assert.deepEqual(nearestReminders(rows,8).map(r=>r.id),['f10','g11','both16','p16']);
  assert.deepEqual(nearestReminders(rows,16).map(r=>r.id),['both16','p16','p28']);
  assert.deepEqual(nearestReminders(rows,99),[]);
});
test('exact level only is current; future power spike is never now',()=>{
  assert.equal(reminderLevelState(16,8),'future'); assert.equal(reminderLevelState(16,16),'current');
  assert.equal(reminderLevelState(16,17),'past'); assert.equal(reminderLevelState(16,null),'unknown');
});
test('combined vendor belongs to both categories without duplication in all',()=>{
  assert.equal(rows.filter(r=>r.id==='both16').length,1);
  assert.deepEqual(filterReminderRoadmap(rows,'flasks',false,8).map(r=>r.id),['f4','f10','both16']);
  assert.deepEqual(filterReminderRoadmap(rows,'gear',false,8).map(r=>r.id),['g11','both16']);
  assert.deepEqual(filterReminderRoadmap(rows,'power',false,8).map(r=>r.id),['p16','p28']);
});
test('hiding passed levels retains current level and does not hide unknown levels',()=>{
  assert.deepEqual(filterReminderRoadmap(rows,'all',true,16).map(r=>r.id),['both16','p16','p28']);
  assert.equal(filterReminderRoadmap(rows,'all',true,null).length,rows.length);
});
test('roadmap includes current and distinct upcoming levels and nearest previous level',()=>{
  assert.deepEqual(getRoadmapLevels(rows,8),[4,8,10,11,16]);
  assert.deepEqual(getRoadmapLevels(rows,16),[11,16,28]);
  assert.deepEqual(getRoadmapLevels(rows,null),[4,10,11,16]);
  assert.deepEqual(getRoadmapLevels([],null),[]);
});
test('flask metrics use existing data with decimal times and preserve unmatched advice',()=>{
  assert.deepEqual(parseFlaskBase('Без свойств: 150 здоровья / 4 с, 90 маны / 2,5 с'),{life:150,lifeSeconds:4,mana:90,manaSeconds:2.5});
  assert.equal(parseFlaskBase('Сравни объём, скорость и заряды.'),null);
  assert.equal(parseFlaskBase('Без свойств: неизвестно'),null);
});


test('Now tab selects the closest eligible reminder from both categories', () => {
  const vendors = [vendor('f4',4,'flasks'), vendor('f10',10,'flasks')];
  const powers = [power('p9',9)];
  assert.equal(getCurrentHubReminder(vendors,powers,8,null)?.id,'p9');
  assert.equal(getCurrentHubReminder(vendors,powers,10,null)?.id,'f10');
  assert.equal(getCurrentHubReminder(vendors,powers,11,null),null);
  assert.equal(getCurrentHubReminder(vendors,powers,null,null)?.id,'f4');
  assert.equal(getCurrentHubReminder([],[],8,null),null);
});
test('Now tab retains active reminder priority but ignores outdated active reminders', () => {
  const current = vendor('f10',10,'flasks');
  const outdated = vendor('f4',4,'flasks');
  const powers = [power('p9',9)];
  assert.equal(getCurrentHubReminder([current],powers,8,current),current);
  assert.equal(getCurrentHubReminder([current],powers,8,outdated)?.id,'p9');
  assert.equal(getCurrentHubReminder([],[],null,current),current);
});
