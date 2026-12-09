import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { NativeImage } from 'electron';
import { installElectronMock } from './helpers/electron-mock';

installElectronMock();
const { nativeImage } = require('electron') as typeof import('electron');
const { createAppIcon } = require('../src/main/app-icons') as typeof import('../src/main/app-icons');

test('app icon fallback uses real PNG bytes instead of unsupported SVG', (t) => {
  const empty = { isEmpty: () => true } as unknown as NativeImage;
  const fallback = { isEmpty: () => false } as unknown as NativeImage;
  t.mock.method(nativeImage, 'createFromPath', () => empty);
  const createFallback = t.mock.method(nativeImage, 'createFromDataURL', (url: string) => {
    assert.match(url, /^data:image\/png;base64,/);
    const bytes = Buffer.from(url.split(',')[1], 'base64');
    assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    return fallback;
  });
  assert.equal(createAppIcon(), fallback);
  assert.equal(createFallback.mock.callCount(), 1);
});

test('Windows app icon uses the existing branded multi-size ICO', () => {
  const source = readFileSync(join(process.cwd(), 'src/main/app-icons.ts'), 'utf8');
  assert.match(source, /resolveRuntimePath\('favicon\.ico'\)/);
  const icon = readFileSync(join(process.cwd(), 'favicon.ico'));
  assert.equal(icon.readUInt16LE(2), 1);
  assert.ok(icon.readUInt16LE(4) > 1);
});
