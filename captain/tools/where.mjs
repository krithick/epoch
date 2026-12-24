// Turns the positions in a copied log back into places in the source:  node tools/where.mjs log.txt
// The log names the build it came from. If that is not the build of these files, say so: check out the commit named in it (the part after the dash) first.
import { readFileSync } from 'node:fs'; import { SourceMap } from 'node:module'; import { page } from '../build.mjs';
const log = readFileSync(process.argv[2] || 0, 'utf8'), P = await page({ map: true }), id = /build (\S+)/.exec(log)?.[1] ?? '?', an = /anchor (\d+):(\d+)/.exec(log); console.log(`log: build ${id}   here: build ${P.id.trim()}`); if (id.slice(0, 7) !== P.id.slice(0, 7)) console.log(`NOT THE SAME BUILD, the places below may be wrong. Try: git checkout ${id.slice(8, 15)}`);
const lines = P.html.split('\n'), first = lines.findIndex(l => l.startsWith('<script>')), map = new SourceMap(JSON.parse(P.map));
// The page may have been given extra lines by whoever serves it; the anchor tells by how many.
let off = 0; if (an) { const l = lines.findIndex(x => x.includes('Error("anchor")')); if (l >= 0) off = +an[1] - 1 - l; } if (off) console.log(`(served with ${off} extra lines)`);
const place = (l, c) => { l -= 1 + off + first; if (l < 0) return null; if (l === 0) c -= '<script>'.length; const e = map.findEntry(l, c - 1); return e?.originalSource ? `${e.originalSource.replace(/^(\.\.\/)*/, '')}:${e.originalLine + 1}:${e.originalColumn + 1}${e.name ? ` (${e.name})` : ''}` : null; };
console.log(log.split('\n').map(l => l.replace(/(?:https?|file|blob|about):[^\s|)]*?:(\d+):(\d+)/g, (m, a, b) => place(+a, +b) ?? m)).filter(l => /ERROR|:\d+:\d+/.test(l) && !/anchor/.test(l)).join('\n') || 'No positions in this log.');
