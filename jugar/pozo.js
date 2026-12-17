// El vacío: sala crema con un pozo cuadrado forrado de estantes, al lado del punto de inicio (trozo -1,-1).
import * as THREE from 'three';
import { renderer, std, tex, MAT, TACTIL, media } from './graficos.js';

export const CX = -12, CZ = -12, R = 12, MITAD = 7, ALTO_SALA = 9, FONDO = -320;
export const ABRE = { x0: -5.5, x1: -2.5, y: 2.3 };                  // abertura hacia el punto de inicio (pared z = 0)
const ZB = 7.45, SEG = 8, ESC_X0 = -5.2, N_ESC = 32, PASO_E = 0.3, ALZA = 0.2, PX = 5, PY = 6.4, PA = 0.9, PH = 1.55, NL = 12;
const LADO = R - 0.14;

export const enSala = (x, z) => Math.abs(x - CX) < R && Math.abs(z - CZ) < R;
// altura del piso bajo un punto (para la escalera hay que venir subiendo); -Infinity = el vacío
export function suelo(x, z, y) {
  const lx = x - CX, lz = z - CZ;
  if (Math.abs(lx) > R || Math.abs(lz) > R) return 0;
  if (lz < -10.45) {
    const h = lx > ESC_X0 + N_ESC * PASO_E ? PY : lx > ESC_X0 - 0.3 ? Math.max(0, (lx - ESC_X0) / PASO_E * ALZA + ALZA) : 0;
    if (h > 0 && y > h - 0.75) return Math.min(PY, h);
  }
  return Math.abs(lx) < MITAD && Math.abs(lz) < MITAD ? -Infinity : 0;
}
export const enPuerta = (x, z, y) => y > PY - 0.6 && Math.abs(x - CX - PX) < 0.65 && z - CZ < -R + 0.75;

// constructor mínimo de mallas con color por vértice
class M {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  quad(a, b, c, d, n, uvf, col) {
    const k = this.p.length / 3;
    for (const v of [a, b, c, d]) { this.p.push(...v); this.n.push(...n); this.uv.push(...uvf(...v)); this.c.push(...col(...v, n)); }
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const s = (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2];
    if (s >= 0) this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); else this.i.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  rej(o, u, v, nu, nv, n, uvf, col) {
    const q = (s, t) => [0, 1, 2].map(k => o[k] + u[k] * s / nu + v[k] * t / nv);
    for (let s = 0; s < nu; s++) for (let t = 0; t < nv; t++) this.quad(q(s, t), q(s + 1, t), q(s + 1, t + 1), q(s, t + 1), n, uvf, col);
  }
  caja(x0, y0, z0, x1, y1, z1, caras, uvf, col) {     // caras: letras de las que se dibujan (x X y Y z Z)
    for (const f of caras) {
      if (f === 'x') this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], uvf, col);
      if (f === 'X') this.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0], uvf, col);
      if (f === 'y') this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], uvf, col);
      if (f === 'Y') this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0], uvf, col);
      if (f === 'z') this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], uvf, col);
      if (f === 'Z') this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], uvf, col);
    }
  }
  geo() {
    const g = new THREE.BufferGeometry();
    for (const [n, d, k] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.uv, 2], ['color', this.c, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(d, k));
    g.setIndex(this.i); return g;
  }
}

