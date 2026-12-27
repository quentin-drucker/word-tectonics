import '@fontsource-variable/overpass/wght.css';
import '@fontsource/libre-caslon-text/400-italic.css';
import './style.css';
import words from './words.txt?raw';
import puzzles from './puzzles.json';
import { insert, moves, hint, parse, dayNumber, dayDate, newestDay, dailyLine, score, beats, shareText } from './game.js';
import { createWorld, gapX } from './world.js';
import { ROCKS } from './rocks.js';
import { sound, wakeSound, setSound, grinding, stone, quake, thud, tick, summit } from './sound.js';

const $ = id => document.getElementById(id);
const dict = new Set(words.split(' '));
const HEIGHTS = { 2: 'Hills', 3: 'Ridges', 4: 'Peaks', 5: 'Giants' };
const FIRST = ['zero', 'one', 'two', 'three', 'four', 'five'];

// Saved in this browser: finished climbs, half-finished ones, and the sound switch.
const KEY = 'word-tectonics';
let newcomer = false, save = { done: {}, open: {}, mute: false };
try { newcomer = localStorage.getItem(KEY) === null; save = { ...save, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* first visit or blocked storage */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* play on without saving */ } };

const today = () => Math.max(1, dayNumber(new Date()));
const made = new Map();
function lineOf(id) {
  const n = +id.slice(1);
  if (id[0] === 'c') return puzzles.catalog[n - 1];
  if (!made.has(n)) made.set(n, dailyLine(puzzles.daily, n, dict));
  return made.get(n);
}
const headDate = n => dayDate(n).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
const longDate = n => dayDate(n).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

let id, puzzle, path = [], cleared = null, hints = 0, misses = 0, lit = [], slips = [], sel = { i: 2, g: 0 }, hinted = '';

// Replay a path of [letter index, crack] pairs into colored letters. A damaged save simply stops early.
function climb(p, steps) {
  let letters = [...p.seed].map(letter => ({ letter, rock: 0 })), word = p.seed;
  const list = [word], uplifts = [];
  for (const [k, [i, g]] of (Array.isArray(steps) ? steps : []).entries()) {
    const letter = p.rows[k]?.[i], next = letter && g >= 0 && g <= word.length ? insert(word, g, letter) : '';
    if (!dict.has(next)) break;
    uplifts.push(gapX(g, word.length));
    letters = [...letters.slice(0, g), { letter, rock: k + 1 }, ...letters.slice(g)]; word = next; list.push(word);
  }
  return { letters, word, list, uplifts };
}
const now = () => climb(puzzle, path);
const isDone = () => path.length === puzzle.rows.length;
const finished = key => !!save.done[key] && !save.done[key].revealed;
const answerOf = key => save.done[key] && climb(parse(lineOf(key)), save.done[key].path).word;
function scene() {
  const c = now();
  return { word: c.letters, rows: puzzle.rows.slice(path.length).map((letters, k) => ({ letters, rock: path.length + k + 1 })), uplifts: c.uplifts, layers: puzzle.rows.length, done: isDone(), i: sel.i, g: sel.g };
}

const still = matchMedia('(prefers-reduced-motion: reduce)');
setSound(!save.mute);
await Promise.all([document.fonts.load('800 100px "Overpass Variable"'), document.fonts.load('italic 48px "Libre Caslon Text"')]);
const canvas = $('stage');
const world = createWorld(canvas, { calm: () => still.matches, onGrind: grinding });

function rest() { sel = { i: 2, g: Math.floor(now().word.length / 2) }; }
function open(next) {
  id = next; puzzle = parse(lineOf(id)); cleared = null; hinted = '';
  const saved = save.open[id] ?? save.done[id]; hints = saved?.hints ?? 0; lit = Array.isArray(saved?.lit) ? saved.lit : []; slips = Array.isArray(saved?.slips) ? saved.slips : [];
  path = climbPath(saved?.path); misses = saved?.misses ?? (isDone() ? undefined : 0);
  rest(); world.set(scene()); draw();
  if (!path.length) say(`${puzzle.rows.length} layers to the summit.`);
  else if (!isDone()) say('Welcome back. Your climb is where you left it.');
  else say('');
}
const climbPath = p => Array.isArray(p) ? p.slice(0, climb(puzzle, p).uplifts.length) : [];
function keep() {
  if ((path.length || hints || misses) && !isDone()) save.open[id] = { path, hints, misses, lit, slips }; else delete save.open[id];
  store();
}

