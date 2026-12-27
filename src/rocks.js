// Layers use the international geologic time scale colors and the survey patterns for each rock, painted by hand on canvas.
import * as THREE from 'three';
export const INK = '#22303a';
export const ROCKS = [
  { name: 'Quaternary loam', color: '#f6e58a', paint: loam },
  { name: 'Paleogene sandstone', color: '#fbab63', paint: sandstone },
  { name: 'Cretaceous limestone', color: '#93cf68', paint: limestone },
  { name: 'Jurassic shale', color: '#56bfd6', paint: shale },
  { name: 'Triassic conglomerate', color: '#b184c9', paint: conglomerate },
  { name: 'Permian dune beds', color: '#f0705a', paint: dunes },
  { name: 'Precambrian granite', color: '#e59db0', paint: granite },
];
export const PERIOD = 10; // world units before a pattern repeats
const W = 2048, H = 230;

let seed = 7;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const mix = (hex, to, t) => '#' + new THREE.Color(hex).lerp(new THREE.Color(to), t).getHexString();

function wrap(c, x, r, draw) { for (const dx of [0, -W, W]) if (x + dx > -r && x + dx < W + r) { c.save(); c.translate(x + dx, 0); draw(); c.restore(); } }
function sandstone(c) { for (let n = 0; n < 1500; n++) { c.globalAlpha = .25 + rnd() * .5; const x = rnd() * W, y = rnd() * H, r = 1 + rnd() * 1.8; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } }
function loam(c) { for (let n = 0; n < 110; n++) { const x = rnd() * W, y = rnd() * H, r = 4 + rnd() * 9; wrap(c, x, 20, () => { c.beginPath(); c.ellipse(0, y, r, r * .6, rnd(), 0, 7); c.stroke(); }); } sandstone(c); }
function limestone(c) {
  const h = H / 5;
  for (let r = 0; r < 5; r++) { line(c, 0, r * h, W, r * h); for (let k = 0; k < 16; k++) { const x = (k + r % 2 / 2) * W / 16; line(c, x, r * h, x, r * h + h); } }
}
function shale(c) { for (let r = 0; r < 12; r++) for (let x = rnd() * 60; x < W;) { const l = 26 + rnd() * 60; if (x + l < W) line(c, x, (r + .5) * H / 12, x + l, (r + .5) * H / 12); x += l + 16 + rnd() * 14; } }
function conglomerate(c) { for (let n = 0; n < 150; n++) { const x = rnd() * W, y = rnd() * H, a = 9 + rnd() * 19, t = rnd() * 2 - 1; wrap(c, x, 40, () => { c.beginPath(); c.ellipse(0, y, a, a * .62, t, 0, 7); c.stroke(); if (a > 18) { c.globalAlpha *= .3; c.fill(); } }); } }
function dunes(c) { for (let b = 0; b < 3; b++) { const y = b * H / 3; line(c, 0, y, W, y); for (let x = -80; x < W + 80; x += 32) { c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + (b % 2 ? -14 : 14), y + H / 4, x + (b % 2 ? -64 : 64), y + H / 3); c.stroke(); } } }
function granite(c) { for (let r = 0; r < 5; r++) for (let k = 0; k < 40; k++) { const x = (k + r % 2 / 2 + .25) * W / 40, y = (r + .5) * H / 5; line(c, x - 9, y, x + 9, y); line(c, x, y - 9, x, y + 9); } }
function line(c, x, y, X, Y) { c.beginPath(); c.moveTo(x, y); c.lineTo(X, Y); c.stroke(); }

const texture = canvas => { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

const slabs = [], plain = [], named = [], faces = new Map(), sides = [];
export function slabMaterial(k) {
  if (slabs[k]) return slabs[k];
  const rock = ROCKS[k], bare = canvas(W, H), cv = canvas(W, H);
  let c = bare.getContext('2d');
  c.fillStyle = rock.color; c.fillRect(0, 0, W, H);
  // Soft bedding: a few wandering bands a little lighter or darker.
  for (let n = 0; n < 7; n++) { c.globalAlpha = .1; c.fillStyle = n % 2 ? '#fff' : mix(rock.color, INK, .5); const y = rnd() * H, h = 8 + rnd() * 22, f = rnd() * 6; c.beginPath(); for (let x = 0; x <= W; x += 32) c.lineTo(x, y + Math.sin(x / W * Math.PI * 4 + f) * 7); for (let x = W; x >= 0; x -= 32) c.lineTo(x, y + h + Math.sin(x / W * Math.PI * 2 + f) * 9); c.fill(); }
  c.globalAlpha = .55; c.fillStyle = c.strokeStyle = mix(rock.color, INK, .62); c.lineWidth = 2.6; c.lineCap = 'round';
  rock.paint(c);
  c = cv.getContext('2d'); c.drawImage(bare, 0, 0);
  c.textRendering = 'optimizeSpeed'; // no antique st ligature
  if (k < 6) { c.font = 'italic 48px "Libre Caslon Text"'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = 16; c.lineJoin = 'round'; c.strokeStyle = rock.color; c.strokeText(rock.name, W / 2, H / 2); c.fillStyle = INK; c.fillText(rock.name, W / 2, H / 2); }
  [plain[k], named[k]] = [bare, cv].map(texture);
  for (const t of [plain[k], named[k]]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return slabs[k] = new THREE.MeshStandardMaterial({ map: (roomy ? named : plain)[k], roughness: .95 });
}
// The rock names sit beside the letters. Where there is no room for a whole name, show none.
let roomy = true;
export function showNames(on) { if (on === roomy) return; roomy = on; slabs.forEach((m, k) => { m.map = (on ? named : plain)[k]; }); }
// One material per box side; the front carries the letter, cut into the stone.
export function tileMaterials(letter, k) {
  const key = letter + k;
  if (faces.has(key)) return faces.get(key);
  const pale = mix(ROCKS[k].color, '#ffffff', .44), cv = canvas(256, 256), c = cv.getContext('2d');
  c.fillStyle = pale; c.fillRect(0, 0, 256, 256);
  c.fillStyle = mix(ROCKS[k].color, INK, .3); for (let n = 0; n < 220; n++) { c.globalAlpha = .16 + rnd() * .2; c.beginPath(); c.arc(rnd() * 256, rnd() * 256, .8 + rnd() * 1.6, 0, 7); c.fill(); }
  c.globalAlpha = 1; c.font = '800 186px "Overpass Variable"'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  const L = letter.toUpperCase(), y = 195;
  c.fillStyle = '#ffffff'; c.fillText(L, 131, y + 4);
  c.fillStyle = INK; c.fillText(L, 128, y);
  const side = sides[k] ??= new THREE.MeshStandardMaterial({ color: mix(ROCKS[k].color, '#ffffff', .22), roughness: .9 });
  const m = [side, side, side, side, new THREE.MeshStandardMaterial({ map: texture(cv), roughness: .85 }), side];
  faces.set(key, m);
  return m;
}
