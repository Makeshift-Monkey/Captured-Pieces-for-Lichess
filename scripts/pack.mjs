/*
 * Builds a clean, store-ready ZIP in dist/ containing only runtime files.
 * Usage: node scripts/pack.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));

if (packageJson.version !== manifest.version) {
  console.error(`Version mismatch: package.json ${packageJson.version} vs manifest.json ${manifest.version}`);
  process.exit(1);
}

const distDir = path.join(root, 'dist');
const stageName = 'captured-pieces-for-lichess';
const stageDir = path.join(distDir, stageName);
const zipPath = path.join(distDir, `${stageName}-v${manifest.version}.zip`);

fs.rmSync(stageDir, { recursive: true, force: true });
fs.mkdirSync(stageDir, { recursive: true });
fs.rmSync(zipPath, { force: true });

const files = ['manifest.json', 'popup.html', 'LICENSE', 'THIRD-PARTY-NOTICES.md'];
const dirs = ['src', 'icons'];

for (const file of files) {
  fs.copyFileSync(path.join(root, file), path.join(stageDir, file));
}
for (const dir of dirs) {
  fs.cpSync(path.join(root, dir), path.join(stageDir, dir), { recursive: true });
}
// The SVG is a design source, not needed at runtime.
fs.rmSync(path.join(stageDir, 'icons', 'icon.svg'), { force: true });

let result;
if (process.platform === 'win32') {
  result = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `Compress-Archive -Path '${stageDir}\\*' -DestinationPath '${zipPath}' -Force`
    ],
    { stdio: 'inherit' }
  );
} else {
  result = spawnSync('zip', ['-r', zipPath, '.'], { cwd: stageDir, stdio: 'inherit' });
}

if (result.status !== 0) {
  console.error('Failed to create ZIP archive.');
  process.exit(result.status || 1);
}

console.log(`Packed ${path.relative(root, zipPath)}`);