let sayTimer;
function say(text, ms = 4200) { $('say').textContent = text; $('say').classList.toggle('show', !!text); clearTimeout(sayTimer); if (text) sayTimer = setTimeout(() => $('say').classList.remove('show'), ms); }

function draw() {
  disarm();
  const c = now(), done = isDone(), n = +id.slice(1), row = puzzle.rows[path.length];
  $('which').textContent = id[0] === 'd' ? (n === today() ? `Today’s word, ${headDate(n)}` : `Daily word ${n}, ${headDate(n)}`) : `Catalog ${n}, ${HEIGHTS[puzzle.rows.length]}`;
  $('play').hidden = done; $('won').hidden = !done;
  if (!done) {
    $('try').replaceChildren(...c.letters.toSpliced(sel.g, 0, { letter: row[sel.i], rock: path.length + 1, fresh: true }).map(chip));
    $('push').setAttribute('aria-label', `Push up ${row[sel.i].toUpperCase()} to make ${insert(c.word, sel.g, row[sel.i]).toUpperCase()}`);
    $('left').disabled = sel.g === 0; $('right').disabled = sel.g === c.word.length;
    $('undo').disabled = !path.length && !cleared; $('undo').textContent = cleared && !path.length ? 'Undo start over' : 'Undo';
    $('reset').disabled = !path.length;
    $('state').textContent = `Word: ${c.word.toUpperCase()}. Layer ${path.length + 1} of ${puzzle.rows.length}: ${[...row].join(' ').toUpperCase()}.`;
  } else celebrate(c);
  $('summitName').hidden = !done;
  requestAnimationFrame(layout);
}
function chip({ letter, rock, fresh }) { const s = document.createElement('i'); s.textContent = letter; s.style.setProperty('--rock', ROCKS[rock].color); if (fresh) s.className = 'fresh'; return s; }
function button(text, fn, main) { const b = document.createElement('button'); b.textContent = text; b.onclick = fn; if (main) b.className = 'main'; return b; }

function celebrate(c) {
  const gaveUp = !finished(id), best = save.done[id], run = { hints, misses }, worse = !gaveUp && !beats(run, best), shownRun = worse ? run : best;
  $('wonSay').textContent = `${id[0] === 'd' ? (+id.slice(1) === today() ? 'Today’s word' : `Daily word ${id.slice(1)}`) : `Catalog ${id.slice(1)}`} is ${c.word.toUpperCase()}${!gaveUp && (shownRun.hints || shownRun.misses) ? `, with ${score(shownRun)}` : ''}.${worse ? ` Your best is ${score(best)}.` : ''}${gaveUp ? ' Play it again to finish it yourself.' : ''}`;
  $('climb').replaceChildren(...c.list.map(w => { const li = document.createElement('li'); li.textContent = w; return li; }));
  $('summitName').textContent = `Mount ${c.word[0].toUpperCase()}${c.word.slice(1)}`;
  const rows = [button('Another word', another, !!save.done['d' + today()])];
  if (!save.done['d' + today()]) rows.unshift(button('Today’s word', () => open('d' + today()), true));
  const again = button('Play again', restart);
  again.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.300-5.200M5 3v5h5"/></svg>');
  if (!gaveUp) {
    const send = button('Share result', share);
    send.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M8 7.500L12 3.500l4 4M6 11.500v8h12v-8"/></svg>');
    rows.unshift(send);
  }
  rows.unshift(again);
  $('after').replaceChildren(...rows);
}
// Phones and tablets open their own share sheet (Messages and so on); computers copy.
async function share() {
  const text = shareText(id, puzzle, save.done[id]);
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { return await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(text); say('Copied. Paste it to a friend; the answer is not in it.'); } catch { say('This browser blocked sharing and copying.'); }
}

