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
// 52 weeks of words, then the list starts over.
export const dailyLine = (list, n) => list[(n - 1) % list.length];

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
