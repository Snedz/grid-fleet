import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'server/build');
mkdirSync(outDir, { recursive: true });

await esbuild.build({
  absWorkingDir: root,
  entryPoints: ['server/src/rules-entry.js'],
  bundle: true,
  outfile: 'server/build/rules.modern.js',
  format: 'iife',
  globalName: 'GridFleetRules',
  platform: 'neutral',
  target: 'es2015',
  legalComments: 'none',
});

const tsc = resolve(root, 'node_modules/typescript/lib/tsc.js');
execFileSync(process.execPath, [
  tsc,
  '--target', 'ES5',
  '--module', 'None',
  '--allowJs',
  '--outFile', resolve(outDir, 'rules.js'),
  '--lib', 'ES5',
  '--skipLibCheck',
  '--removeComments',
  resolve(outDir, 'rules.modern.js'),
], { cwd: root, stdio: 'inherit' });

execFileSync(process.execPath, [tsc, '-p', 'server/tsconfig.json'], {
  cwd: root,
  stdio: 'inherit',
});

const rules = readFileSync(resolve(outDir, 'rules.js'), 'utf8');
const handlers = readFileSync(resolve(outDir, 'handlers.js'), 'utf8');
writeFileSync(resolve(outDir, 'index.js'), rules + '\n' + handlers + '\n');
