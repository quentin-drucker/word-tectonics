import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { slabMaterial, tileMaterials, showNames, ROCKS, PERIOD } from './rocks.js';
import { createTerrain } from './terrain.js';

export const PITCH = 1.14; // height of one layer
const FAR = 40, FACE = .16, SEA = '#bfe0ea', TILT = .29;
const ease = t => t * t * (3 - 2 * t), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const WAITING = .86; // letters in the layers that cannot move yet are smaller
const letterX = (i, n) => i - (n - 1) / 2;
export const gapX = (g, n) => g - n / 2;

export function createWorld(canvas, { calm, onGrind }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SEA);
  const camera = new THREE.PerspectiveCamera(24, 1, 1, 200);
  scene.add(new THREE.HemisphereLight('#ffffff', '#d6c8ba', 2.35));
  const sun = new THREE.DirectionalLight('#fff6e4', 2);
  sun.position.set(-7, 9, 11); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 9, bottom: -11, near: 1, far: 40 });
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.normalBias = .03;
  scene.add(sun);

  const terrain = createTerrain(SEA);
  terrain.mesh.position.y = PITCH / 2;
  scene.add(terrain.mesh);
  const tileGeo = new RoundedBoxGeometry(.95, 1.02, .6, 4, .075);
  const board = new THREE.Group();
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), new THREE.MeshBasicMaterial({ color: '#2b2730' }));
  dark.position.set(0, -30 + PITCH / 2 - .02, -.9);
  scene.add(board, dark);

  // The flag that marks a finished climb.
  const flag = new THREE.Group(), cloth = new THREE.Mesh(new THREE.PlaneGeometry(.62, .36, 12, 1).translate(.31, 0, 0), new THREE.MeshStandardMaterial({ color: '#e0342f', side: THREE.DoubleSide, roughness: .8 }));
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, 1.05, 8).translate(0, .5, 0), new THREE.MeshStandardMaterial({ color: '#22303a' }));
  cloth.position.y = .82; flag.add(pole, cloth); flag.visible = false; scene.add(flag);
  const cloth0 = cloth.geometry.attributes.position.array.slice();

  const PEBBLES = 90, pebbles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: .9, flatShading: true }), PEBBLES);
  const bits = Array.from({ length: PEBBLES }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: 0, s: 0 })), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), axis = new THREE.Vector3(.5, .7, .5).normalize(), tint = new THREE.Color();
  pebbles.frustumCulled = false; scene.add(pebbles);
  let nextBit = 0;
  function crumble(x, y, count, rock, force) {
    for (let k = 0; k < count; k++) {
      const n = nextBit++ % PEBBLES, b = bits[n], a = Math.random() * 2 - 1;
      b.life = 1.3; b.p.set(x + a * .5, y + Math.random() * .2, FACE + .2); b.v.set(a * force, Math.random() * force * 1.3, .4 + Math.random() * force * .7); b.r = Math.random() * 6; b.s = .03 + Math.random() ** 2 * .085;
      pebbles.setColorAt(n, tint.set(ROCKS[rock].color).multiplyScalar(.55 + Math.random() * .5));
    }
    pebbles.instanceColor.needsUpdate = true;
  }

  // A layer is two plates that meet at a split, so it can open and close.
  function slab(k, height = PITCH) {
    const g = new THREE.Group(), halves = [-1, 1].map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), slabMaterial(k)); m.receiveShadow = true; g.add(m); return m; });
    const unit = halves[0].geometry.attributes.position.array.slice();
    return {
      g, halves,
      split(at, half) {
        halves.forEach((m, s) => {
          const a = m.geometry.attributes, inner = at + (s ? half : -half), outer = s ? FAR : -FAR;
          for (let v = 0; v < a.position.count; v++) {
            const x = (unit[v * 3] > 0) === !!s ? outer : inner, y = unit[v * 3 + 1];
            a.position.setXYZ(v, x, y * (height - .035), unit[v * 3 + 2] - .5);
            a.uv.setXY(v, x / PERIOD, (y * height / PITCH + .5));
          }
          a.position.needsUpdate = a.uv.needsUpdate = true; m.geometry.computeBoundingSphere();
        });
      },
      open(l, r = l) { halves[0].position.x = -l; halves[1].position.x = r; },
      free() { halves.forEach(m => m.geometry.dispose()); },
    };
  }
  function tile(letter, rock, x) {
    const m = new THREE.Mesh(tileGeo, tileMaterials(letter, rock));
    m.castShadow = m.receiveShadow = true; m.position.set(x, 0, FACE - .3); m.userData.x = x;
    return m;
  }

  let crust, word = [], rows = [], state = null, sel = { i: 2, g: 0 }, uplift = '';
  let offset = 0, offsetTo = 0, offsetV = 0, push = 0, pushTo = 0, pushV = 0, busy = false, shake = 0, wakeUntil = 0, dragging = false, fresh = true;
  const tweens = new Set();
  const wake = (s = 1.5) => { wakeUntil = Math.max(wakeUntil, performance.now() + s * 1000); };
  const tween = (ms, fn) => new Promise(done => { tweens.add({ t: 0, ms: calm() ? Math.min(ms, 120) : ms, fn, done }); wake(); });

  function set(next, { sink = false, stay = false } = {}) {
    for (const s of [crust, ...rows]) s?.free();
    board.clear(); state = next;
    crust = slab(0); board.add(crust.g);
    word = next.word.map((w, k) => tile(w.letter, w.rock, letterX(k, next.word.length)));
    crust.g.add(...word);
    rows = next.rows.map((r, k) => {
      const s = slab(r.rock); s.rock = r.rock;
      s.tiles = [...r.letters].map((l, i) => tile(l, r.rock, letterX(i, r.letters.length)));
      if (k) s.tiles.forEach(m => m.scale.setScalar(WAITING));
      s.g.add(...s.tiles); s.g.position.y = -(k + 1) * PITCH; s.split(0, 0); board.add(s.g);
      return s;
    });
    const deep = slab(6, 14); deep.split(0, 0); deep.g.position.y = -(rows.length + .5) * PITCH - 7; board.add(deep.g); board.deep = deep;
    rows.push(Object.assign(deep, { tiles: [], basement: true }));
    push = sink ? 1 : 0; pushTo = 0; pushV = 0;
    aim(next.i, next.g, !stay);
    const key = next.uplifts.join();
    if (key !== uplift || fresh) {
      uplift = key; terrain.raise(next.uplifts, next.uplifts.length / next.layers);
      if (fresh) { terrain.u.mixed.value = 1; fresh = false; } else tween(900, t => { terrain.u.mixed.value = 1 - (1 - t) ** 3; });
    }
    if (!next.done) { flag.visible = false; terrain.u.snow.value = 9; } else if (!flag.visible) crown(true);
    fit(); wake();
  }
  // Which letter sits under which crack.
  function aim(i, g, now) {
    sel = { i, g };
    if (rows[0].basement) { crust.split(0, 0); crust.open(0); return; }
    offsetTo = gapX(g, word.length) - rows[0].tiles[i].userData.x;
    if (now) { offset = offsetTo; offsetV = 0; }
    crust.split(gapX(g, word.length), 0);
    rows[0].split(rows[0].tiles[i].userData.x, .5);
    wake();
  }
  function crown(now) {
    flag.visible = true;
    const top = terrain.peak; flag.position.set(top.x, top.y + PITCH / 2 - .06, top.z);
    if (now) { terrain.u.snow.value = 2.3; flag.scale.setScalar(1); return; }
    flag.scale.setScalar(.001);
    return Promise.all([tween(1100, t => { terrain.u.snow.value = 5 - 2.7 * ease(t); }), tween(900, t => { const k = clamp(t * 2 - 1, 0, 1); flag.scale.setScalar(Math.max(.001, k * (1 + .5 * Math.sin(k * Math.PI)))); })]);
  }

  // The letter goes up, the plates close behind it, and everything below moves up one layer.
  async function erupt(next, impact) {
    busy = true;
    const row = rows[0], from = push, x = gapX(sel.g, word.length);
    await tween(170, t => { push = pushTo = from + (1 - from) * t * t; });
    impact();
    crumble(x, -.4, 34, row.rock, 2.6); if (!calm()) shake = 1;
    uplift = next.uplifts.join();
    terrain.raise(next.uplifts, next.uplifts.length / next.layers);
    tween(1100, t => { terrain.u.mixed.value = 1 - (1 - t) ** 3; terrain.u.bulge.value = .3 * (1 - t) ** 2; });
    await tween(430, t => {
      const close = ease(Math.min(1, t * 1.8)), flat = ease(clamp(t * 1.5 - .5, 0, 1));
      row.open(-.5 * close);
      row.tiles.forEach((m, i) => { if (i !== sel.i) { m.position.x = m.userData.x + (i < sel.i ? .5 : -.5) * close; m.position.z = FACE - .3 - .5 * close; } });
      row.halves.forEach(h => { h.scale.y = 1 - flat; h.position.y = PITCH / 2 * flat; });
      rows.slice(1).forEach((r, k) => { r.g.position.y = (r.basement ? -(rows.length - .5) * PITCH - 7 : -(k + 2) * PITCH) + PITCH * flat; });
      rows[1].tiles.forEach(m => m.scale.setScalar(WAITING + (1 - WAITING) * flat));
    });
    busy = false;
    set(next);
    if (next.done) await crown();
  }
  async function slip() { // not a word: the ground shudders and the letter drops back
    busy = true;
    const from = push;
    await tween(150, t => { push = pushTo = from + (.62 - from) * t; });
    crumble(gapX(sel.g, word.length), -.5, 10, rows[0].rock, 1.2); if (!calm()) shake = .45;
    pushTo = 0; pushV = -3; busy = false;
  }
  // The finished word dances, one letter at a time.
  function ripple(onLetter) {
    word.forEach((m, k) => setTimeout(() => { if (!word.includes(m)) return; onLetter(k); tween(420, t => { m.position.y = Math.sin(t * Math.PI) * .34; }); }, k * 110));
  }

  // Fit the word, the layers and the mountain between the header and the controls.
  let half = 99, pan = 0, free = { top: 0, bottom: 0 }, view = null, goal = null, look = { x: 0, y: 0 }, lookAt = { x: 0, y: 0 };
  function fit(rect = free, now = !view) {
    free = rect;
    const W = canvas.clientWidth, H = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    if (!state) return;
    const h = Math.max(120, H - free.top - free.bottom);
    // Small screens give up the sky the mountain has not reached yet, so the letters stay large enough to touch.
    const risen = state.uplifts.length / state.layers, low = h < 330 ? 2.8 : W < 760 ? 3.7 : 4.6;
    const c = Math.cos(TILT), s = Math.sin(TILT), top = (state.done ? 5.3 : low + (4.8 - low) * risen) * c + 3.5 * s, bottom = -((state.done ? .15 : state.rows.length) + .56) * PITCH * c;
    const unit = Math.min(h / (top - bottom), W / Math.max(6.7, state.word.length + state.rows.length + .7), 104);
    const mid = (top + bottom) / 2 + (free.top - free.bottom) / 2 / unit;
    showNames(unit >= 38 && W / unit >= 14.5);
    half = W / unit / 2 - .12;
    goal = { d: H / unit / 2 / Math.tan(camera.fov * Math.PI / 360), up: mid };
    if (now) view = { ...goal };
    wake();
  }
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -FACE), hit = new THREE.Vector3(), v2 = new THREE.Vector2();
  function point(x, y) { // screen to the cut face
    ray.setFromCamera(v2.set(x / canvas.clientWidth * 2 - 1, 1 - y / canvas.clientHeight * 2), camera);
    ray.ray.intersectPlane(plane, hit);
    return { x: hit.x, y: hit.y };
  }

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.04, (now - last) / 1000); last = now;
    if (!state || (now > wakeUntil && !flag.visible)) return;
    step(dt); step(dt, true);
    renderer.render(scene, camera);
  }
  function step(full, final) {
    const dt = full / 2;
    for (const w of tweens) { w.t = Math.min(1, w.t + dt * 1000 / w.ms); w.fn(w.t); if (w.t === 1) { tweens.delete(w); w.done(); } }
    // Heavy stone on a stiff spring: it lags the hand a little, then seats with a small overshoot.
    const before = offset;
    offsetV += ((offsetTo - offset) * (dragging ? 900 : 420) - offsetV * (dragging ? 52 : 30)) * dt; offset += offsetV * dt;
    if (!busy) { pushV += ((pushTo - push) * 380 - pushV * 27) * dt; push = Math.max(0, push + pushV * dt); }
    const speed = Math.abs(offset - before) / Math.max(dt, .001);
    if (final) onGrind(Math.min(1, speed / 9));
    if (speed > 2.5 && Math.random() < speed * dt * 1.2 && rows[0] && !rows[0].basement) crumble((Math.random() - .5) * 6, -PITCH / 2, 1, rows[0].rock, .5);
    if (Math.abs(offsetTo - offset) + Math.abs(offsetV) + Math.abs(pushTo - push) + Math.abs(pushV) > .002) wake(.3);

    const row = rows[0];
    if (row && !row.basement) {
      row.g.position.x = offset;
      const open = Math.max(.05, ease(clamp(push * 1.15, 0, 1))) / 2;
      crust.open(open);
      word.forEach((m, k) => { m.position.x = m.userData.x + (k < sel.g ? -open : open); });
      row.tiles.forEach((m, i) => {
        const on = i === sel.i;
        m.position.y = on ? push * PITCH : 0;
        if (!busy || on) m.position.z += ((on ? FACE + .14 : FACE) - .3 - m.position.z) * Math.min(1, dt * 14);
      });
      if (!busy) { terrain.u.bulge.value = push * .3; terrain.u.bulgeX.value = gapX(sel.g, word.length); }
    }
    let moving = false;
    bits.forEach((b, n) => {
      if (b.life <= 0) { m4.makeScale(0, 0, 0); pebbles.setMatrixAt(n, m4); return; }
      moving = true; b.life -= dt; b.v.y -= 13 * dt; b.p.addScaledVector(b.v, dt); b.r += dt * 7;
      pebbles.setMatrixAt(n, m4.compose(b.p, q.setFromAxisAngle(axis, b.r), sc.setScalar(b.s * Math.min(1, b.life * 3))));
    });
    pebbles.instanceMatrix.needsUpdate = true; if (moving) wake(.2);
    if (flag.visible && !calm()) { const a = cloth.geometry.attributes.position; for (let v = 0; v < a.count; v++) { const x = cloth0[v * 3]; a.setZ(v, Math.sin(x * 9 - performance.now() / 130) * .07 * x / .62); } a.needsUpdate = true; }

    const k = 1 - Math.exp(-dt * 5);
    // On a narrow screen a row slid far to one side would leave it, so follow. Never under a moving finger.
    if (!dragging) {
      const n = word.length / 2, live = row && !row.basement, L = Math.min(-n, live ? offsetTo - 2.5 : 0), R = Math.max(n, live ? offsetTo + 2.5 : 0);
      const to = R - L > 2 * half ? (L + R) / 2 : Math.max(0, R - half) + Math.min(0, L + half);
      pan += (to - pan) * k; if (Math.abs(to - pan) > .004) wake(.2);
    }
    view.d += (goal.d - view.d) * k; view.up += (goal.up - view.up) * k;
    look.x += (lookAt.x - look.x) * k; look.y += (lookAt.y - look.y) * k;
    if (Math.abs(goal.d - view.d) + Math.abs(goal.up - view.up) + Math.abs(lookAt.x - look.x) > .004) wake(.2);
    shake = Math.max(0, shake - dt * 1.9); if (shake) wake(.2);
    const j = shake * shake * .13, sx = (Math.random() - .5) * j, sy = (Math.random() - .5) * j;
    const tilt = TILT + look.y * .03, turn = look.x * .055, c = Math.cos(tilt), s = Math.sin(tilt);
    // A point on the cut face that sits `up` screen units above the origin.
    const ty = view.up / Math.cos(TILT);
    camera.position.set(pan + Math.sin(turn) * c * view.d + sx, ty + s * view.d + sy, Math.cos(turn) * c * view.d);
    camera.lookAt(pan + sx, ty + sy, 0);
  }
  requestAnimationFrame(frame);

  return {
    set, aim, erupt, slip, ripple, fit, point, wake,
    get busy() { return busy; }, get push() { return push; },
    drag(on) { dragging = on; wake(); },
    slide(x) { offsetTo = x; wake(); }, get offset() { return offsetTo; },
    press(p) { pushTo = clamp(p, 0, .82); wake(); },
    lookToward(x, y) { if (!calm()) { lookAt = { x, y }; wake(.4); } },
    letterAt(i) { return rows[0].tiles[i].userData.x; },
    peakOnScreen() { const p = terrain.peak.clone(); p.y += PITCH / 2 + 1.05; p.project(camera); return { x: (p.x + 1) / 2 * canvas.clientWidth, y: (1 - p.y) / 2 * canvas.clientHeight }; },
    info: renderer.info,
  };
}
