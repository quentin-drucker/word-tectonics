import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { insert, moves, reach, hint, parse, dayNumber, dayDate, newestDay, FIRST_ROUND, dailyLine, shareText, beats } from '../src/game.js';
const dict = new Set(readFileSync(new URL('../src/words.txt', import.meta.url), 'utf8').split(' '));
const { daily, catalog } = JSON.parse(readFileSync(new URL('../src/puzzles.json', import.meta.url)));

test('a letter rises into any crack, ends included', () => {
  assert.equal(insert('tin', 0, 's'), 'stin');
  assert.equal(insert('tin', 3, 'y'), 'tiny');
  assert.deepEqual(moves('tin', 'hq', dict).map(m => m.word), ['thin']);
});
test('every puzzle has exactly one summit, and hints alone reach it', () => {
  const summits = [];
  for (const line of [...daily, ...catalog]) {
    const p = parse(line);
    assert.ok(dict.has(p.seed) && p.rows.every(r => /^[a-z]{5}$/.test(r) && new Set(r).size === 5), line);
    const top = [...reach(p.seed, p.rows, dict).at(-1)];
    assert.equal(top.length, 1, line);
    let word = p.seed;
    p.rows.forEach((r, k) => { word = hint(word, p.rows.slice(k), dict).word; });
    assert.equal(word, top[0]);
    summits.push(word);
  }
  assert.equal(new Set(summits).size, summits.length, 'no answer appears twice, in the days or the catalog');
});
test('published puzzles never change, so past days and saved games stay valid', () => {
  const print = list => createHash('sha256').update(list.join('\n')).digest('hex').slice(0, 16);
  assert.equal(print(daily.slice(0, 980)), '54cb69155e393e54');
  assert.equal(print(catalog), 'fee79236f4bae120');
});
test('after the prepared days, new ones are made: valid, repeatable, on the same weekday, with new letters', () => {
  let changed = 0;
  for (let n = daily.length + 1; n <= daily.length + 1500; n++) {
    const line = dailyLine(daily, n, dict), old = daily[FIRST_ROUND + (n - 1 - daily.length) % (daily.length - FIRST_ROUND)], p = parse(line), q = parse(old);
    assert.equal(line, dailyLine(daily, n, dict));
    assert.ok(p.rows.every(r => /^[a-z]{5}$/.test(r) && new Set(r).size === 5), line);
    const top = [...reach(p.seed, p.rows, dict).at(-1)];
    assert.deepEqual(top, [...reach(q.seed, q.rows, dict).at(-1)], line);
    assert.equal(top.length, 1, line);
    changed += line !== old;
  }
  assert.ok(changed > 1450, `${changed} of 1500 got new letters`);
  assert.notEqual(dailyLine(daily, daily.length + 1, dict), dailyLine(daily, 2 * daily.length + 1 - FIRST_ROUND, dict));
});
test('days feel different: no word returns within 100 days, and close answers do not look alike', () => {
  const routes = daily.map(line => { const { seed, rows } = parse(line), out = [seed]; rows.forEach((_, k) => out.push(hint(out.at(-1), rows.slice(k), dict).word)); return out; });
  const last = new Map();
  routes.forEach((r, n) => { for (const w of r) { if (n >= FIRST_ROUND && last.has(w)) assert.ok(n - last.get(w) >= 100, `${w} on days ${last.get(w) + 1} and ${n + 1}`); last.set(w, n); } });
  const apart = (a, b) => { // letters changed, added or dropped
    let row = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); row = next; }
    return row[b.length];
  };
  assert.equal(apart('barring', 'bearing'), 2); // these two fell on neighboring days before this rule
  for (let n = FIRST_ROUND; n < daily.length; n++) for (let m = Math.max(0, n - 100); m < n; m++) {
    const [a, b] = [routes[m].at(-1), routes[n].at(-1)], near = n - m <= (b.length > 6 ? 45 : 10);
    assert.ok(apart(a, b) > (near ? 2 : 1), `${a} and ${b}, ${n - m} days apart`);
  }
});
test('a link opens as soon as its day has begun somewhere on Earth', () => {
  assert.equal(newestDay(Date.UTC(2026, 11, 25, 9, 59)), 25);
  assert.equal(newestDay(Date.UTC(2026, 11, 25, 10, 0)), 26);
});
test('there are years of daily words and a large catalog', () => {
  assert.ok(daily.length >= 900 && daily.length % 7 === 0);
  assert.ok(catalog.length >= 500);
});
test('a dead end gives no hint', () => assert.equal(hint('tin', ['q', 'h'], dict), null));
test('days count by the local calendar and survive clock changes', () => {
  assert.equal(dayNumber(new Date(2026, 11, 1, 0, 1)), 1);
  assert.equal(dayNumber(new Date(2026, 11, 25, 23, 59)), 25);
  for (let n = 1; n < 900; n++) assert.equal(dayNumber(dayDate(n)), n);
  assert.equal(dailyLine(daily, 365, dict), daily[364]);
});
test('a shared result shows how each step went and links to the word without spelling it', () => {
  const p = parse('ton abcdr hefgi yjklm'), text = shareText('d25', p, { hints: 1, misses: 2, lit: [2], slips: [0, 2, 0] });
  assert.equal(text, '⛰️ Word Tectonics, Dec 25\nI grew TON into a 6-letter word, one letter at a time.\n\n1️⃣ 🟩\n2️⃣ 🟥🟥🟩\n3️⃣ 💡🟩\n\n🟥 2 wrong tries  💡 1 hint\n\nCan you find it? https://quentin-drucker.github.io/word-tectonics/#d25');
  assert.match(shareText('c7', p, { hints: 0, misses: 0, lit: [], slips: [] }), /catalog word 7\n[^]*1️⃣ 🟩\n2️⃣ 🟩\n3️⃣ 🟩\n\n🏆 No wrong tries, no hints\n[^]*#c7$/);
  assert.match(shareText('c7', p, { hints: 0, misses: 9, slips: [9] }), /1️⃣ 🟥×9 🟩/);
  const older = shareText('c7', p, { hints: 1, misses: 2, lit: [0] });
  assert.ok(!older.includes('1️⃣') && older.includes('🟥 2 wrong tries  💡 1 hint'), 'an older result does not guess which step went wrong');
  assert.ok(!shareText('c7', p, { hints: 1 }).includes('wrong'), 'nor claim zero wrong tries');
});
test('the best result has the fewest hints, then the fewest wrong pushes', () => {
  assert.ok(beats({ hints: 0, misses: 9 }, { hints: 1, misses: 0 }));
  assert.ok(!beats({ hints: 1, misses: 3 }, { hints: 1, misses: 2 }));
  assert.ok(beats({ hints: 1, misses: 2 }, { hints: 1, misses: 2 }));
  assert.ok(beats({ hints: 1, misses: 5 }, { hints: 1 }), 'a counted result replaces an older uncounted one');
});