// ---------------------------------------------------------------- un tramo de estantes (pared +z, de frente al centro)
function tramo() {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, F = (a, b) => a + rnd() * (b - a);
  const m = new M(), sin = () => [0, 0];
  const pinta = (r, g, b) => (x, y, z) => { const k = 0.2 + 0.8 * Math.max(0, Math.min(1, (ZB - z) / 0.45)) ** 0.8; return [r * k, g * k, b * k]; };      // el fondo del estante queda en sombra
  const est = pinta(0.58, 0.44, 0.26), LIB = [[0.72, 0.66, 0.52], [0.62, 0.55, 0.40], [0.10, 0.08, 0.07], [0.80, 0.75, 0.63], [0.30, 0.16, 0.10], [0.42, 0.37, 0.28]].map(c => pinta(...c)), pap = pinta(0.84, 0.79, 0.67), man = pinta(0.12, 0.10, 0.08);
  for (let f = 0; f < SEG * 2; f++) { const y = -f * 0.5; m.caja(-ZB, y - 0.03, MITAD, ZB, y, ZB, 'zyY', sin, est); }
  for (let x = -ZB + 0.45; x < ZB; x += 1) m.caja(x - 0.02, -SEG, MITAD, x + 0.02, 0, ZB, 'zxX', sin, est);
  for (let f = 1; f <= SEG * 2; f++) for (let x = -ZB + 0.45; x < ZB - 0.9; x += 1) {
    const x0 = x + 0.03, x1 = x + 0.97, p = -f * 0.5, t = p + 0.46, q = rnd();
    if (q < 0.2) continue;
    if (q < 0.52) {                                    // libros parados
      let c = x0 + F(0, 0.2);
      while (c < x1 - 0.06) {
        const w = TACTIL ? F(0.05, 0.1) : F(0.028, 0.065);
        m.caja(c, p, ZB - F(0.2, 0.32), Math.min(x1, c + w), p + F(0.24, 0.4), ZB, 'zYxX', sin, LIB[Math.floor(rnd() * LIB.length)]);
        c += w + (rnd() < 0.1 ? F(0.05, 0.2) : 0.003);
      }
    } else if (q < 0.7) {                              // pilas de papeles
      for (let k = 1 + Math.floor(rnd() * 3); k > 0; k--) { const a = F(x0, x1 - 0.32); m.caja(a, p, ZB - F(0.3, 0.38), a + 0.3, p + F(0.04, 0.28), ZB, 'zYxX', sin, pap); }
    } else if (q < 0.88) {                             // cajones, alguno abierto
      const n = 1 + Math.floor(rnd() * 2), h = (t - p) / n;
      for (let k = 0; k < n; k++) {
        const y = p + k * h, o = rnd() < 0.15 ? F(0.05, 0.25) : 0, c = (x0 + x1) / 2;
        m.caja(x0, y + 0.01, MITAD - 0.02 - o, x1, y + h - 0.01, MITAD + 0.1, o ? 'zYxX' : 'z', sin, est);
        m.caja(c - 0.06, y + h / 2 - 0.012, MITAD - 0.045 - o, c + 0.06, y + h / 2 + 0.012, MITAD, 'zY', sin, man);
      }
    } else { const w = F(0.35, 0.7), a = F(x0, x1 - w); m.caja(a, p, ZB - 0.4, a + w, p + F(0.2, 0.42), ZB, 'zYxX', sin, pap); }
  }
  return m.geo();
}

// ---------------------------------------------------------------- luz propia del vacío: baja con la profundidad; las lámparas se prenden al caer
const uAb = { uOn: { value: 0 }, uGeo: { value: new THREE.Vector2(1, 1) }, t: { value: null } };
const LUZ = `
  uniform float uOn;
  vec3 luzAb(vec3 w, vec3 n) {
    vec3 l = vec3(1.0, 0.93, 0.78) * exp(min(w.y, 0.0) / 11.0) * (0.42 + 0.55 * max(n.y, 0.0) + 0.18 * max(n.y + 0.6, 0.0));
    float k = floor((-30.0 - w.y) / 24.0 + 0.5);
    for (int d = -1; d <= 1; d++) {
      float j = k + float(d); if (j < 0.0 || j > ${NL}.0 || j >= uOn) continue;
      vec3 L = vec3(${CX}.0, j > ${NL - 0.5} ? ${FONDO + 4}.0 : -30.0 - 24.0 * j, ${CZ}.0) - w; float d2 = dot(L, L);
      l += vec3(1.0, 0.86, 0.62) * max(dot(n, L) / sqrt(d2) * 0.75 + 0.25, 0.0) * 1.9 / (1.0 + d2 / 42.0);
    }
    return l;
  }`;
