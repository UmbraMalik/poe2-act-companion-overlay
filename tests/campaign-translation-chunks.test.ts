import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { createCampaignTranslationChunks } from '../build/campaign-translation-chunks';

test('production translation chunks preserve the complete dictionary and leave size headroom', () => {
  const file = resolve('src/i18n/clean-data-translations.en.json');
  const expected = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>;
  const { plugin, manualChunks } = createCampaignTranslationChunks(file);
  assert.equal(plugin.apply, 'build');
  assert.equal(plugin.resolveId('./unrelated.json', resolve('src/i18n/data.ts')), null);
  const root = plugin.resolveId('./clean-data-translations.en.json', resolve('src/i18n/data.ts'));
  assert.ok(root);
  const entry = plugin.load(root);
  assert.ok(entry);
  const imports = [...entry.matchAll(/import p\d+ from '([^']+)';/g)];
  assert.ok(imports.length >= 2);
  const chunks: Record<string, string>[] = [];
  const chunkNames = new Set<string>();
  for (const [, specifier] of imports) {
    const id = plugin.resolveId(specifier, root);
    assert.ok(id);
    const name = manualChunks(id);
    assert.ok(name);
    assert.ok(!chunkNames.has(name));
    chunkNames.add(name);
    const source = plugin.load(id);
    assert.ok(source);
    assert.ok(Buffer.byteLength(source) < 240 * 1024);
    const literal = /^export default JSON\.parse\((.*)\);$/s.exec(source);
    assert.ok(literal);
    chunks.push(JSON.parse(JSON.parse(literal[1])) as Record<string, string>);
  }
  const merged = Object.assign({}, ...chunks);
  assert.deepEqual(Object.entries(merged), Object.entries(expected));
  assert.equal(chunks.reduce((sum, chunk) => sum + Object.keys(chunk).length, 0), Object.keys(expected).length);
  assert.equal(manualChunks(root), undefined);
});
