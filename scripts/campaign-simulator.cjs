#!/usr/bin/env node
'use strict';
const { readFileSync, mkdtempSync, writeFileSync, appendFileSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { setTimeout: sleep } = require('node:timers/promises');
const guide = JSON.parse(readFileSync(join(__dirname, '../src/data/guide.json'), 'utf8'));

const PROFILES = ['legacy-0.5', 'release-1.0'];
const LANGUAGES = ['ru', 'en'];
const START = Date.UTC(2026, 0, 1);

function buildScenario({ profile = 'legacy-0.5', language = 'ru', chaos = false } = {}) {
  if (!PROFILES.includes(profile) || !LANGUAGES.includes(language)) throw new Error('Unknown profile or language');
  const ru = language === 'ru';
  const steps = [];
  let level = 1;
  function add(label, lines, expected = {}) { steps.push({ label, lines, expected }); }
  function scene(zone) { return `[SCENE] Set Source [${ru ? zone.zone_ru : zone.zone_en}]`; }
  function area(zone, areaLevel) {
    const ids = [...(zone.area_ids || []), ...(zone.areaIds || [])];
    const id = ids.find(value => !/^C_/i.test(value)) || ids[0];
    if (!id) throw new Error(`Missing area ID: ${zone.id}`);
    return [`Generating level ${areaLevel} area "${id}" with seed 1`, scene(zone)];
  }
  const rewards = {
    a1_freythorn: ['act1_freythorn_king_mists_spirit', ru ? ': Игрок Simulator получил +30 к [Spirit|духу].' : ': Simulator has received +30 to [Spirit|Spirit].'],
    a4_journeys_end: ['act4_journeys_end_freya_tujen_weapon_points', ru ? ': Вы получили 2 очка пассивных умений для набора оружия.' : ': You have received 2 Weapon Set Passive Skill Points.'],
    i2_mount_cryer: ['int3_mount_cryer_lythara_spirit', ru ? ': Игрок Simulator получил +40 к [Spirit|духу].' : ': Simulator has received +40 to [Spirit|Spirit].']
  };
  add('client-login', ['***** LOG FILE OPENING *****', '[DEBUG Client 12345] Got Instance Details from login server']);
  for (const zone of guide.zones) {
    // The virtual finale has no own area ID. It requires explicit branch completion.
    if (zone.id === 'post_interludes_kingsmarch') continue;
    if (zone.campaignProfiles?.length && !zone.campaignProfiles.includes(profile)) continue;
    if (profile === 'release-1.0' && (zone.act === 'interlude' || (zone.act > 4 && !zone.campaignProfiles?.includes(profile)))) continue;
    // Levels are synthetic, NOT authoritative zone levels or a speedrun route.
    const areaLevel = zone.id === 'a0_riverbank_miller' ? 1 : Math.max(1, Math.min(78, Math.round(zone.recommended_level || level)));
    level = Math.max(level, areaLevel);
    const lines = [...area(zone, areaLevel), ru ? `: Simulator (Witch) достигает ${level} уровня` : `: Simulator (Witch) is now level ${level}`];
    add(zone.id, lines, { guideId: zone.id, level });
    if (rewards[zone.id]) {
      const [bonusId, line] = rewards[zone.id];
      add(`reward:${bonusId}`, [line, line], { bonusId });
    }
    if (chaos && zone.id === 'a1_grelwood') {
      add('death-reentry', [ru ? ': Simulator был повержен.' : ': Simulator has been slain.', ...area(zone, areaLevel)], { guideId: zone.id, level });
      add('reconnect', ['***** LOG FILE OPENING *****', '[DEBUG Client 12345] Got Instance Details from login server', ...area(zone, areaLevel)], { guideId: zone.id, level });
      add('unknown-area', ['[SCENE] Set Source [Simulator Unknown Area]'], { unknown: true });
      add('recover-known-area', area(zone, areaLevel), { guideId: zone.id, level });
    }
  }
  if (profile === 'legacy-0.5') {
    add('endgame-town', ['Generating level 65 area "G_Endgame_Town" with seed 1', '[SCENE] Set Source [(null)]', `[SCENE] Set Source [${ru ? 'Убежище в зиккурате' : 'Ziggurat Refuge'}]`]);
    add('t15-entry', ['Generating level 79 area "MapWorldsT15_Test" with seed 1'], { finished: true });
  }
  return steps;
}

function encodeStep(step, index, timestamp = START + index * 1000) {
  const stamp = new Date(timestamp).toISOString().slice(0,19).replace(/-/g,'/').replace('T',' ');
  return step.lines.map(line => `${stamp} ${line}\r\n`).join('');
}

function parseArgs(args) {
  const opts = { profile: 'legacy-0.5', language: 'ru', chaos: false, intervalMs: 1000, waitMs: 30000 };
  for (const arg of args) {
    if (arg === '--chaos') opts.chaos = true;
    else if (arg.startsWith('--profile=')) opts.profile = arg.slice(10);
    else if (arg.startsWith('--lang=')) opts.language = arg.slice(7);
    else if (/^--(interval|wait)-ms=\d+$/.test(arg)) {
      const [key, value] = arg.split('=');
      opts[key === '--interval-ms' ? 'intervalMs' : 'waitMs'] = Number(value);
    } else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!PROFILES.includes(opts.profile) || !LANGUAGES.includes(opts.language) || !Number.isSafeInteger(opts.intervalMs) || !Number.isSafeInteger(opts.waitMs) || opts.intervalMs > 60000 || opts.waitMs > 600000) throw new Error('Invalid simulator options');
  return opts;
}

async function main(args) {
  if (args.includes('--help')) {
    console.log('npm run simulate:campaign -- [--profile=legacy-0.5|release-1.0] [--lang=ru|en] [--chaos] [--interval-ms=1000] [--wait-ms=30000]');
    return;
  }
  const opts = parseArgs(args);
  const steps = buildScenario(opts);
  // Never accept an output path, discover game files, or alter app settings.
  const dir = mkdtempSync(join(tmpdir(), 'poe2act-simulator-'));
  const path = join(dir, 'Client.txt');
  writeFileSync(path, '', { flag: 'wx' });
  console.log(`Synthetic Client.txt: ${path}\nUse ONLY a disposable test app profile. Real game and normal app data are not touched by this script.\n${opts.profile} / ${opts.language}: ${steps.length} steps. Starts in ${opts.waitMs / 1000}s. Ctrl+C to stop.`);
  await sleep(opts.waitMs);
  for (const [index, step] of steps.entries()) {
    appendFileSync(path, encodeStep(step, index, Date.now()));
    console.log(`[${index+1}/${steps.length}] ${step.label}`);
    if (index + 1 < steps.length) await sleep(opts.intervalMs);
  }
  console.log(`Done. Log retained at ${path}; remove the temporary directory when finished.`);
}

module.exports = { buildScenario, encodeStep, parseArgs };
if (require.main === module) main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