const sombreado = (plano) => new THREE.ShaderMaterial({
  uniforms: uAb, vertexColors: !plano, side: THREE.FrontSide,
  vertexShader: `varying vec3 vC, vW, vN, vL; varying vec2 vU; ${LUZ}
    void main(){ vec4 w = vec4(position, 1.0); vec3 n = normal;
      #ifdef USE_INSTANCING
        w = instanceMatrix * w; n = mat3(instanceMatrix) * n;
      #endif
      w = modelMatrix * w; vW = w.xyz; vN = normalize(mat3(modelMatrix) * n); vU = uv; vC = vec3(1.0);
      #ifdef USE_COLOR
        vC = color; vL = luzAb(vW, vN);
      #endif
      gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `varying vec3 vC, vW, vN, vL; varying vec2 vU; ${LUZ} uniform vec2 uGeo; uniform sampler2D t;
    void main(){ ${plano
    ? 'vec3 c = texture2D(t, vU).rgb; c = vW.y < uGeo.x && vW.y > uGeo.y ? vec3(0.10, 0.08, 0.05) : c; c *= luzAb(vW, vN);'
    : 'vec3 c = vC * vL;'}
      float f = 1.0 - exp(-distance(cameraPosition, vW) * 0.010);
      c = mix(c, vec3(0.34, 0.24, 0.13) * min(uOn / 6.0, 1.0), f);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
export function luzVacio(y) {           // lo mismo en la CPU, para alumbrar a quien cae
  let l = Math.exp(Math.min(y, 0) / 11) * 0.9;
  for (let j = 0; j <= NL && j < uAb.uOn.value; j++) { const d = (j === NL ? FONDO + 4 : -30 - 24 * j) - y; l += 1.5 / (1 + d * d / 60); }
  return [l, l * 0.9, l * 0.7];
}

export function crearPozo(Geo) {
  const g = new THREE.Group(), K = TACTIL ? 2 : 5;
  const centro = new THREE.Group(); centro.position.set(CX, 0, CZ); g.add(centro);
  const add = (m, mat) => { const o = new THREE.Mesh(m.geo(), mat); centro.add(o); return o; };

  // sala
  const crema = std({ map: tex('tex/crema_color.jpg', 1), normalMap: TACTIL ? null : tex('tex/crema_normal.jpg'), color: new THREE.Color(1.12, 1.0, 0.8), vertexColors: true, roughness: 0.8, fog: false }, { relieve: 0.7, espec: 0.02, brillo: 10 });
  const ao = d => 1 - 0.4 * Math.exp(-d / 0.9), col = k => [k, k * 0.95, k * 0.84];
  const lPiso = (x, y, z) => col(0.98 * ao(R - Math.abs(x)) * ao(R - Math.abs(z)));
  const lPared = (x, y, z, n) => col((0.5 + 0.34 * Math.pow(Math.min(1, y / 8), 0.8)) * ao(y * 1.3) * ao(ALTO_SALA + 0.2 - y) * ao(n[0] ? R - Math.abs(z) : R - Math.abs(x)));
  const uvP = (x, y, z) => [x / 2.5, z / 2.5], uvX = (x, y, z) => [z / 2.5, y / 2.5], uvZ = (x, y) => [x / 2.5, y / 2.5];
  const sala = new M();
  for (const [x0, z0, x1, z1] of [[-LADO, MITAD, LADO, LADO], [-LADO, -LADO, LADO, -MITAD], [MITAD, -MITAD, LADO, MITAD], [-LADO, -MITAD, -MITAD, MITAD]])
    sala.rej([x0, 0, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], Math.ceil((x1 - x0) / 2), Math.ceil((z1 - z0) / 2), [0, 1, 0], uvP, lPiso);
  const borde = () => col(0.62);
  sala.quad([-MITAD, -0.3, MITAD], [MITAD, -0.3, MITAD], [MITAD, 0, MITAD], [-MITAD, 0, MITAD], [0, 0, -1], uvZ, borde); sala.quad([-MITAD, -0.3, -MITAD], [MITAD, -0.3, -MITAD], [MITAD, 0, -MITAD], [-MITAD, 0, -MITAD], [0, 0, 1], uvZ, borde);
  sala.quad([MITAD, -0.3, -MITAD], [MITAD, -0.3, MITAD], [MITAD, 0, MITAD], [MITAD, 0, -MITAD], [-1, 0, 0], uvX, borde); sala.quad([-MITAD, -0.3, -MITAD], [-MITAD, -0.3, MITAD], [-MITAD, 0, MITAD], [-MITAD, 0, -MITAD], [1, 0, 0], uvX, borde);
  sala.rej([-LADO, 0, -LADO], [0, 0, 2 * LADO], [0, ALTO_SALA, 0], 12, 6, [1, 0, 0], uvX, lPared); sala.rej([LADO, 0, -LADO], [0, 0, 2 * LADO], [0, ALTO_SALA, 0], 12, 6, [-1, 0, 0], uvX, lPared);
  const muroZ = (z, n, hx0, hx1, hy0, hy1) => {          // pared con un hueco rectangular
    const p = (x0, x1, y0, y1) => { if (x1 > x0 + 0.01 && y1 > y0 + 0.01) sala.rej([x0, y0, z], [x1 - x0, 0, 0], [0, y1 - y0, 0], Math.ceil((x1 - x0) / 2), Math.ceil((y1 - y0) / 1.5), [0, 0, n], uvZ, lPared); };
    p(-LADO, hx0, 0, ALTO_SALA); p(hx1, LADO, 0, ALTO_SALA); p(hx0, hx1, 0, hy0); p(hx0, hx1, hy1, ALTO_SALA);
  };
  const ax0 = ABRE.x0 - CX, ax1 = ABRE.x1 - CX, px0 = PX - PA / 2, px1 = PX + PA / 2, py1 = PY + PH;
  muroZ(LADO, -1, ax0, ax1, 0, ABRE.y); muroZ(-LADO, 1, px0, px1, PY, py1);
  sala.caja(ax0, 0, LADO, ax0, ABRE.y, R + 0.1, 'X', uvX, borde); sala.caja(ax1, 0, LADO, ax1, ABRE.y, R + 0.1, 'x', uvX, borde); sala.caja(ax0, ABRE.y, LADO, ax1, ABRE.y, R + 0.1, 'y', uvP, borde);
  sala.quad([ax0, 0, LADO], [ax1, 0, LADO], [ax1, 0.004, R + 0.12], [ax0, 0.004, R + 0.12], [0, 1, 0], uvP, borde);
  // escalera flotante
  const z0 = -LADO + 0.02, z1 = -LADO + 1.25, lE = (x, y, z, n) => col(n[1] > 0 ? 1.0 : n[1] < 0 ? 0.4 : 0.66);
  for (let k = 0; k < N_ESC; k++) {
    const x = ESC_X0 + k * PASO_E, y = (k + 1) * ALZA;
    sala.caja(x, y - 0.05, z0, x + PASO_E + 0.02, y, z1, 'xYyZ', uvP, lE); sala.caja(x, y - ALZA, z0, x + 0.03, y - 0.05, z1 - 0.05, 'xXZ', uvX, lE);
    sala.caja(x, y - 0.32, z1 - 0.05, x + PASO_E, y - 0.04, z1, 'xXyZz', uvZ, lE);
  }
  sala.caja(ESC_X0 + N_ESC * PASO_E, PY - 0.08, z0, LADO, PY, z1, 'xYyZ', uvP, lE);
  add(sala, crema);
  const techo = new M(), lT = (x, y, z) => col(0.72 * ao(R - Math.abs(x)) * ao(R - Math.abs(z)));
  techo.rej([-LADO, ALTO_SALA, -LADO], [2 * LADO, 0, 0], [0, 0, 2 * LADO], 10, 10, [0, -1, 0], (x, y, z) => [x / 2.4, z / 2.4], lT);
  const mT = MAT.techo.clone(); mT.onBeforeCompile = MAT.techo.onBeforeCompile; mT.customProgramCacheKey = MAT.techo.customProgramCacheKey; mT.fog = false; add(techo, mT);
  const pan = new M(), uno = () => [1, 1, 1];
  for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const x = a * 2.4, z = b * 2.4, o = 0.34; pan.quad([x - o, ALTO_SALA - 0.012, z - o], [x + o, ALTO_SALA - 0.012, z - o], [x + o, ALTO_SALA - 0.012, z + o], [x - o, ALTO_SALA - 0.012, z + o], [0, -1, 0], (u, v, w) => [u > x ? 1 : 0, w > z ? 1 : 0], uno); }
  pan.quad([px0 - 0.4, PY, -R - 1], [px1 + 0.4, PY, -R - 1], [px1 + 0.4, py1 + 0.4, -R - 1], [px0 - 0.4, py1 + 0.4, -R - 1], [0, 0, 1], () => [0.4, 0.4], uno);       // luz de la vida real
  add(pan, MAT.panelOn);
  // la puertita
  const mP = std({ color: 0x8a5a34, vertexColors: true, roughness: 0.6, fog: false }, { relieve: 0, espec: 0.08 }), marco = new M(), zf = -LADO;
  marco.caja(px0 - 0.07, PY, zf - 0.2, px0, py1 + 0.07, zf + 0.04, 'xXZ', uvZ, lE); marco.caja(px1, PY, zf - 0.2, px1 + 0.07, py1 + 0.07, zf + 0.04, 'xXZ', uvZ, lE); marco.caja(px0, py1, zf - 0.2, px1, py1 + 0.07, zf + 0.04, 'yYZ', uvZ, lE);
  add(marco, mP);
  const hoja = new THREE.Group(), hm = new M(); hoja.position.set(px0, PY, zf - 0.04); centro.add(hoja);
  hm.caja(0.01, 0.01, -0.03, PA - 0.01, PH - 0.01, 0.02, 'xXyYzZ', uvZ, lE); hm.caja(PA - 0.16, PH * 0.48, 0.02, PA - 0.1, PH * 0.52, 0.06, 'xXyYZ', uvZ, () => col(1.5));
  hoja.add(new THREE.Mesh(hm.geo(), mP));

  // estantes: geometría de verdad cerca de la cámara y, más allá, una foto de ella misma
  const gT = tramo(), vis = sombreado(false);
  const rt = new THREE.WebGLRenderTarget(1024, 512, { type: media ? THREE.HalfFloatType : THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
  {
    const es = new THREE.Scene(), cam = new THREE.OrthographicCamera(-MITAD, MITAD, SEG / 2, -SEG / 2, 0.1, 20); cam.position.set(0, -SEG / 2, 0); cam.lookAt(0, -SEG / 2, 10);
    es.add(new THREE.Mesh(gT, new THREE.ShaderMaterial({ vertexColors: true, vertexShader: 'varying vec3 c; void main(){ c = color * (0.55 + 0.45 * abs(normal.z) + 0.3 * max(normal.y, 0.0)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 c; void main(){ gl_FragColor = vec4(c, 1.0); }' })));
    es.background = new THREE.Color(0.10, 0.08, 0.05); renderer.setRenderTarget(rt); renderer.render(es, cam); renderer.setRenderTarget(null); uAb.t.value = rt.texture;
  }
  const planos = new M(), B = ZB + 0.03;
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a)), q = (x, y) => [x * c + B * s, y, -x * s + B * c];
    const b = planos.p.length / 3;
    for (const [x, y] of [[-B, FONDO], [B, FONDO], [B, -0.3], [-B, -0.3]]) { planos.p.push(...q(x, y)); planos.n.push(-s, 0, -c); planos.uv.push((MITAD - x) / (2 * MITAD), (y + 0.3) / SEG); planos.c.push(1, 1, 1); }
    planos.i.push(b, b + 2, b + 1, b, b + 3, b + 2);
  }
  const lejos = add(planos, sombreado(true)); lejos.frustumCulled = false;
  const cerca = new THREE.InstancedMesh(gT, vis, 4 * K); cerca.frustumCulled = false; centro.add(cerca);
  let nivel = null; const mI = new THREE.Matrix4();
  function acomodar(y) {
    const i0 = Math.max(0, Math.floor((-y - 0.3) / SEG) - (K > 2 ? 1 : 0)); if (i0 === nivel) return; nivel = i0;
    for (let k = 0; k < K; k++) for (let l = 0; l < 4; l++) cerca.setMatrixAt(k * 4 + l, mI.makeRotationY(l * Math.PI / 2).setPosition(0, -0.3 - (i0 + k) * SEG, 0));
    cerca.instanceMatrix.needsUpdate = true; uAb.uGeo.value.set(-0.3 - i0 * SEG, -0.3 - (i0 + K) * SEG);
  }
  acomodar(0);
  // lámparas del vacío y su resplandor
  const gL = new THREE.PlaneGeometry(1.6, 0.5), lamp = new THREE.InstancedMesh(gL, new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.6, 3.8), fog: false }), 4 * (NL + 1)), cL = new THREE.Color();
  const halos = [], tH = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 1, 32, 32, 32); r.addColorStop(0, 'rgba(255,225,165,.9)'); r.addColorStop(0.25, 'rgba(255,200,120,.35)'); r.addColorStop(1, 'rgba(255,180,90,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  for (let j = 0; j <= NL; j++) {
    const y = j === NL ? FONDO + 4 : -30 - 24 * j;
    for (let l = 0; l < 4; l++) { const a = l * Math.PI / 2; lamp.setMatrixAt(j * 4 + l, mI.makeRotationY(a + Math.PI).setPosition(Math.sin(a) * 6.9, y, Math.cos(a) * 6.9)); lamp.setColorAt(j * 4 + l, cL.setScalar(0.006)); }
    const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: tH, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: 0.5 })); h.scale.setScalar(9); h.position.y = y; h.visible = false; centro.add(h); halos.push(h);
  }
  lamp.frustumCulled = false; centro.add(lamp);
  function prender(n) { uAb.uOn.value = n; for (let j = 0; j <= NL; j++) { halos[j].visible = j < n && j < NL; for (let l = 0; l < 4; l++) lamp.setColorAt(j * 4 + l, cL.setScalar(j < n ? 1 : 0.006)); } lamp.instanceColor.needsUpdate = true; }
  // fondo de concreto y sangre
  const fondo = new M(); fondo.rej([-B, FONDO, -B], [2 * B, 0, 0], [0, 0, 2 * B], 8, 8, [0, 1, 0], uvP, () => [0.42, 0.39, 0.34]); add(fondo, vis);
  const tS = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.translate(256, 256);
    const r = k => 95 + 26 * Math.sin(k * 3 + 1) + 16 * Math.sin(k * 7) + 9 * Math.sin(k * 13 + 2); x.beginPath(); for (let k = 0; k < 6.3; k += 0.05) x.lineTo(Math.cos(k) * r(k), Math.sin(k) * r(k)); x.fill();
    for (let k = 0; k < 130; k++) { const a = Math.random() * 6.28, d = 90 + Math.random() ** 1.6 * 160, t = (1 - d / 270) * 12 + 1; x.save(); x.rotate(a); x.beginPath(); x.ellipse(d, 0, t * (1 + Math.random() * 2.5), t, 0, 0, 6.3); x.fill(); x.restore(); }
    return new THREE.CanvasTexture(c);
  })();
  const mS = std({ color: 0x3a0202, alphaMap: tS, transparent: true, depthWrite: false, roughness: 0.15, fog: false, polygonOffset: true, polygonOffsetFactor: -3 }, { movil: true, espec: 0.06, brillo: 60 });
  const charco = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mS); charco.rotation.x = -Math.PI / 2; charco.visible = false; g.add(charco);
  const NG = 70, gG = new THREE.BufferGeometry(), pG = new Float32Array(NG * 3), vG = new Float32Array(NG * 3); gG.setAttribute('position', new THREE.BufferAttribute(pG, 3));
  const gotas = new THREE.Points(gG, new THREE.PointsMaterial({ color: 0x5a0505, size: 0.06, fog: false })); gotas.visible = false; gotas.frustumCulled = false; g.add(gotas);
  let tSangre = -1, tPuerta = 0;

  // lado de afuera, con el papel mural de los backrooms
  const ext = new Geo(), ux = (x, y, z) => [z / 2.9, y / 2.9], uz = (x, y) => [x / 2.9, y / 2.9], n = TACTIL ? 24 : 48;
  ext.rejilla([0.1, 0, -24.1], [0, 0, 24.2], [0, 2.9, 0], n, 4, 1, 0, 0, ux); ext.rejilla([-24.1, 0, -24.1], [0, 0, 24.2], [0, 2.9, 0], n, 4, -1, 0, 0, ux); ext.rejilla([-24.1, 0, -24.1], [24.2, 0, 0], [0, 2.9, 0], n, 4, 0, 0, -1, uz);
  ext.rejilla([-24.1, 0, 0.1], [ABRE.x0 + 24.1, 0, 0], [0, 2.9, 0], n, 4, 0, 0, 1, uz); ext.rejilla([ABRE.x1, 0, 0.1], [0.1 - ABRE.x1, 0, 0], [0, 2.9, 0], 4, 4, 0, 0, 1, uz); ext.rejilla([ABRE.x0, ABRE.y, 0.1], [ABRE.x1 - ABRE.x0, 0, 0], [0, 2.9 - ABRE.y, 0], 4, 1, 0, 0, 1, uz);
  g.add(ext.malla(MAT.muro));

  g.traverse(o => { if (o !== hoja) { o.updateMatrix(); o.matrixAutoUpdate = false; } });
  charco.matrixAutoUpdate = true;
  return {
    grupo: g, centro, prender,
    reiniciar() { prender(0); charco.visible = gotas.visible = false; tSangre = -1; },
    sangrar(x, z) {
      tSangre = 0; charco.position.set(x, FONDO + 0.02, z); charco.visible = gotas.visible = true; mS.userData.u.uHorneado.value.setRGB(1.3, 1.1, 0.9);
      for (let k = 0; k < NG; k++) { pG.set([x, FONDO + 0.2, z], k * 3); const a = Math.random() * 6.28, v = 1 + Math.random() * 5; vG.set([Math.cos(a) * v, 1.5 + Math.random() * 5, Math.sin(a) * v], k * 3); }
    },
    seguir(x, z) { if (tSangre < 0.7) charco.position.set(x, FONDO + 0.02, z); },
    actualizar(dt, cam, yo) {
      const dx = cam.position.x - CX, dz = cam.position.z - CZ, dentroS = Math.abs(dx) < R && Math.abs(dz) < R;
      centro.visible = dentroS || (dz > 0 && dz < 34 && Math.abs(dx) < 20);          // desde afuera solo se ve por la abertura
      if (!centro.visible) return;
      acomodar(cam.position.y); cerca.visible = lejos.visible = dentroS || dz < 20;
      const ab = yo.y > PY - 1.5 && Math.hypot(yo.x - CX - PX, yo.z - CZ + R) < 2.4;
      tPuerta += ((ab ? 1 : 0) - tPuerta) * Math.min(1, dt * 3); hoja.rotation.y = tPuerta * 1.9;
      if (tSangre >= 0) {
        tSangre += dt; charco.scale.setScalar(1.2 + 3.6 * (1 - Math.exp(-tSangre * 1.1)));
        if (tSangre < 2) { for (let k = 0; k < NG * 3; k += 3) { vG[k + 1] -= 9.8 * dt; pG[k] += vG[k] * dt; pG[k + 1] = Math.max(FONDO + 0.02, pG[k + 1] + vG[k + 1] * dt); pG[k + 2] += vG[k + 2] * dt; if (pG[k + 1] <= FONDO + 0.021) vG[k] = vG[k + 2] = 0; } gG.attributes.position.needsUpdate = true; }
      }
    },
  };
}

