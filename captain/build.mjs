// Builds the game into one self-contained page (dist/index.html), or the headless tools with --tools.
import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib'; import { createHash } from 'node:crypto'; import { execSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
// models travel zipped; the browser unpacks them (DecompressionStream)
const zipped = { name: 'zipped', setup(b) { b.onLoad({ filter: /\.(glb|bin)$/ }, a => ({ contents: `export default ${JSON.stringify(gzipSync(readFileSync(a.path), { level: 9 }).toString('base64'))}`, loader: 'js' })); } };
const MARK = '@@BUILD@@@@@@@@@', git = c => { try { return execSync(`git ${c}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
/** The finished page. Its number is the fingerprint of the code, a dash, and the commit it was built on; the log carries it, so that tools/where.mjs can find its way back. */
export async function page({ map = false, dev = false } = {}) {
  const js = await esbuild.build({ entryPoints: ['src/client/main.ts'], bundle: true, format: 'iife', plugins: [zipped], write: false, outdir: 'dist', minify: !dev, sourcemap: map ? 'external' : false, sourcesContent: false, target: 'es2020', logLevel: 'warning', loader: { '.mp3': 'base64', '.webp': 'dataurl', '.jpg': 'dataurl' } });
  const code = js.outputFiles.find(f => f.path.endsWith('.js')).text, id = `${createHash('sha1').update(code).digest('hex').slice(0, 7)}-${git('rev-parse --short=7 HEAD') || 'nocommt'}`.padEnd(MARK.length); if (id.length !== MARK.length) throw new Error('the build number must be as long as its placeholder');
  const html = readFileSync('src/client/index.html', 'utf8').replace('/*__CSS__*/', () => readFileSync('src/client/style.css', 'utf8')).replace('/*__JS__*/', () => code.replace(MARK, id).replace(/<\/script/g, '<\\/script')); return { html, id, map: map ? js.outputFiles.find(f => f.path.endsWith('.map')).text : '' };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync('dist', { recursive: true });
  if (process.argv.includes('--tools')) {
    for (const t of ['train', 'measure', 'arena', 'motion', 'states', 'seat', 'blows', 'stand', 'ride', 'hold', 'army', 'lead', 'mind', 'manual', 'power']) if (existsSync(`tools/${t}.ts`)) await esbuild.build({ entryPoints: [`tools/${t}.ts`], bundle: true, platform: 'node', format: 'cjs', loader: { '.json': 'json' }, outfile: `dist/${t}.cjs`, target: 'node20', logLevel: 'warning' });
  } else { const P = await page({ dev: process.argv.includes('--dev') }); writeFileSync('dist/index.html', P.html); console.log(`dist/index.html  ${(P.html.length / 1024).toFixed(0)} KB  build ${P.id.trim()}`); }
}
