import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { characterEvent, characterHistory } from '../src/main/services/character-history';

const prefix = '2027/01/01 01:02:03 123 abc [INFO Client 1] : ';
test('character info is limited to system messages, not chat or monster level', () => {
  assert.equal(characterEvent(prefix + 'Астра (Ведьма) достигает 10 уровня')?.level, 10);
  assert.equal(characterEvent(prefix + 'Astra (Witch) is now level 12.')?.profession, 'Witch');
  assert.equal(characterEvent(prefix + 'Astra (Witch) is now level 101'), null);
  assert.equal(characterEvent(prefix + '#User: Astra (Witch) is now level 10'), null);
  assert.equal(characterEvent(prefix + 'Generating level 15 area "G1_town"'), null);
});
test('previous session level is available without replaying events, newer level wins', async () => {
  const root = await mkdtemp(join(tmpdir(), 'poe2-history-'));
  try {
    const current = join(root, 'LatestClient.txt');
    await writeFile(current, '[SCENE] Set Source [Town]');
    await writeFile(join(root, 'Client.txt'), prefix + 'Astra (Witch) is now level 10.');
    assert.equal((await characterHistory(current))?.level, 10);
    await writeFile(current, prefix.replace('01:02:03','02:04:06') + 'Astra (Witch) is now level 11.');
    assert.equal((await characterHistory(current))?.level, 11);
  } finally { await rm(root, { recursive: true, force: true }); }
});
