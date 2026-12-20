// Fast runner for TypeScript simulation scripts using Vite's bundled esbuild
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const entry = process.argv[2] || 'sim/balanceSim.ts';
const extraArgs = process.argv.slice(3);
const outFile = path.resolve('sim/.sim_bundle.mjs');

await build({
  entryPoints: [path.resolve(entry)],
  outfile: outFile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: false,
  logLevel: 'silent'
});

process.argv = [process.argv[0], outFile, ...extraArgs];
await import(pathToFileURL(outFile).href + '?t=' + Date.now());
try {
  fs.unlinkSync(outFile);
} catch {
  // ignore cleanup errors
}
