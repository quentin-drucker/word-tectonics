// Writes src/words.txt (every word a player may form) and src/puzzles.json.
// Seeded, so it repeats exactly. Changing it changes published puzzles; a test catches that. Only append.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { insert, hint, parse } from '../src/game.js';
import { SLURS, SKIP, DROP } from './blocked.js';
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

function build(target, layers, all = shuffle(routes(target, layers)).slice(0, 10), tries = 90) {
  let best = null;
  for (const route of all) for (let t = 0; t < tries && !(t >= 90 && best); t++) {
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
      } else if (t >= 90) {
        // Stubborn words: decoys that raise few words, so fewer rivals reach the last layer.
        for (const l of shuffle([...'abcdefghiklmnoprstuvwyzxjq']).map(l => [rising(l).length + 2 * rnd() + 2 * 'zxjq'.includes(l), l]).sort((a, b) => a[0] - b[0]).map(x => x[1])) if (row.size < 5) row.add(l);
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

// Everything above is frozen: it must keep producing the first 28 days and the catalog.
// Day 29 on is a schedule built for variety. The same word, as an answer or as a step, stays away for
// GAP days, answers from one family (crumble, crumbled) appear once, look-alikes keep their distance,
// and the letters a player must find change from day to day.
const KEEP = 28, GAP = 100, LAST = 980;
const wide = level(10, 20, 35, 40, 50);
const fine = (w, set) => set.has(w) && dict.has(w) && !DROP.has(w) && !SKIP.some(r => r.test(w));
const trails = (w, n) => n === 0 ? (w.length < 6 ? [[w]] : []) : parents(w).filter(p => p.length > 2 && fine(p, wide)).flatMap(p => trails(p, n - 1).map(r => [...r, w]));
const family = w => w.replace(/(ing|ed|er|ly|y|e)$/, '').replace(/(.)\1$/, '$1').replace(/i$/, '');
const apart = (a, b) => { // letters changed, added or dropped
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); row = next; }
  return row[b.length];
};
const letters = r => r.slice(1).map((w, k) => added(r[k], w)), ending = w => w.match(/(ing|ed|er|y)$/)?.[0];
const inCatalog = new Set(catalog.map(p => p.target));
daily.length = KEEP;

const seen = new Map(), history = []; // word -> days it was used; and each day's route
const record = r => { r.forEach(w => seen.set(w, [...seen.get(w) ?? [], history.length])); history.push(r); };
// The route the game's own hints show.
const route = line => { const { seed, rows } = parse(line), out = [seed]; rows.forEach((_, k) => out.push(hint(out.at(-1), rows.slice(k), dict).word)); return out; };
for (const { line } of daily) record(route(line));
const bench = new Map();
for (const w of shuffle([...wide].filter(w => fine(w, wide) && !inCatalog.has(w)).sort())) {
  const by = {};
  for (const n of [2, 3, 4, 5]) { const t = shuffle(trails(w, n)); if (t.length) by[n] = t; }
  const top = Math.max(0, ...Object.keys(by));
  if (top) bench.set(w, { by, top, stem: family(w) });
}
for (const [w] of bench) if (history.some(r => family(r.at(-1)) === family(w))) bench.delete(w);
const rare = r => r.filter(w => !common.has(w)).length;
// Layers wanted from Sunday to Saturday, in two alternating weeks, then what to accept instead.
const WEEKS = [[5, 2, 2, 3, 2, 3, 4], [4, 2, 2, 2, 2, 3, 3]], INSTEAD = { 5: [4, 3, 2], 4: [3, 5, 2], 3: [4, 2], 2: [3] };
const failed = new Set();
while (history.length < LAST) {
  const n = history.length, day = (n + 2) % 7, recent = history.slice(-GAP).map(r => r.at(-1)).reverse();
  let pick = null;
  const want = WEEKS[Math.floor((n + 2) / 7) % 2][day], fresh = r => r.every(x => { const u = seen.get(x); if (!u) return true; const first = u.find(d => d >= KEEP); return n - u.at(-1) >= GAP && (first === undefined || first - KEEP + LAST - n >= GAP); }); // the second test covers the join to the next round
  for (const k of [want, ...INSTEAD[want]]) {
    const options = [];
    for (const [w, c] of bench) if (c.by[k]) {
      const near = recent.findIndex((a, d) => Math.abs(a.length - w.length) < 3 && apart(a, w) <= (d < (w.length > 6 ? 45 : 10) ? 2 : 1));
      if (near >= 0 || (ending(w) && ending(w) === ending(recent[0]))) continue;
      const yesterday = letters(history.at(-1));
      for (const r of c.by[k]) {
        if (failed.has(r.join())) continue;
        if (!fresh(r)) continue;
        const uses = r.map(x => seen.get(x) ?? []);
        const same = letters(r).filter((l, i) => yesterday.includes(l)).length;
        options.push([uses.reduce((t, u) => t + u.length * 3, 0) + rare(r) + same + (letters(r).at(-1) === yesterday.at(-1)) * 3 + (c.top - k) * 5 + rnd(), r]);
      }
    }
    options.sort((a, b) => a[0] - b[0]);
    for (const [, r] of options) {
      const p = build(r.at(-1), k, [r], 240);
      if (!p) { failed.add(r.join()); continue; }
      const shown = route(p.line);
      if (fresh(shown)) { pick = { p, r: shown }; break; }
    }
    if (pick) break;
  }
  if (!pick) break;
  daily.push(pick.p); record(pick.r);
  const stem = family(pick.r.at(-1));
  for (const [w, c] of bench) if (c.stem === stem) bench.delete(w);
}
daily.length -= daily.length % 7; // whole weeks, so later rounds keep their easy and hard days
writeFileSync('src/words.txt', [...dict].sort().join(' '));
writeFileSync('src/puzzles.json', JSON.stringify({ daily: daily.map(p => p.line), catalog: catalog.map(p => p.line) }, null, 0).replaceAll('","', '",\n"'));
if (process.argv[2]) writeFileSync(process.argv[2], [daily, catalog].map(l => l.map(p => p.target).join(' ')).join('\n\n'));
console.log({ dict: dict.size, pools: Object.values(pools).map(p => p.length), bench: bench.size, daily: daily.length, catalog: catalog.length });
