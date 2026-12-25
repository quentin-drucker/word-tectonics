// Writes src/words.txt (every word a player may form) and src/puzzles.json.
// Seeded, so it repeats exactly. Changing it after launch changes past daily words.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { insert } from '../src/game.js';
import { SLURS, SKIP } from './blocked.js';
const require = createRequire(import.meta.url);
const lists = require('wordlist-english'), enable = new Set(require('an-array-of-english-words'));

let s = 20261201;
const rnd = () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2 ** 32; };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const level = (...n) => new Set(n.flatMap(k => [...lists['english/' + k], ...lists['english/american/' + k]]).filter(w => /^[a-z]{3,9}$/.test(w) && enable.has(w) && !SLURS.has(w)));
const all = level(10, 20, 35, 40, 50, 55, 60, 70), common = level(10, 20, 35), plain = level(10, 20);
const nice = w => common.has(w) && !SKIP.some(r => r.test(w));
const parents = w => [...new Set([...w].map((_, i) => w.slice(0, i) + w.slice(i + 1)))];

// Words a player can ever stand on, starting from any three- or four-letter word.
const dict = new Set([...all].filter(w => w.length < 5));
for (let n = 5; n <= 9; n++) for (const w of all) if (w.length === n && parents(w).some(p => dict.has(p))) dict.add(w);

const routes = (w, n) => n === 0 ? [[w]] : parents(w).filter(nice).flatMap(p => routes(p, n - 1).map(r => [...r, w]));
const added = (a, b) => { for (let i = 0; i < b.length; i++) if (insert(a, i, b[i]) === b) return b[i]; };

function build(target, layers) {
  let best = null;
  const all = shuffle(routes(target, layers)).slice(0, 10);
  for (const route of all) for (let t = 0; t < 90; t++) {
    let standing = new Set([route[0]]);
    const rows = [], layersReached = [standing];
    for (let k = 0; k < layers; k++) {
      const last = k === layers - 1, must = added(route[k], route[k + 1]);
      const rising = l => [...standing].flatMap(w => [...Array(w.length + 1)].map((_, g) => insert(w, g, l))).filter(w => dict.has(w));
      const row = new Set([must]);
      if (last) {
        // Only letters that cannot raise a rival summit.
        if (rising(must).some(w => w !== target)) break;
        for (const l of shuffle([...'abcdefghiklmnoprstuvwy']).concat([...'zxjq'])) if (row.size < 5 && !rising(l).some(w => w !== target)) row.add(l);
      } else {
        // Tempting letters that also make common words, then anything. Fewer of them on later tries.
        const tempting = shuffle([...'abcdefghiklmnoprstuvwy'].filter(l => [...Array(route[k].length + 1)].some((_, g) => common.has(insert(route[k], g, l)))));
        for (const l of [...tempting.slice(0, 3 - Math.floor(t / 30)), ...shuffle([...'aeioulnrstdgbcmpfhvwyk'])]) if (row.size < 5) row.add(l);
      }
      rows.push(shuffle([...row]).join(''));
      standing = new Set([...row].flatMap(rising));
      layersReached.push(standing);
    }
    if (rows.length < layers || rows.at(-1).length < 5 || standing.size !== 1 || /[zxjq].*[zxjq].*[zxjq]/.test(rows.at(-1))) continue;
    const score = layersReached.slice(1, -1).reduce((n, set) => n + [...set].filter(w => common.has(w)).length, 0) + rnd();
    if (!best || score > best.score) best = { score, line: [route[0], ...rows].join(' '), target };
  }
  return best;
}

const pools = { 2: [], 3: [], 4: [], 5: [] };
const used = new Set();
for (const layers of [5, 4, 3, 2]) {
  const words = shuffle([...(layers === 2 ? plain : common)].filter(w => nice(w) && !used.has(w) && (w.length === layers + 3 || w.length === layers + 4)));
  // Well-known words first, and roots before -ed and -ing forms.
  words.sort((a, b) => (plain.has(b) - plain.has(a)) * 2 + /(ed|ing|er)$/.test(a) - /(ed|ing|er)$/.test(b));
  for (const w of words) {
    if (pools[layers].length >= { 2: 160, 3: 640, 4: 420, 5: 200 }[layers]) break;
    const p = build(w, layers);
    if (p) { pools[layers].push(p); used.add(w); }
  }
}
// Every week climbs: Monday to Wednesday 3 layers, Thursday to Saturday 4, every other Sunday 5. December 1, 2026 is a Tuesday.
const take = Object.fromEntries([3, 4, 5].map(k => [k, pools[k].slice(0, { 3: 156, 4: 182, 5: 26 }[k])]));
const daily = [];
for (let n = 0; ; n++) {
  const day = (n + 2) % 7, k = day === 0 ? (Math.floor(n / 7) % 2 ? 4 : 5) : day < 4 ? 3 : 4;
  if (!take[k].length || daily.length === 364) break;
  daily.push(take[k].shift());
}
const inDaily = new Set(daily.map(p => p.target));
const catalog = [2, 3, 4, 5].flatMap(k => pools[k].filter(p => !inDaily.has(p.target)));
writeFileSync('src/words.txt', [...dict].sort().join(' '));
writeFileSync('src/puzzles.json', JSON.stringify({ daily: daily.map(p => p.line), catalog: catalog.map(p => p.line) }, null, 0).replaceAll('","', '",\n"'));
if (process.argv[2]) writeFileSync(process.argv[2], [daily, catalog].map(l => l.map(p => p.target).join(' ')).join('\n\n'));
console.log({ dict: dict.size, pools: Object.values(pools).map(p => p.length), daily: daily.length, catalog: catalog.length });