// Moves
function aim(i, g) {
  if (isDone() || world.busy) return;
  const n = now().word.length; g = Math.min(n, Math.max(0, g));
  if (g !== sel.g || i !== sel.i) tick(g + i);
  sel = { i, g }; world.aim(i, g); draw();
}
async function push() {
  if (isDone() || world.busy) return;
  wakeSound();
  const c = now(), letter = puzzle.rows[path.length][sel.i], next = insert(c.word, sel.g, letter);
  if (!dict.has(next)) { misses++; slips = puzzle.rows.map((_, k) => (slips[k] ?? 0) + (k === path.length)); keep(); thud(); say(`${next.toUpperCase()} is not a word.`); return world.slip(); }
  path = [...path, [sel.i, sel.g]]; cleared = null; hinted = '';
  const layer = path.length, done = isDone(), at = id;
  if (done && (!finished(id) || beats({ hints, misses }, save.done[id]))) save.done[id] = { path, hints, misses, lit, slips }; // a replay only replaces a result it matches or beats
  keep(); rest();
  const climbing = world.erupt(scene(), () => { quake(layer); if (done) summit(); });
  say('');
  await climbing;
  if (id !== at) return;
  draw();
  if (done) world.ripple(k => stone(k, .2));
  else if (!moves(next, puzzle.rows[layer], dict).length) say(`Nothing in the next layer fits ${next.toUpperCase()}. Undo and try another way up.`, 9000);
}
function undo() {
  if (world.busy) return;
  if (!path.length && cleared) { path = cleared; cleared = null; keep(); rest(); world.set(scene()); return draw(); }
  if (!path.length || isDone()) return;
  const [i, g] = path.at(-1); path = path.slice(0, -1); sel = { i, g }; hinted = '';
  keep(); thud(); world.set(scene(), { sink: true }); draw(); say('');
}
function restart() {
  if (world.busy || !path.length) return;
  cleared = isDone() ? null : path; if (isDone()) { hints = misses = 0; lit = []; slips = []; }
  path = []; hinted = ''; keep(); rest(); thud(); world.set(scene()); draw(); say('');
}
// First press picks the letter, the second also finds its crack.
function help() {
  if (isDone() || world.busy) return;
  const c = now(), m = hint(c.word, puzzle.rows.slice(path.length), dict);
  if (!m) return say(`${c.word.toUpperCase()} cannot reach the summit. Undo and try another way up.`, 7000);
  if (hinted !== c.word) { hints++; lit = [...new Set([...lit, path.length])]; hinted = c.word; aim(m.i, sel.g === m.gap ? (m.gap ? m.gap - 1 : 1) : sel.g); say(`Push up the ${puzzle.rows[path.length][m.i].toUpperCase()} here. Press Hint again to see where.`, 7000); }
  else { aim(m.i, m.gap); say(`This makes ${m.word.toUpperCase()}.`); }
  keep();
}
// Giving up takes two presses. The answer is shown but does not count as a finished climb.
let armed = 0;
function disarm() { clearTimeout(armed); armed = 0; $('reveal').textContent = 'Reveal word'; $('reveal').classList.remove('armed'); }
function reveal() {
  if (isDone() || world.busy) return;
  if (!armed) {
    $('reveal').textContent = 'Press again'; $('reveal').classList.add('armed'); armed = setTimeout(disarm, 5000);
    return say('Give up on this one? Press Reveal word again to see the answer.', 5000);
  }
  let word = now().word;
  if (!hint(word, puzzle.rows.slice(path.length), dict)) { path = []; word = puzzle.seed; }
  for (let k = path.length; k < puzzle.rows.length; k++) { const m = hint(word, puzzle.rows.slice(k), dict); path = [...path, [m.i, m.gap]]; word = m.word; }
  if (finished(id)) ({ hints, misses } = save.done[id]); // giving up on a replay is not a result, so show the best one
  else save.done[id] = { path, hints, revealed: true };
  cleared = null; keep(); thud(); world.set(scene()); draw(); say('');
}
function another(size) {
  const want = typeof size === 'number' ? size : id[0] === 'c' ? puzzle.rows.length : 0;
  const ids = puzzles.catalog.map((_, k) => 'c' + (k + 1)).filter(k => k !== id && !save.done[k]);
  const same = ids.filter(k => !want || parse(lineOf(k)).rows.length === want), pool = same.length ? same : ids;
  if (!pool.length) return say('You have climbed the whole catalog!');
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  open(pool[Math.floor(Math.random() * pool.length)]);
}

