// Builds the game into one self-contained page (dist/index.html), or the headless tools with --tools.
import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
mkdirSync('dist', { recursive: true });
if (process.argv.includes('--tools')) {
  for (const t of ['train', 'measure', 'arena', 'motion', 'stand']) if (existsSync(`tools/${t}.ts`)) await esbuild.build({ entryPoints: [`tools/${t}.ts`], bundle: true, platform: 'node', format: 'cjs', loader: { '.json': 'json' }, outfile: `dist/${t}.cjs`, target: 'node20', logLevel: 'warning' });
  process.exit(0);
}
const js = await esbuild.build({ entryPoints: ['src/client/main.ts'], bundle: true, format: 'iife', write: false, minify: !process.argv.includes('--dev'), target: 'es2020', logLevel: 'warning', loader: { '.glb': 'base64', '.mp3': 'base64', '.webp': 'dataurl', '.jpg': 'dataurl' } });
const html = readFileSync('src/client/index.html', 'utf8').replace('/*__CSS__*/', () => readFileSync('src/client/style.css', 'utf8')).replace('/*__JS__*/', () => js.outputFiles[0].text.replace(/<\/script/g, '<\\/script'));
writeFileSync('dist/index.html', html);
console.log(`dist/index.html  ${(html.length / 1024).toFixed(0)} KB`);
