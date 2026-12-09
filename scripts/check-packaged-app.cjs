const fs = require('node:fs');
const path = require('node:path');

const pages = ['overlay', 'settings', 'companion', 'info', 'community', 'support', 'report', 'close-confirm', 'new-run-confirm', 'update'];
const required = [
  'favicon.ico',
  ...pages.map(page => `dist/${page}.html`),
  'dist-electron/main/main.js', 'dist-electron/main/preload.js',
  'src/data/guide.json', 'src/data/power-spikes.json', 'src/data/internal-area-aliases.en.json',
  'dist-electron/data/log-patterns.ru.json', 'dist-electron/data/log-patterns.en.json',
  'dist-electron/data/campaign-bonuses.json', 'dist-electron/data/league-mechanic-rewards.json',
  'dist-electron/data/town-scenes.json', 'dist-electron/i18n/game-name-catalog.json',
  'dist-electron/i18n/clean-data-translations.en.json'
];
const groups = ['dist', 'dist-electron', 'src/data'];
const excludedRoots = ['scripts', 'tests', 'docs', 'build', '.github', '.git', '.tmp-tests', '.tmp-appdata'];

function filesUnder(root, relative = '') {
  const directory = path.join(root, relative);
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return filesUnder(root, file);
    if (!entry.isFile()) throw new Error(`Unexpected non-regular file: ${file}`);
    return [file];
  });
}

function inspectPackagedApp(projectRoot, appRoot) {
  const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
  const project = readJson(path.join(projectRoot, 'package.json'));
  const lock = readJson(path.join(projectRoot, 'package-lock.json'));
  const packaged = readJson(path.join(appRoot, 'package.json'));
  const problems = [];
  if (packaged.name !== project.name || packaged.version !== project.version || packaged.main !== project.main) {
    problems.push('Packaged name/version/main does not match package.json');
  }
  for (const file of required) {
    const full = path.join(appRoot, file);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile() || fs.statSync(full).size === 0) {
      problems.push(`Missing or empty required file: ${file}`);
    }
  }
  const iconPath = path.join(appRoot, 'favicon.ico');
  if (fs.existsSync(iconPath) && !fs.readFileSync(iconPath).equals(fs.readFileSync(path.join(projectRoot, 'favicon.ico')))) {
    problems.push('Packaged file differs from source: favicon.ico');
  }
  const sizes = {};
  for (const group of groups) {
    if (!fs.existsSync(path.join(projectRoot, group)) || !fs.existsSync(path.join(appRoot, group))) {
      problems.push(`Missing source or packaged directory: ${group}`);
      continue;
    }
    const expected = new Set(filesUnder(projectRoot, group).filter(file => group === 'src/data' ? file.endsWith('.json') : !file.endsWith('.map')));
    const actual = new Set(filesUnder(appRoot, group));
    let bytes = 0;
    for (const file of actual) {
      const content = fs.readFileSync(path.join(appRoot, file));
      bytes += content.length;
      if (!expected.has(file)) problems.push(`Unexpected packaged file: ${file}`);
      else if (!content.equals(fs.readFileSync(path.join(projectRoot, file)))) problems.push(`Packaged file differs from build output: ${file}`);
    }
    for (const file of expected) if (!actual.has(file)) problems.push(`Missing build output: ${file}`);
    sizes[group] = { files: actual.size, bytes };
  }
  for (const root of excludedRoots) if (fs.existsSync(path.join(appRoot, root))) problems.push(`Unexpected packaged directory: ${root}`);
  if (fs.existsSync(path.join(appRoot, 'src'))) {
    for (const entry of fs.readdirSync(path.join(appRoot, 'src'))) if (entry !== 'data') problems.push(`Unexpected packaged source: src/${entry}`);
  }
  for (const name of Object.keys(project.dependencies ?? {})) {
    const manifest = path.join(appRoot, 'node_modules', name, 'package.json');
    const expected = lock.packages[`node_modules/${name}`]?.version;
    if (!fs.existsSync(manifest)) problems.push(`Missing runtime dependency: ${name}`);
    else if (!expected || readJson(manifest).version !== expected) problems.push(`Runtime dependency differs from lockfile: ${name}`);
  }
  for (const name of ['react', 'react-dom', 'scheduler', 'electron', 'electron-builder', 'vite', 'typescript', 'motion', 'framer-motion', 'motion-dom', 'motion-utils', '@floating-ui/react-dom', '@floating-ui/dom', '@floating-ui/core', '@floating-ui/utils', '@rive-app/canvas']) {
    if (!project.dependencies?.[name] && fs.existsSync(path.join(appRoot, 'node_modules', name))) {
      problems.push(`Unexpected build-only dependency: ${name}`);
    }
  }
  if (problems.length) throw new Error(`[check:packaged] ${problems.join('\n[check:packaged] ')}`);
  return sizes;
}

function report(projectRoot, appRoot) {
  const sizes = inspectPackagedApp(projectRoot, appRoot);
  console.log('[check:packaged] Packaged application matches build outputs:');
  for (const [group, size] of Object.entries(sizes)) console.log(`  - ${group}: ${size.files} files, ${(size.bytes / 1024).toFixed(1)} KiB`);
}

// Windows NSIS currently uses asar:false. Check the staging directory before signing/installer creation.
async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  report(path.resolve(__dirname, '..'), path.join(context.appOutDir, 'resources', 'app'));
}
module.exports = afterPack;
module.exports.inspectPackagedApp = inspectPackagedApp;

if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  report(root, path.join(root, 'release', 'win-unpacked', 'resources', 'app'));
}