// Pointer: sideways slides the plate, up pushes the letter.
let grab = null;
canvas.addEventListener('pointerdown', e => {
  if (e.button || !e.isPrimary) return;
  wakeSound();
  const p = world.point(e.clientX, e.clientY);
  if (isDone() || world.busy) return;
  const row = Math.round(-p.y / 1.14);
  if (row > 1 && row <= puzzle.rows.length - path.length) return say('Only the top layer moves. The smaller letters below come later.');
  if (row > 1 || row < 0 || Math.abs(p.y) > 3) return;
  canvas.setPointerCapture(e.pointerId);
  if (row === 0) { // a tap on the word aims at the nearest crack
    return aim(sel.i, Math.round(p.x + now().word.length / 2));
  }
  let i = 0; for (let k = 1; k < 5; k++) if (Math.abs(world.letterAt(k) + world.offset - p.x) < Math.abs(world.letterAt(i) + world.offset - p.x)) i = k;
  const held = world.letterAt(i) + world.offset;
  grab = { id: e.pointerId, i, dx: held - p.x, y: e.clientY, unit: 0, lock: false };
  const q = world.point(e.clientX, e.clientY - 50); grab.unit = 50 / Math.max(.01, q.y - p.y);
  const g = Math.min(now().word.length, Math.max(0, Math.round(held + now().word.length / 2)));
  aim(i, g); world.drag(true); world.slide(held - world.letterAt(i)); canvas.classList.add('held');
});
canvas.addEventListener('pointermove', e => {
  world.lookToward(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1);
  if (!grab || e.pointerId !== grab.id) return;
  const n = now().word.length, x = world.point(e.clientX, e.clientY).x + grab.dx, up = (grab.y - e.clientY) / grab.unit - .16;
  // Once the letter is rising it stays in its crack until it comes back down.
  if (up > 0) { if (!grab.lock) { grab.lock = true; aim(sel.i, sel.g); } world.press(up); return; }
  if (grab.lock) { grab.lock = false; world.press(0); }
  const g = Math.min(n, Math.max(0, Math.round(x + n / 2)));
  if (g !== sel.g) aim(sel.i, g);
  world.slide(Math.min(n / 2 + .3, Math.max(-n / 2 - .3, x)) - world.letterAt(sel.i));
});
function drop(e) {
  if (!grab || e.pointerId !== grab.id) return;
  const go = grab.lock && world.push > .42 && e.type === 'pointerup';
  grab = null; world.drag(false); canvas.classList.remove('held');
  world.aim(sel.i, sel.g);
  if (go) push(); else world.press(0);
}
canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);

addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
  const onButton = e.target.closest?.('button');
  if (e.key === 'ArrowLeft') aim(sel.i, sel.g - 1);
  else if (e.key === 'ArrowRight') aim(sel.i, sel.g + 1);
  else if (e.key === 'ArrowUp' || (e.key === 'Enter' && !onButton)) { e.preventDefault(); if (!e.repeat) push(); }
  else if (e.key === 'Backspace') undo();
  else if (/^[a-z]$/i.test(e.key) && !isDone()) { const i = puzzle.rows[path.length].indexOf(e.key.toLowerCase()); if (i >= 0) aim(i, sel.g); else say(`There is no ${e.key.toUpperCase()} in this layer.`, 2500); }
});
addEventListener('pointerdown', wakeSound); addEventListener('keydown', wakeSound);

