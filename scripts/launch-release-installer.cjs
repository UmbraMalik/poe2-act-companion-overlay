const { spawnSync, spawn } = require('node:child_process');
const path = require('node:path');
const pkg = require('../package.json');

// Explicit opt-in: never launch an installer during CI or a normal build.
if (process.platform !== 'win32') {
  console.error('The Windows installer can only be launched on Windows.');
  process.exit(1);
}
const verified = spawnSync(process.execPath, [path.join(__dirname, 'check-release-files.cjs')], { stdio: 'inherit' });
if (verified.status !== 0) process.exit(verified.status ?? 1);
const exe = path.join(__dirname, '..', 'release', pkg.build.artifactName.replace('${version}', pkg.version).replace('${ext}', 'exe'));
// No shell expansion, no newest-file guessing, and no PowerShell quoting.
const child = spawn(exe, [], { detached: true, stdio: 'ignore', shell: false });
child.once('error', error => { console.error('Could not launch installer:', error.message); process.exitCode = 1; });
child.once('spawn', () => child.unref());
