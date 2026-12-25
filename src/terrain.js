// The mountain: a height field that grows with every uplift, printed like a survey map (tints, contours, hillshade).
import * as THREE from 'three';
const NX = 260, NZ = 120, N = NX * NZ;
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y) {
  const X = Math.floor(x), Y = Math.floor(y), u = smooth(0, 1, x - X), v = smooth(0, 1, y - Y);
  return (hash(X, Y) * (1 - u) + hash(X + 1, Y) * u) * (1 - v) + (hash(X, Y + 1) * (1 - u) + hash(X + 1, Y + 1) * u) * v;
}
const fbm = (x, y) => noise(x, y) * .53 + noise(x * 2.1 + 9, y * 2.1) * .27 + noise(x * 4.3, y * 4.3 + 5) * .13 + noise(x * 8.7, y * 8.7) * .07;
const ridges = (x, y) => { let s = 0, a = .55, f = 1; for (let o = 0; o < 4; o++) { s += a * (1 - Math.abs(2 * noise(x * f + o * 7, y * f) - 1)); a *= .5; f *= 2.1; } return s; };

export function createTerrain(sea) {
  const pos = new Float32Array(N * 3), px = [], pz = [], base = new Float32Array(N), rough = new Float32Array(N), front = new Float32Array(N), index = [];
  for (let i = 0; i < NX; i++) { const t = i / (NX - 1) * 2 - 1; px.push(9 * t + 24 * t ** 5); }
  for (let j = 0; j < NZ; j++) { const s = j / (NZ - 1); pz.push(-(9.5 * s + 30 * s ** 5)); }
  for (let j = 0, n = 0; j < NZ; j++) for (let i = 0; i < NX; i++, n++) {
    const x = px[i], z = pz[j], f = fbm(x * .45 + 40, z * .45);
    pos[n * 3] = x; pos[n * 3 + 2] = z;
    front[n] = smooth(0, 1.7, -z);
    const coast = -z - 6.2 - (fbm(x * .33, 3) - .5) * 5;
    base[n] = coast > 0 ? -Math.min(1.4, coast * .3) : front[n] * (.05 + f * .55) * smooth(0, 1.2, -coast);
    rough[n] = ridges(x * .62 + 3, z * .62);
    if (i && j) index.push(n, n - 1, n - NX - 1, n, n - NX - 1, n - NX);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  for (const k of ['from', 'to']) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N * 3), 3)); // height, slope x, slope z
  geo.setIndex(index);
  const u = { mixed: { value: 1 }, bulge: { value: 0 }, bulgeX: { value: 0 }, snow: { value: 9 }, sea: { value: new THREE.Color(sea) }, ink: { value: new THREE.Color('#6b4a36') } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: `attribute vec3 from, to; uniform float mixed, bulge, bulgeX; varying float h; varying vec3 n; varying vec2 p;
      void main() { vec3 a = mix(from, to, mixed); float d = position.x - bulgeX, b = bulge * exp(-d * d * .5) * smoothstep(0., 2.5, -position.z) * step(0., a.x);
        h = a.x + b; n = normalize(vec3(-a.y + b * d, 1., -a.z)); p = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x, max(h, -.03), position.z, 1.); }`,
    fragmentShader: `uniform vec3 sea, ink; uniform float snow; varying float h; varying vec3 n; varying vec2 p;
      vec3 tint(float v) {
        vec3 c = mix(vec3(.36, .60, .27), vec3(.60, .74, .33), smoothstep(.0, .45, v));
        c = mix(c, vec3(.90, .80, .44), smoothstep(.45, 1.05, v)); c = mix(c, vec3(.80, .50, .25), smoothstep(1.05, 1.9, v));
        return mix(c, vec3(.50, .26, .17), smoothstep(1.9, 3.3, v)); }
      float contour(float v, float w) { float f = max(fwidth(v), 1e-5); return (1. - smoothstep(w, w + 1., abs(fract(v - .5) - .5) / f)) * (1. - smoothstep(.3, .7, f)); }
      void main() {
        vec3 c;
        if (h < 0.) { float deep = clamp(-h / 1.4, 0., 1.); c = mix(sea * 1.12 + .05, sea, smoothstep(0., .85, floor(deep * 6.) / 6.)); c = mix(c, sea * .72, contour(deep * 6., .1) * .5 * (1. - smoothstep(.6, .95, deep))); }
        else {
          float cap = smoothstep(-.12, .12, h - snow + n.y * .5 - .3);
          c = mix(tint(floor(h * 8.) / 8.), vec3(.94, .97, 1.), cap);
          float shade = dot(normalize(n), normalize(vec3(-.62, .62, .48)));
          c *= mix(.42 + .72 * smoothstep(-.3, 1., shade), .62 + .42 * smoothstep(-.3, 1., shade), cap);
          vec3 line = mix(ink * .7, vec3(.32, .45, .62), cap);
          c = mix(c, line, max(contour(h * 8., .15) * .28, contour(h * 2., .5) * .55));
          c = mix(vec3(.10, .24, .32), c, smoothstep(0., 1.5, h / max(fwidth(h), 1e-5)));
        }
        c = mix(c, sea, smoothstep(9., 24., abs(p.x)) * .0 + smoothstep(12., 30., -p.y));
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  const from = geo.attributes.from, to = geo.attributes.to, h = new Float32Array(N);
  const peak = new THREE.Vector3();
  return {
    mesh, u, peak,
    // Raise the range at `xs`; `share` is how much of the full climb is done.
    raise(xs, share) {
      const m = u.mixed.value;
      for (let k = 0; k < N * 3; k++) from.array[k] += (to.array[k] - from.array[k]) * m;
      let most = 1e-6;
      for (let j = 0, n = 0; j < NZ; j++) for (let i = 0; i < NX; i++, n++) {
        let g = 0;
        if (pz[j] > -8) for (const x of xs) { const dx = (px[i] - x * .75) / 1.75, dz = (pz[j] + 3.5) / 1.55; g += Math.exp(-dx * dx - dz * dz); }
        h[n] = g * (.45 + .75 * rough[n]) * front[n];
        if (h[n] > most) most = h[n];
      }
      const size = xs.length ? .5 + 3.3 * share : 0;
      peak.y = -9;
      for (let n = 0; n < N; n++) { const m = h[n] / most * size; h[n] = base[n] < 0 ? base[n] + Math.max(0, m - .05) : base[n] * (1 - m / 5) + m; if (h[n] > peak.y) peak.set(pos[n * 3], h[n], pos[n * 3 + 2]); }
      for (let j = 0, n = 0; j < NZ; j++) for (let i = 0; i < NX; i++, n++) {
        const l = Math.max(0, i - 1), r = Math.min(NX - 1, i + 1), d = Math.max(0, j - 1), v = Math.min(NZ - 1, j + 1);
        to.array[n * 3] = h[n];
        to.array[n * 3 + 1] = (h[j * NX + r] - h[j * NX + l]) / (px[r] - px[l]);
        to.array[n * 3 + 2] = (h[v * NX + i] - h[d * NX + i]) / (pz[v] - pz[d]);
      }
      from.needsUpdate = to.needsUpdate = true;
      u.mixed.value = 0;
    },
  };
}
