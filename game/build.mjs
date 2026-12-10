// Builds the prototype into one self-contained HTML page (dist/index.html),
// or the headless AI arena (dist/arena.cjs) with --arena.
import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

mkdirSync('dist', { recursive: true });

if (process.argv.includes('--arena')) {
  await esbuild.build({ entryPoints: ['tools/arena.ts'], bundle: true, platform: 'node', format: 'cjs', outfile: 'dist/arena.cjs', target: 'node18', logLevel: 'warning' });
  await esbuild.build({ entryPoints: ['tools/camp.ts'], bundle: true, platform: 'node', format: 'cjs', outfile: 'dist/camp.cjs', target: 'node18', logLevel: 'warning' });
  await esbuild.build({ entryPoints: ['tools/scen.ts'], bundle: true, platform: 'node', format: 'cjs', outfile: 'dist/scen.cjs', target: 'node18', logLevel: 'warning' });
  process.exit(0);
}

const minify = !process.argv.includes('--dev');
// The simulation is bundled on its own and embedded as text, then started as a Web Worker from a blob URL.
const worker = await esbuild.build({ entryPoints: ['src/worker.ts'], bundle: true, format: 'iife', write: false, minify, target: 'es2020', logLevel: 'warning' });
const workerSrc = worker.outputFiles[0].text;
const client = await esbuild.build({
  entryPoints: ['src/client/main.ts'], bundle: true, format: 'iife', write: false, minify, target: 'es2020', logLevel: 'warning',
  define: { __WORKER_SRC__: JSON.stringify(workerSrc) },
});
const html = readFileSync('src/client/index.html', 'utf8')
  .replace('/*__CSS__*/', readFileSync('src/client/style.css', 'utf8'))
  .replace('/*__JS__*/', () => client.outputFiles[0].text.replace(/<\/script/g, '<\\/script'));
writeFileSync('dist/index.html', html);
console.log(`dist/index.html  ${(html.length / 1024).toFixed(0)} KB`);
