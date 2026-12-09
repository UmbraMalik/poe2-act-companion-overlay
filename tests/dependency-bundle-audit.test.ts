import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const root = process.cwd();
const { inspectPackagedApp } = require(join(root, 'scripts/check-packaged-app.cjs')) as {
  inspectPackagedApp: (projectRoot: string, appRoot: string) => Record<string, { files: number; bytes: number }>;
};
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));
const pages = ['overlay', 'settings', 'companion', 'info', 'community', 'support', 'report', 'close-confirm', 'new-run-confirm', 'update'];
const outputs = [
  'favicon.ico',
  ...pages.map(page => `dist/${page}.html`), 'dist/assets/main-example.js', 'dist/assets/style-example.css',
  'dist-electron/main/main.js', 'dist-electron/main/preload.js',
  'src/data/guide.json', 'src/data/power-spikes.json', 'src/data/internal-area-aliases.en.json',
  'dist-electron/data/log-patterns.ru.json', 'dist-electron/data/log-patterns.en.json',
  'dist-electron/data/campaign-bonuses.json', 'dist-electron/data/league-mechanic-rewards.json',
  'dist-electron/data/town-scenes.json', 'dist-electron/i18n/game-name-catalog.json', 'dist-electron/i18n/clean-data-translations.en.json'
];
function put(base: string, file: string, content = 'fixture') {
  const full = join(base, file);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}
function fixture(run: (project: string, app: string) => void) {
  const dir = mkdtempSync(join(tmpdir(), 'poe-package-test-'));
  const project = join(dir, 'project');
  const app = join(dir, 'resources', 'app');
  try {
    put(project, 'package.json', JSON.stringify(pkg));
    put(project, 'package-lock.json', JSON.stringify(lock));
    put(app, 'package.json', JSON.stringify({ name: pkg.name, main: pkg.main, version: pkg.version }));
    for (const file of outputs) { put(project, file); put(app, file); }
    put(project, 'dist-electron/main/main.js.map');
    put(project, 'src/data/README_mapping.md');
    put(app, 'node_modules/electron-updater/package.json', JSON.stringify({ version: lock.packages['node_modules/electron-updater'].version }));
    run(project, app);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('build and lock agree: renderer libraries are build-only; clean build and packaging hook are wired', () => {
  assert.deepEqual(pkg.dependencies, lock.packages[''].dependencies);
  assert.deepEqual(pkg.devDependencies, lock.packages[''].devDependencies);
  assert.equal(pkg.dependencies['electron-updater'], lock.packages[''].dependencies['electron-updater']);
  for (const name of ['react', 'react-dom', 'scheduler', 'motion', '@floating-ui/react-dom']) {
    assert.equal(lock.packages[`node_modules/${name}`].dev, true);
    assert.equal(pkg.dependencies[name], undefined);
  }
  assert.match(pkg.scripts.build, /clean-dev-electron\.cjs && tsc -p tsconfig\.electron\.json/);
  assert.equal(pkg.scripts.dist, 'npm run build && electron-builder');
  assert.equal(pkg.build.afterPack, './scripts/check-packaged-app.cjs');
  assert.equal(pkg.build.asar, false);
  assert.ok(pkg.build.files.includes('!dist-electron/**/*.map'));
  assert.ok(pkg.build.files.includes('src/data/**/*.json'));
});

test('packaging check accepts complete identical output without source maps or dev dependencies', () => fixture((project, app) => {
  const report = inspectPackagedApp(project, app);
  assert.equal(report.dist.files, 12);
  assert.equal(report['src/data'].files, 3);
  assert.ok(report['dist-electron'].bytes > 0);
}));

test('packaging check detects absent runtime page and lazy chunk', () => fixture((project, app) => {
  rmSync(join(app, 'dist/overlay.html'));
  rmSync(join(app, 'dist/assets/main-example.js'));
  assert.throws(() => inspectPackagedApp(project, app), /Missing or empty required file: dist\/overlay.html[\s\S]*Missing build output: dist\/assets\/main-example.js/);
}));

test('packaging check rejects differing runtime data and stale generated files', () => fixture((project, app) => {
  put(app, 'src/data/guide.json', 'wrong!!');
  put(app, 'dist-electron/main/removed-module.js');
  assert.throws(() => inspectPackagedApp(project, app), /Unexpected packaged file: dist-electron\/main\/removed-module.js[\s\S]*Packaged file differs from build output: src\/data\/guide.json/);
}));

test('packaging check rejects source maps, simulator and raw source', () => fixture((project, app) => {
  put(app, 'dist-electron/main/main.js.map');
  put(app, 'scripts/campaign-simulator.cjs');
  put(app, 'src/main/main.ts');
  assert.throws(() => inspectPackagedApp(project, app), /Unexpected packaged file: dist-electron\/main\/main.js.map[\s\S]*Unexpected packaged directory: scripts[\s\S]*Unexpected packaged source: src\/main/);
}));

test('packaging check rejects omitted or mismatched updater and duplicated renderer dependency', () => fixture((project, app) => {
  rmSync(join(app, 'node_modules/electron-updater/package.json'));
  put(app, 'node_modules/react/package.json', '{}');
  assert.throws(() => inspectPackagedApp(project, app), /Missing runtime dependency: electron-updater[\s\S]*Unexpected build-only dependency: react/);
  put(app, 'node_modules/electron-updater/package.json', '{"version":"0.0.0"}');
  assert.throws(() => inspectPackagedApp(project, app), /Runtime dependency differs from lockfile: electron-updater/);
}));

test('packaging check rejects a package with the wrong version', () => fixture((project, app) => {
  put(app, 'package.json', JSON.stringify({ name: pkg.name, version: '0.0.0', main: pkg.main }));
  assert.throws(() => inspectPackagedApp(project, app), /Packaged name\/version\/main does not match/);
}));


test('packaging includes the real runtime tray icon and rejects missing or mismatched copies', () => fixture((project, app) => {
  assert.ok(pkg.build.files.includes('favicon.ico'));
  rmSync(join(app, 'favicon.ico'));
  assert.throws(() => inspectPackagedApp(project, app), /Missing or empty required file: favicon.ico/);
  put(app, 'favicon.ico', 'not the original icon');
  assert.throws(() => inspectPackagedApp(project, app), /Packaged file differs from source: favicon.ico/);
}));