// ---------------------------------------------------------------- ragdoll: puntos unidos por distancias, y los huesos los siguen
const PTS = ['Cadera', 'neck_01', 'Cabeza', 'BrazoI', 'BrazoD', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'PiernaI', 'PiernaD', 'calf_l', 'calf_r', 'foot_l', 'foot_r'];
const TRONCO = [0, 1, 3, 4, 9, 10], MIEMBROS = [[3, 5], [4, 6], [5, 7], [6, 8], [9, 11], [10, 12], [11, 13], [12, 14], [1, 2]];
export class Ragdoll {
  constructor(per, x, y, z, ry, vx, vz) {
    this.per = per; this.g = new THREE.Group(); this.g.add(per.raiz); this.g.position.set(x, y, z); this.g.rotation.y = ry + Math.PI; this.g.updateMatrixWorld(true);
    this.p = PTS.map(n => per.H[n].getWorldPosition(new THREE.Vector3()));
    this.raizInv = per.raiz.matrixWorld.clone().invert();
    this.r = this.p.map(v => v.clone().applyMatrix4(this.raizInv));                     // reposo, en el espacio del cuerpo
    this.q0 = new Map(); const qi = per.raiz.getWorldQuaternion(new THREE.Quaternion()).invert();
    per.raiz.traverse(o => { if (o.isBone) this.q0.set(o, o.getWorldQuaternion(new THREE.Quaternion()).premultiply(qi)); });
    this.v = this.p.map((_, i) => new THREE.Vector3(vx + (Math.random() - 0.5) * 1.5, -1 + (Math.random() - 0.5) * 1.5, vz + (i === 1 || i === 2 ? vx * 0.3 : 0)));
    this.u = []; for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) this.u.push([TRONCO[a], TRONCO[b], this.p[TRONCO[a]].distanceTo(this.p[TRONCO[b]])]);
    for (const [a, b] of MIEMBROS) this.u.push([a, b, this.p[a].distanceTo(this.p[b])]);
    this.u.push([2, 3, this.p[2].distanceTo(this.p[3])], [2, 4, this.p[2].distanceTo(this.p[4])], [11, 12, 0.22, 1], [13, 14, 0.25, 1], [7, 0, 0.25, 1], [8, 0, 0.25, 1]);      // mínimo: no se cruzan
    this.b0 = this.base(this.r); this.t = 0; this.golpe = 0; this.prev = this.p.map(v => v.clone());
  }
  base(p) { const up = p[1].clone().sub(p[0]).normalize(), x = p[3].clone().sub(p[4]); x.addScaledVector(up, -x.dot(up)).normalize(); return new THREE.Matrix4().makeBasis(x, up, x.clone().cross(up)); }
  paso(dt) {
    const n = 3, h = dt / n, d = new THREE.Vector3(); this.t += dt;
    for (let s = 0; s < n; s++) {
      for (let i = 0; i < this.p.length; i++) {
        const v = this.v[i]; v.y -= 9.8 * h; v.multiplyScalar(1 - 0.2 * h);
        if (!this.golpe) { const f = i > 4 ? 16 : 5; v.x += Math.sin(this.t * 2.3 + i * 2.1) * f * h; v.z += Math.cos(this.t * 1.9 + i * 1.7) * f * h; v.y += Math.sin(this.t * 2.9 + i * 2.9) * f * 0.8 * h; }      // el viento lo revuelca
        this.prev[i].copy(this.p[i]); this.p[i].addScaledVector(v, h);
      }
      for (let k = 0; k < 7; k++) for (const [a, b, L, min] of this.u) { d.copy(this.p[b]).sub(this.p[a]); const l = d.length() || 1e-4; if (min && l > L) continue; d.multiplyScalar((l - L) / l * 0.5); this.p[a].add(d); this.p[b].sub(d); }
      for (let i = 0; i < this.p.length; i++) {
        const p = this.p[i], v = this.v[i]; v.copy(p).sub(this.prev[i]).divideScalar(h);
        for (const [e, c] of [['x', CX], ['z', CZ]]) { const o = p[e] - c, m = 6.75; if (Math.abs(o) > m) { p[e] = c + Math.sign(o) * m; v[e] *= -0.45; } }
        if (p.y < FONDO + 0.11) { if (!this.golpe) { this.golpe = this.t; for (const w of this.v) { w.x += (Math.random() - 0.5) * 5; w.z += (Math.random() - 0.5) * 5; } } p.y = FONDO + 0.11; v.y *= -0.12; v.x *= 0.7; v.z *= 0.7; }
        if (this.golpe) { v.y = Math.max(-18, Math.min(0.5, v.y)); const q = Math.hypot(v.x, v.z), m = this.t - this.golpe < 0.25 ? 2.2 : 0.5; if (q > m) { v.x *= m / q; v.z *= m / q; } }      // no rebota: se aplasta
      }
    }
    this.huesos();
  }
  huesos() {
    const { H, raiz } = this.per, q = new THREE.Quaternion().setFromRotationMatrix(this.base(this.p).multiply(this.b0.clone().transpose()));
    this.g.quaternion.copy(q); this.g.position.copy(this.p[0]).sub(this.r[0].clone().applyQuaternion(q)); raiz.position.set(0, 0, 0); raiz.quaternion.identity();
    const qi = q.clone().invert(), act = new Map();
    for (const [a, b] of MIEMBROS) {
      const hueso = H[PTS[a]], dr = this.r[b].clone().sub(this.r[a]).normalize(), d = this.p[b].clone().sub(this.p[a]).normalize().applyQuaternion(qi);
      const m = new THREE.Quaternion().setFromUnitVectors(dr, d).multiply(this.q0.get(hueso)); act.set(hueso, m);
      hueso.quaternion.copy((act.get(hueso.parent) || this.q0.get(hueso.parent) || new THREE.Quaternion()).clone().invert()).multiply(m);
    }
    if (this.golpe) { const k = Math.min(1, (this.t - this.golpe) * 6); H.Torso.scale.set(1 + 0.25 * k, 1, 1 - 0.45 * k); H.Cabeza.scale.set(1 + 0.2 * k, 1 - 0.15 * k, 1 - 0.35 * k); }
  }
}