$('left').onclick = () => aim(sel.i, sel.g - 1); $('right').onclick = () => aim(sel.i, sel.g + 1);
$('push').onclick = push; $('undo').onclick = undo; $('reset').onclick = restart; $('hint').onclick = help; $('reveal').onclick = reveal;
$('reveal').onkeydown = e => { if (e.repeat) e.preventDefault(); }; // holding Enter is one press
function mute() { $('mute').setAttribute('aria-pressed', !save.mute); $('mute').classList.toggle('off', save.mute); setSound(!save.mute); }
$('mute').onclick = () => { save.mute = !save.mute; mute(); store(); }; mute();

// Daily words: a calendar that never shows the future.
let shown;
function month() {
  const t = today(), first = new Date(shown.getFullYear(), shown.getMonth(), 1), blanks = first.getDay(), count = new Date(shown.getFullYear(), shown.getMonth() + 1, 0).getDate();
  $('monthName').textContent = first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const head = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => Object.assign(document.createElement('span'), { textContent: d }));
  const cells = Array.from({ length: count }, (_, k) => {
    const n = dayNumber(new Date(shown.getFullYear(), shown.getMonth(), k + 1)), key = 'd' + n, b = document.createElement('button'), word = n > 0 && answerOf(key);
    b.append(Object.assign(document.createElement('b'), { textContent: k + 1 }));
    b.disabled = n < 1 || n > t;
    if (!b.disabled) {
      const p = parse(lineOf(key)), note = word || p.seed;
      b.append(Object.assign(document.createElement('small'), { textContent: note }), bands(p.rows.length));
      b.style.setProperty('--n', note.length); b.classList.toggle('begun', !!save.open[key]);
      b.classList.toggle('done', finished(key)); b.classList.toggle('shown', !!word && !finished(key)); b.classList.toggle('now', n === t); b.classList.toggle('here', key === id);
      b.setAttribute('aria-label', `${longDate(n)}, ${p.rows.length} layers, ${word ? `${finished(key) ? 'finished' : 'revealed'}: ${word}` : save.open[key] ? 'started' : `starts from ${p.seed}`}`);
      b.onclick = () => { $('daily').close(); open(key); };
    }
    return b;
  });
  $('days').replaceChildren(...head, ...Array.from({ length: blanks }, () => document.createElement('span')), ...cells);
  $('prev').disabled = dayNumber(first) <= 1; $('next').disabled = dayNumber(new Date(shown.getFullYear(), shown.getMonth() + 1, 1)) > t;
}
function bands(n) { const s = document.createElement('span'); s.className = 'bands'; s.append(...Array.from({ length: n }, (_, k) => { const i = document.createElement('i'); i.style.background = ROCKS[k + 1].color; return i; })); return s; }
$('openDaily').onclick = () => { shown = dayDate(id[0] === 'd' ? +id.slice(1) : today()); $('goToday').textContent = answerOf('d' + today()) ? `See today’s word, ${answerOf('d' + today()).toUpperCase()}` : 'Play today’s word'; month(); $('daily').showModal(); };
$('goToday').onclick = () => { $('daily').close(); open('d' + today()); };
$('prev').onclick = () => { shown = new Date(shown.getFullYear(), shown.getMonth() - 1, 1); month(); };
$('next').onclick = () => { shown = new Date(shown.getFullYear(), shown.getMonth() + 1, 1); month(); };

