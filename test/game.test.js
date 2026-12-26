import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { insert, moves, reach, hint, parse, dayNumber, dayDate, newestDay, dailyLine, shareText, beats } from '../src/game.js';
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
  assert.equal(new Set(summits.slice(0, daily.length)).size, daily.length, 'no daily answer appears twice');
  assert.equal(new Set([...summits.slice(0, 593), ...summits.slice(daily.length)]).size, 593 + catalog.length, 'catalog words stay out of the first 593 days');
});
test('published puzzles never change, so past days and saved games stay valid', () => {
  const print = list => createHash('sha256').update(list.join('\n')).digest('hex').slice(0, 16);
  assert.equal(print(daily.slice(0, 1925)), '1c18715aa15144b8');
  assert.equal(print(catalog), 'fee79236f4bae120');
});
test('after the prepared days, new ones are made: valid, repeatable, on the same weekday, with new letters', () => {
  let changed = 0;
  for (let n = daily.length + 1; n <= daily.length + 1500; n++) {
    const line = dailyLine(daily, n, dict), old = daily[n - 1 - daily.length], p = parse(line), q = parse(old);
    assert.equal(line, dailyLine(daily, n, dict));
    assert.ok(p.rows.every(r => /^[a-z]{5}$/.test(r) && new Set(r).size === 5), line);
    const top = [...reach(p.seed, p.rows, dict).at(-1)];
    assert.deepEqual(top, [...reach(q.seed, q.rows, dict).at(-1)], line);
    assert.equal(top.length, 1, line);
    changed += line !== old;
  }
  assert.ok(changed > 1450, `${changed} of 1500 got new letters`);
  assert.notEqual(dailyLine(daily, daily.length + 1, dict), dailyLine(daily, 2 * daily.length + 1, dict));
});
test('a link opens as soon as its day has begun somewhere on Earth', () => {
  assert.equal(newestDay(Date.UTC(2026, 11, 25, 9, 59)), 25);
  assert.equal(newestDay(Date.UTC(2026, 11, 25, 10, 0)), 26);
});
test('there are years of daily words and a large catalog', () => {
  assert.ok(daily.length >= 1800 && daily.length % 7 === 0);
  assert.ok(catalog.length >= 500);
});
test('a dead end gives no hint', () => assert.equal(hint('tin', ['q', 'h'], dict), null));
test('days count by the local calendar and survive clock changes', () => {
  assert.equal(dayNumber(new Date(2026, 11, 1, 0, 1)), 1);
  assert.equal(dayNumber(new Date(2026, 11, 25, 23, 59)), 25);
  for (let n = 1; n < 900; n++) assert.equal(dayNumber(dayDate(n)), n);
  assert.equal(dailyLine(daily, 365, dict), daily[364]);
});
test('a shared result shows hinted layers and links to the word without spelling it', () => {
  const p = parse('ton abcdr hefgi yjklm');
  assert.equal(shareText('d25', p, { hints: 1, misses: 2, lit: [1] }), 'Word Tectonics, daily word 25\n🟨🟨🟨🟧💡🟦🚩\n1 hint, 2 wrong pushes\nhttps://quentin-drucker.github.io/word-tectonics/#d25');
  assert.match(shareText('c7', p, { hints: 0, misses: 0 }), /catalog word 7\n🟨🟨🟨🟧🟩🟦🚩\nno hints, no wrong pushes\n.*#c7$/);
  assert.match(shareText('c7', p, { hints: 0 }), /🚩\nno hints\nhttps/, 'an older result does not claim zero wrong pushes');
});
test('the best result has the fewest hints, then the fewest wrong pushes', () => {
  assert.ok(beats({ hints: 0, misses: 9 }, { hints: 1, misses: 0 }));
  assert.ok(!beats({ hints: 1, misses: 3 }, { hints: 1, misses: 2 }));
  assert.ok(beats({ hints: 1, misses: 2 }, { hints: 1, misses: 2 }));
  assert.ok(beats({ hints: 1, misses: 5 }, { hints: 1 }), 'a counted result replaces an older uncounted one');
});
