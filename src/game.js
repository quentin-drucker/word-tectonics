// The rules, with no drawing: a word grows by one letter per layer, and every step must be a word.
export const insert = (word, gap, letter) => word.slice(0, gap) + letter + word.slice(gap);

// Every word that can rise from `word` with one letter of `row`.
export function moves(word, row, dict) {
  const out = new Map();
  [...row].forEach((letter, i) => {
    for (let gap = 0; gap <= word.length; gap++) {
      const next = insert(word, gap, letter);
      if (dict.has(next) && !out.has(next)) out.set(next, { i, gap, word: next });
    }
  });
  return [...out.values()];
}

// All words reachable after each layer: [Set(seed), Set, ...].
export function reach(word, rows, dict) {
  const layers = [new Set([word])];
  for (const row of rows) {
    const next = new Set();
    for (const w of layers.at(-1)) for (const m of moves(w, row, dict)) next.add(m.word);
    layers.push(next);
  }
  return layers;
}

// The next move on a route to the summit, or null when this ridge is a dead end.
export function hint(word, rows, dict) {
  if (!rows.length) return null;
  return moves(word, rows[0], dict).find(m => rows.length === 1 || hint(m.word, rows.slice(1), dict)) ?? null;
}

// Puzzle files store "seed row row ..." and never the answer.
export const parse = line => { const [seed, ...rows] = line.split(' '); return { seed, rows, size: seed.length + rows.length }; };

// Daily words: number 1 is December 1, 2026, by the player's own calendar.
const EPOCH = Date.UTC(2026, 11, 1), DAY = 864e5;
export const dayNumber = d => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH) / DAY) + 1;
export const dayDate = n => { const u = new Date(EPOCH + (n - 1) * DAY); return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate()); };
// The latest day that has begun anywhere on Earth (UTC+14), so a friend's link works before your own midnight.
export const newestDay = ms => Math.floor((ms + 14 * 36e5 - EPOCH) / DAY) + 1;

// Prepared puzzles first. After the last one the game makes its own, forever: each answer returns in the
// same order, as far apart as possible, under a new set of letters decided by the day number alone.
// The first 28 days are left out of that, because they were not yet arranged for variety.
export const FIRST_ROUND = 28;
export const dailyLine = (list, n, dict) => n <= list.length ? list[n - 1] : remake(list[FIRST_ROUND + (n - 1 - list.length) % (list.length - FIRST_ROUND)], n, dict);

function remake(line, n, dict) {
  let s = Math.imul(n, 0x9e3779b1);
  const rnd = () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2 ** 32; };
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const { seed, rows } = parse(line), needed = [];
  let answer = seed;
  rows.forEach((row, k) => { const m = hint(answer, rows.slice(k), dict); needed.push(row[m.i]); answer = m.word; });
  for (let t = 0; t < 60; t++) {
    const made = needed.slice(0, -1).map(l => shuffle([l, ...shuffle([...'abcdefghiklmnoprstuvwy'].filter(x => x !== l)).slice(0, 4)]).join(''));
    const standing = [...reach(seed, made, dict).at(-1)], last = needed.at(-1);
    // In the last layer, only letters that cannot raise a rival summit.
    const safe = l => standing.every(w => moves(w, l, dict).every(m => m.word === answer));
    if (!safe(last)) continue;
    const quiet = shuffle([...'abcdefghiklmnoprstuvwy'].filter(l => l !== last && safe(l))).slice(0, 4);
    if (quiet.length === 4) return [seed, ...made, shuffle([last, ...quiet]).join('')].join(' ');
  }
  return line; // no new letters fit, so the prepared puzzle returns as it was
}

// The result people share: one square per layer, a bulb where a hint was used, and never a letter.
// Results saved before wrong pushes were counted have no `misses`, so they say nothing about them.
const count = (n, one, many) => n ? `${n} ${n > 1 ? many : one}` : `no ${many}`;
export const score = ({ hints = 0, misses }, and = ' and ') => count(hints, 'hint', 'hints') + (misses === undefined ? '' : and + count(misses, 'wrong push', 'wrong pushes'));
// Fewer hints win, then fewer wrong pushes. A tie goes to `a`.
export function beats(a, b) {
  const x = a.hints ?? 0, y = b.hints ?? 0;
  return x !== y ? x < y : (a.misses ?? Infinity) <= (b.misses ?? Infinity);
}
export function shareText(id, { seed, rows }, result) {
  const lit = Array.isArray(result.lit) ? result.lit : [];
  const layers = ['🟧', '🟩', '🟦', '🟪', '🟥'].slice(0, rows.length).map((s, k) => lit.includes(k) ? '💡' : s).join('');
  return `Word Tectonics, ${id[0] === 'd' ? 'daily' : 'catalog'} word ${id.slice(1)}\n${'🟨'.repeat(seed.length)}${layers}🚩\n${score(result, ', ')}\nhttps://quentin-drucker.github.io/word-tectonics/#${id}`;
}