// Catalog
let height = 0;
const parsed = puzzles.catalog.map((line, k) => ({ key: 'c' + (k + 1), n: k + 1, ...parse(line) }));
function cards() {
  const hide = $('hideDone').firstElementChild.checked, all = parsed.filter(p => !height || p.rows.length === height), done = all.filter(p => finished(p.key)).length;
  $('tally').textContent = `${all.length} more words to climb whenever you like. ${done ? `You have finished ${done}.` : 'The first word is shown; the last one is yours to find.'}`;
  $('heights').replaceChildren(...[0, 2, 3, 4, 5].map(k => { const b = button(k ? HEIGHTS[k] : 'All', () => { height = k; cards(); }); if (k) b.append(bands(k)); b.setAttribute('aria-pressed', height === k); if (k) b.setAttribute('aria-label', `${HEIGHTS[k]}, ${FIRST[k]} layers`); return b; }));
  const list = all.filter(p => !hide || !finished(p.key));
  $('cards').replaceChildren(...list.map(p => {
    const b = document.createElement('button'), word = answerOf(p.key);
    b.append(Object.assign(document.createElement('small'), { textContent: p.n }), Object.assign(document.createElement('b'), { textContent: word || p.seed }), bands(p.rows.length));
    b.classList.toggle('done', finished(p.key)); b.classList.toggle('shown', !!word && !finished(p.key)); b.classList.toggle('here', p.key === id); b.classList.toggle('begun', !!save.open[p.key]);
    b.setAttribute('aria-label', `Number ${p.n}, ${p.rows.length} layers, ${word ? `${finished(p.key) ? 'finished' : 'revealed'}: ${word}` : `starts from ${p.seed}${save.open[p.key] ? ', started' : ''}`}`);
    b.onclick = () => { $('catalog').close(); open(p.key); };
    return b;
  }));
  if (!list.length) $('cards').textContent = 'All finished at this height. Choose another height above.';
}
$('openCatalog').onclick = () => { cards(); $('catalog').showModal(); $('cards').querySelector('.here')?.scrollIntoView({ block: 'center' }); };
$('hideDone').onchange = cards; $('random').onclick = () => another(height);
$('openHelp').onclick = () => { $('help').showModal(); $('help').scrollTop = 0; };
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', e => { if (e.target === d) d.close(); });

function layout() {
  const under = document.querySelector('header').getBoundingClientRect().bottom;
  $('say').style.top = `${under + 10}px`;
  const dock = (isDone() ? $('won') : $('play')).getBoundingClientRect();
  world.fit({ top: under + (isDone() ? $('summitName').offsetHeight + 8 : 0), bottom: dock.left > canvas.clientWidth - 2 ? 8 : innerHeight - dock.top + 14 }); // sideways phones have the controls beside the puzzle
}
addEventListener('resize', layout);
(function label() { requestAnimationFrame(label); if (!$('summitName').hidden) { const p = world.peakOnScreen(), half = $('summitName').offsetWidth / 2 + 10; p.x = Math.min(innerWidth - half, Math.max(half, p.x)); $('summitName').style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`; } })();
let day = today();
function midnight() { if (!document.hidden && !grab && !world.busy && today() !== day) { day = today(); draw(); say('A new daily word is ready. Open it from Daily words.', 9000); } }
document.addEventListener('visibilitychange', midnight); setInterval(midnight, 30000);

// A shared link ends in #d25 or #c140. It opens that word once, then leaves the address clean.
function linked() {
  const [, kind, n] = location.hash.match(/^#([dc])([1-9]\d{0,5})$/) ?? [];
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  return n && +n <= (kind === 'd' ? Math.max(today(), newestDay(Date.now())) : puzzles.catalog.length) ? kind + n : null;
}
addEventListener('hashchange', () => { const to = linked(); if (to) { document.querySelectorAll('dialog[open]').forEach(d => d.close()); open(to); } });
open(linked() ?? 'd' + today());
if (newcomer) { $('help').showModal(); $('help').addEventListener('close', store, { once: true }); }
if (import.meta.env.DEV) window.dev = { world, open, get id() { return id; }, get path() { return path; }, get puzzle() { return puzzle; }, hint: () => hint(now().word, puzzle.rows.slice(path.length), dict) };
