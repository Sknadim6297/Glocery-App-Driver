/**
 * Restores React Native LogBox PNG assets when missing from node_modules.
 * Some Windows environments strip these files; Metro then fails iOS/Android bundles.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = join(root, 'scripts', 'assets', 'LogBoxImages');
const destDir = join(
  root,
  'node_modules',
  'react-native',
  'Libraries',
  'LogBox',
  'UI',
  'LogBoxImages',
);

const required = [
  'alert-triangle.png',
  'chevron-left.png',
  'chevron-right.png',
  'close.png',
  'loader.png',
];

function needsRestore() {
  if (!existsSync(destDir)) return true;
  return required.some((name) => !existsSync(join(destDir, name)));
}

if (!existsSync(sourceDir)) {
  console.warn('[ensure-logbox-images] vendor folder missing:', sourceDir);
  process.exit(0);
}

if (!existsSync(join(root, 'node_modules', 'react-native'))) {
  process.exit(0);
}

if (!needsRestore()) {
  process.exit(0);
}

mkdirSync(destDir, { recursive: true });
for (const name of readdirSync(sourceDir)) {
  copyFileSync(join(sourceDir, name), join(destDir, name));
}
console.log('[ensure-logbox-images] restored LogBoxImages into react-native');
