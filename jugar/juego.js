// Backrooms web multijugador (red local). Mapa infinito con la misma semilla para todos.
import * as THREE from 'three';
import { P, TACTIL, renderer, escena, camara, tex, horneable, MAT, sombra, muebles, MUEBLES, mueblesListos, pistolaLista, hombreListo, crearPersona,
  monstruosListos, crearMonstruoMalla, dibujar, adaptar, calidad } from './graficos.js';

const CELDA = 3, N = 8, TAM = CELDA * N, ALTO = 2.9, RADIO = 2;
const DIST_MONSTRUOS = 70, DIST_SALIDA = 70, MAX_MONSTRUOS = 8;
const OJOS = 1.65, RADIO_J = 0.3;
const AUTO = P.has('auto');
const $ = id => document.getElementById(id);

// ---------------------------------------------------------------- azar con semilla
let semilla = 1;
function hash(a, b, c) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul((b | 0) + 0x632be5ab, 0x165667b1);
  h ^= Math.imul((c | 0) + 0x9e3779b9, 0x85ebca6b) ^ Math.imul(semilla, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

// ---------------------------------------------------------------- mapa
function luzTrozo(cx, cz) {
  if (Math.abs(cx) <= 1 && Math.abs(cz) <= 1) return 1;
  if (hash(cx, cz, 11) < 0.34) return 0.025;            // zona apagada
  return 0.78 + 0.22 * hash(cx, cz, 12);
}
const suave = t => t * t * (3 - 2 * t);
function luz(x, z) {
  const fx = x / TAM - 0.5, fz = z / TAM - 0.5;
  const ix = Math.floor(fx), iz = Math.floor(fz);
  const u = suave(fx - ix), v = suave(fz - iz);
  const a = luzTrozo(ix, iz), b = luzTrozo(ix + 1, iz), c = luzTrozo(ix, iz + 1), d = luzTrozo(ix + 1, iz + 1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
function esSalida(cx, cz) {
  const d = Math.hypot((cx + 0.5) * TAM, (cz + 0.5) * TAM);
  return d > DIST_SALIDA && hash(cx, cz, 31) < 0.11;
}
const SX = 3, SZ = 4;
function bloqueada(i, j) {          // celdas sin paredes: el inicio y el frente de las cintas
  if (i >= -2 && i <= 1 && j >= -2 && j <= 1) return true;
  const cx = Math.floor(i / N), cz = Math.floor(j / N);
  if (esSalida(cx, cz)) {
    const li = i - cx * N, lj = j - cz * N;
    if (li >= SX - 1 && li <= SX + 1 && lj >= SZ && lj <= SZ + 1) return true;
  }
  return false;
}
function densidad(i, j) { return 0.3 + 0.16 * hash(Math.floor(i / N), Math.floor(j / N), 21); }
function paredE(i, j) { return !bloqueada(i, j) && !bloqueada(i + 1, j) && hash(i, j, 1) < densidad(i, j); }
function paredN(i, j) { return !bloqueada(i, j) && !bloqueada(i, j + 1) && hash(i, j, 2) < densidad(i, j); }

const cacheDatos = new Map();
function datosTrozo(cx, cz) {
  const k = cx + ',' + cz;
  let d = cacheDatos.get(k);
  if (d) return d;
  if (cacheDatos.size > 600) cacheDatos.clear();
  d = { cx, cz, cajas: [], dinteles: [], paneles: [], muebles: [], salida: null };
  const G = 0.1;
  const pared = (x0, z0, x1, z1) => d.cajas.push({ x0, z0, x1, z1 });
  for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) {
    const i = cx * N + a, j = cz * N + b;
    const x = i * CELDA, z = j * CELDA;
    if (paredE(i, j)) {
      const px = x + CELDA;
      if (hash(i, j, 3) < 0.3) {          // con puerta
        pared(px - G, z - G, px + G, z + 1.0); pared(px - G, z + 2.0, px + G, z + CELDA + G);
        d.dinteles.push({ x0: px - G, z0: z + 1.0, x1: px + G, z1: z + 2.0 });
      } else pared(px - G, z - G, px + G, z + CELDA + G);
    }
    if (paredN(i, j)) {
      const pz = z + CELDA;
      if (hash(i, j, 4) < 0.3) {
        pared(x - G, pz - G, x + 1.0, pz + G); pared(x + 2.0, pz - G, x + CELDA + G, pz + G);
        d.dinteles.push({ x0: x + 1.0, z0: pz - G, x1: x + 2.0, z1: pz + G });
      } else pared(x - G, pz - G, x + CELDA + G, pz + G);
    }
    if (!bloqueada(i, j) && !bloqueada(i - 1, j) && !bloqueada(i, j - 1) && !bloqueada(i - 1, j - 1) && hash(i, j, 5) < 0.05)
      pared(x - 0.35, z - 0.35, x + 0.35, z + 0.35);   // columna
    d.paneles.push({ x: x + 1.5, z: z + 1.5, on: panelEncendido(i, j), rot: (i + j) & 1 });
  }
  // muebles noclipeados (sin colisión, medio hundidos y torcidos)
  const n = 3 + Math.floor(hash(cx, cz, 40) * 6);
  for (let m = 0; m < n; m++) {
    const h = q => hash(cx * 31 + m, cz, 50 + q);
    const fx = (cx + h(1)) * TAM, fz = (cz + h(2)) * TAM;
    if (Math.hypot(fx, fz) < 7) continue;          // nada encima del punto de inicio
    d.muebles.push({
      tipo: Math.floor(h(0) * MUEBLES.length), x: fx, z: fz,
      y: -0.7 * h(3) * (h(4) < 0.5 ? 1 : 0), ry: h(5) * 6.28, rx: (h(6) - 0.5) * 0.7, rz: (h(7) - 0.5) * 0.7,
    });
  }
  if (esSalida(cx, cz)) {
    const wx = (cx * N + SX + 0.5) * CELDA, wz = (cz * N + SZ + 0.5) * CELDA;
    d.cajas.push({ x0: wx - 1.4, z0: wz - 0.1, x1: wx + 1.4, z1: wz + 0.1, salida: true });
    d.salida = { x: wx, z: wz };
  }
  cacheDatos.set(k, d);
  return d;
}
function cajasCerca(x, z) {
  const cx = Math.floor(x / TAM), cz = Math.floor(z / TAM), r = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const lista = datosTrozo(cx + a, cz + b).cajas;
    for (const c of lista) r.push(c);
  }
  return r;
}
function mover(o, dx, dz, rad) {          // círculo contra paredes, deslizándose
  o.x += dx; o.z += dz;
  const cajas = cajasCerca(o.x, o.z);
  for (let it = 0; it < 2; it++) for (const c of cajas) {
    const px = Math.max(c.x0, Math.min(o.x, c.x1)), pz = Math.max(c.z0, Math.min(o.z, c.z1));
    const ex = o.x - px, ez = o.z - pz, d2 = ex * ex + ez * ez;
    if (d2 >= rad * rad) continue;
    if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (rad - d) / d; o.x += ex * k; o.z += ez * k; }
    else {
      const izq = o.x - c.x0, der = c.x1 - o.x, abj = o.z - c.z0, arr = c.z1 - o.z, m = Math.min(izq, der, abj, arr);
      if (m === izq) o.x = c.x0 - rad; else if (m === der) o.x = c.x1 + rad; else if (m === abj) o.z = c.z0 - rad; else o.z = c.z1 + rad;
    }
  }
}
function dentroDePared(x, z) {
  for (const c of datosTrozo(Math.floor(x / TAM), Math.floor(z / TAM)).cajas)
    if (x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1) return true;
  return false;
}
function visible(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az), pasos = Math.ceil(d / 0.4);
  for (let s = 1; s < pasos; s++) {
    const t = s / pasos;
    if (dentroDePared(ax + (bx - ax) * t, az + (bz - az) * t)) return false;
  }
  return true;
}

// ---------------------------------------------------------------- luz horneada
const memoPanel = new Map(), memoCajas = new Map();
function panelEncendido(i, j) {
  const k = i * 1000003 + j; let v = memoPanel.get(k);
  if (v === undefined) { if (memoPanel.size > 20000) memoPanel.clear(); memoPanel.set(k, v = luz((i + 0.5) * CELDA, (j + 0.5) * CELDA) > 0.35 && hash(i, j, 6) > 0.07); }
  return v;
}
function cajasCelda(i, j) {             // paredes que pueden tapar las lámparas vecinas
  const k = i * 1000003 + j; let v = memoCajas.get(k);
  if (!v) {
    if (memoCajas.size > 4000) memoCajas.clear();
    const x0 = (i - 0.6) * CELDA, x1 = (i + 1.6) * CELDA, z0 = (j - 0.6) * CELDA, z1 = (j + 1.6) * CELDA;
    memoCajas.set(k, v = cajasCerca((i + 0.5) * CELDA, (j + 0.5) * CELDA).filter(c => c.x1 > x0 && c.x0 < x1 && c.z1 > z0 && c.z0 < z1));
  }
  return v;
}
function tapado(cajas, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, ix = 1 / (dx || 1e-9), iz = 1 / (dz || 1e-9);
  for (const c of cajas) {
    if (ax > c.x0 && ax < c.x1 && az > c.z0 && az < c.z1) continue;
    let a = (c.x0 - ax) * ix, b = (c.x1 - ax) * ix; if (a > b) { const t = a; a = b; b = t; }
    let d = (c.z0 - az) * iz, e = (c.z1 - az) * iz; if (d > e) { const t = d; d = e; e = t; }
    const t0 = Math.max(a, d, 0), t1 = Math.min(b, e, 1);
    if (t0 < t1) return true;
  }
  return false;
}
// luz que llega a un punto: lámparas directas (con sombra de las paredes) + rebote cálido
function horneado(x, y, z, nx = 0, ny = 1, nz = 0) {
  const i = Math.floor(x / CELDA), j = Math.floor(z / CELDA), cajas = cajasCelda(i, j);
  let dir = 0, reb = luz(x, z) * 0.26;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    if (!panelEncendido(i + a, j + b)) continue;
    const px = (i + a + 0.5) * CELDA, pz = (j + b + 0.5) * CELDA, dx = px - x, dz = pz - z, h2 = dx * dx + dz * dz;
    if (h2 > 20 || tapado(cajas, x, z, px, pz)) continue;
    if (ny < -0.5) { reb += 0.34 / (1 + h2 * 0.5); continue; }       // el techo solo recibe rebote y el halo de la lámpara
    const dy = Math.max(ALTO - y, 0.1), d2 = h2 + dy * dy + 0.15, d = Math.sqrt(d2);
    const cs = (nx * dx + ny * dy + nz * dz) / d; if (cs > 0) dir += 4.6 * cs * (dy / d) / d2;
    reb += 0.05 / (1 + h2 * 0.3);
  }
  if (ny < 0.5) reb *= 0.65 + 0.35 * Math.min(1, y / 0.6);
  return [dir + reb, dir * 0.95 + reb * 0.87, dir * 0.82 + reb * 0.62];
}

class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  quad(v, nx, ny, nz, uvf, brillo = horneado) {
    const b = this.p.length / 3;
    for (const [x, y, z] of v) {
      this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(...uvf(x, y, z));
      this.c.push(...brillo(x + nx * 0.02, y, z + nz * 0.02, nx, ny, nz));
    }
    this.cara(v[0], v[1], v[2], nx, ny, nz, b, b + 1, b + 2, b + 3);
  }
  cara(a, b1, c, nx, ny, nz, i0, i1, i2, i3) {     // orienta los triángulos hacia la normal
    const ux = b1[0] - a[0], uy = b1[1] - a[1], uz = b1[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    if ((uy * wz - uz * wy) * nx + (uz * wx - ux * wz) * ny + (ux * wy - uy * wx) * nz >= 0) this.i.push(i0, i1, i2, i0, i2, i3);
    else this.i.push(i0, i2, i1, i0, i3, i2);
  }
  // rejilla entre el punto o y los lados u, v (vectores completos), con nu x nv cuadros
  rejilla(o, u, v, nu, nv, nx, ny, nz, uvf, extra) {
    const b = this.p.length / 3, q = (s, t) => [o[0] + u[0] * s + v[0] * t, o[1] + u[1] * s + v[1] * t, o[2] + u[2] * s + v[2] * t];
    for (let t = 0; t <= nv; t++) for (let s = 0; s <= nu; s++) {
      const [x, y, z] = q(s / nu, t / nv);
      const l = horneado(x + nx * 0.02, y, z + nz * 0.02, nx, ny, nz), k = extra ? extra(x, z) : 1;
      this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(...uvf(x, y, z)); this.c.push(l[0] * k, l[1] * k, l[2] * k);
    }
    for (let t = 0; t < nv; t++) for (let s = 0; s < nu; s++) {
      const k = b + t * (nu + 1) + s;
      this.cara(q(s / nu, t / nv), q((s + 1) / nu, t / nv), q((s + 1) / nu, (t + 1) / nv), nx, ny, nz, k, k + 1, k + nu + 2, k + nu + 1);
    }
  }
  // caras laterales (y la de abajo si se pide) de una caja recta, subdivididas para que se vea la luz
  muros(c, y0, y1, paso, abajo) {
    const a = c.x1 - c.x0, l = c.z1 - c.z0, h = y1 - y0, n = m => Math.max(1, Math.round(m / paso)), ux = (x, y, z) => [z / 2.9, y / 2.9], uz = (x, y) => [x / 2.9, y / 2.9];
    this.rejilla([c.x0, y0, c.z0], [0, 0, l], [0, h, 0], n(l), n(h), -1, 0, 0, ux); this.rejilla([c.x1, y0, c.z0], [0, 0, l], [0, h, 0], n(l), n(h), 1, 0, 0, ux);
    this.rejilla([c.x0, y0, c.z0], [a, 0, 0], [0, h, 0], n(a), n(h), 0, 0, -1, uz); this.rejilla([c.x0, y0, c.z1], [a, 0, 0], [0, h, 0], n(a), n(h), 0, 0, 1, uz);
    if (abajo) this.quad([[c.x0, y0, c.z0], [c.x1, y0, c.z0], [c.x1, y0, c.z1], [c.x0, y0, c.z1]], 0, -1, 0, (x, y, z) => [x / 2.9, z / 2.9]);
  }
  malla(mat) {
    if (!this.i.length) return null;
    const g = new THREE.BufferGeometry();
    for (const [n, d, k] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.uv, 2], ['color', this.c, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(d, k));
    g.setIndex(this.i);
    return new THREE.Mesh(g, mat);
  }
}

const linterna = new THREE.SpotLight(0xfff0d2, 0, 32, 0.5, 0.75, 1.25);
linterna.position.set(0.1, -0.08, -0.62);      // delante de la pistola, para no quemarla
camara.add(linterna); camara.add(linterna.target); linterna.target.position.set(0, 0, -6);
let linternaOn = P.has('linterna');

// ---------------------------------------------------------------- trozos
const PASO = TACTIL ? 0.75 : 0.5;
const trozos = new Map();
function construirTrozo(cx, cz) {
  const d = datosTrozo(cx, cz), grupo = new THREE.Group();
  const muro = new Geo(), piso = new Geo(), techo = new Geo(), on = new Geo(), off = new Geo(), zocalo = new Geo(), vacio = new Geo(), cinta = new Geo();
  const x0 = cx * TAM, z0 = cz * TAM, n = TAM / PASO;
  const apoyados = d.muebles.filter(f => f.y > -0.4);
  const contacto = (x, z) => {            // sombra en la alfombra alrededor de muebles y al pie de las paredes
    let k = 1;
    for (const f of apoyados) { const r = (f.x - x) ** 2 + (f.z - z) ** 2; if (r < 3) k *= 1 - 0.5 * Math.exp(-r * 2.2); }
    if (dentroDePared(x, z)) k *= 0.6;
    return k;
  };
  piso.rejilla([x0, 0, z0], [TAM, 0, 0], [0, 0, TAM], n, n, 0, 1, 0, (x, y, z) => [x / 2, z / 2], contacto);
  techo.rejilla([x0, ALTO, z0], [TAM, 0, 0], [0, 0, TAM], n, n, 0, -1, 0, (x, y, z) => [x / 2.4, z / 2.4], (x, z) => dentroDePared(x, z) ? 0.75 : 1);
  for (const c of d.cajas) {
    muro.muros(c, 0, ALTO, PASO);
    if (c.salida) continue;
    const e = 0.013, b = { x0: c.x0 - e, x1: c.x1 + e, z0: c.z0 - e, z1: c.z1 + e };
    zocalo.muros(b, 0, 0.095, 1.5);
    zocalo.quad([[b.x0, 0.095, b.z0], [b.x1, 0.095, b.z0], [b.x1, 0.095, b.z1], [b.x0, 0.095, b.z1]], 0, 1, 0, () => [0, 0]);
    zocalo.muros(b, ALTO - 0.03, ALTO, 1.5, true);
  }
  for (const c of d.dinteles) muro.muros(c, 2.15, ALTO, 0.5, true);
  for (const p of d.paneles) {
    const w = p.rot ? 0.6 : 1.2, h = p.rot ? 1.2 : 0.6, y = ALTO - 0.012;
    (p.on ? on : off).quad([[p.x - w / 2, y, p.z - h / 2], [p.x + w / 2, y, p.z - h / 2], [p.x + w / 2, y, p.z + h / 2], [p.x - w / 2, y, p.z + h / 2]],
      0, -1, 0, (x, y, z) => p.rot ? [x > p.x ? 1 : 0, z > p.z ? 1 : 0] : [z > p.z ? 1 : 0, x > p.x ? 1 : 0]);
  }
  let salida = null;
  if (d.salida) {
    const { x, z } = d.salida, fz = z + 0.104, W = 1.1, H = 2.15, g = 0.09;
    vacio.quad([[x - W / 2, 0.01, fz], [x + W / 2, 0.01, fz], [x + W / 2, H, fz], [x - W / 2, H, fz]], 0, 0, 1, () => [0, 0]);
    const tira = (a0, b0, a1, b1, z2) => cinta.quad([[a0, b0, z2], [a1, b0, z2], [a1, b1, z2], [a0, b1, z2]], 0, 0, 1, (x, y) => b1 - b0 > a1 - a0 ? [y / 0.5, (x - a0) / g] : [x / 0.5, (y - b0) / g]);
    tira(x - W / 2 - g, 0.01, x - W / 2, H + g, fz + 0.002); tira(x + W / 2, 0.01, x + W / 2 + g, H + g, fz + 0.002);
    tira(x - W / 2 - g, H, x + W / 2 + g, H + g, fz + 0.003); tira(x - W / 2 - g, 0.01, x + W / 2 + g, 0.01 + g, fz + 0.003);
    salida = { x, z: fz };
  }
  for (const [g, mat] of [[muro, MAT.muro], [piso, MAT.alfombra], [techo, MAT.techo], [zocalo, MAT.zocalo], [on, MAT.panelOn], [off, MAT.panelOff], [vacio, MAT.vacio], [cinta, MAT.cinta]]) {
    const malla = g.malla(mat); if (malla) grupo.add(malla);
  }
  escena.add(grupo);
  const t = { grupo, datos: d, salida, estatica: null, amueblado: false };
  amueblar(t); ponerEstatica(t);
  return t;
}
let hayMuebles = false;
mueblesListos.then(() => { hayMuebles = true; for (const t of trozos.values()) amueblar(t); }, e => console.error('muebles', e));
function amueblar(t) {
  if (!hayMuebles || t.amueblado) return; t.amueblado = true;
  const porTipo = new Map();
  for (const f of t.datos.muebles) { if (!porTipo.has(f.tipo)) porTipo.set(f.tipo, []); porTipo.get(f.tipo).push(f); }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(), uno = new THREE.Vector3(1, 1, 1);
  for (const [tipo, lista] of porTipo) {
    const im = new THREE.InstancedMesh(muebles[tipo].geo, muebles[tipo].mat, lista.length);
    lista.forEach((f, k) => {
      e.set(f.rx, f.ry, f.rz); q.setFromEuler(e); m.compose(new THREE.Vector3(f.x, f.y, f.z), q, uno); im.setMatrixAt(k, m);
      im.setColorAt(k, c.setRGB(...horneado(f.x, 0.6, f.z)));
    });
    t.grupo.add(im);
  }
}
function ponerEstatica(t) {
  if (!t.salida || t.estatica || !audio.listo) return;
  const s = t.estatica = new THREE.PositionalAudio(oyente); s.setBuffer(buf.estatica); s.setLoop(true);
  s.setRefDistance(1.5); s.setVolume(0.9); s.position.set(t.salida.x, 1.2, t.salida.z);
  t.grupo.add(s); s.play();
}
function quitarTrozo(k, t) {
  if (t.estatica) { try { t.estatica.stop(); } catch (e) { } }
  escena.remove(t.grupo);
  t.grupo.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.geometry) o.geometry.dispose(); });
  trozos.delete(k);
}
function actualizarTrozos(x, z, todos) {      // al caminar arma uno por cuadro, el más cercano primero, para no dar tirones
  const cx = Math.floor(x / TAM), cz = Math.floor(z / TAM), faltan = [];
  for (let a = -RADIO; a <= RADIO; a++) for (let b = -RADIO; b <= RADIO; b++)
    if (!trozos.has((cx + a) + ',' + (cz + b))) faltan.push([((cx + a + 0.5) * TAM - x) ** 2 + ((cz + b + 0.5) * TAM - z) ** 2, cx + a, cz + b]);
  faltan.sort((p, q) => p[0] - q[0]);
  for (const [d, a, b] of faltan) { trozos.set(a + ',' + b, construirTrozo(a, b)); if (!todos && d > TAM * TAM) break; }
  for (const [k, t] of trozos) if (Math.abs(t.datos.cx - cx) > RADIO + 1 || Math.abs(t.datos.cz - cz) > RADIO + 1) quitarTrozo(k, t);
}
const NIEBLA = new THREE.Color(0x2a2410);

// ---------------------------------------------------------------- audio
const oyente = new THREE.AudioListener();
camara.add(oyente);
const buf = {}, audio = { listo: false };
const NOMBRES = ['musica', 'ultimo_video', 'disparo', 'rugido', 'grito', 'dron', 'estatica', 'jumpscare', 'paso_0', 'paso_1', 'paso_2', 'paso_3',
  'paso_monstruo_0', 'paso_monstruo_1', 'gemido', 'impacto'];
let musica, zumbido;
function cargarAudio() {
  if (audio.cargando) return; audio.cargando = true;
  oyente.context.resume();
  const al = new THREE.AudioLoader();
  let faltan = NOMBRES.length;
  for (const n of NOMBRES) al.load(`audio/${n}.mp3`, b => { buf[n] = b; if (--faltan === 0) audioListo(); }, undefined, () => { if (--faltan === 0) audioListo(); });
}
function audioListo() {
  audio.listo = true;
  musica = new THREE.Audio(oyente); musica.setBuffer(buf.musica); musica.setLoop(true); musica.setVolume(0.75); musica.play();
  zumbido = new THREE.Audio(oyente); zumbido.setBuffer(buf.dron); zumbido.setLoop(true); zumbido.setVolume(0); zumbido.play();
  for (const t of trozos.values()) ponerEstatica(t);
}
function sonido(n, vol = 1) {
  if (!audio.listo || !buf[n]) return;
  const s = new THREE.Audio(oyente); s.setBuffer(buf[n]); s.setVolume(vol); s.play();
  s.source.onended = () => s.disconnect();
}
function sonido3D(n, x, y, z, vol = 1, ref = 3) {
  if (!audio.listo || !buf[n]) return;
  const s = new THREE.PositionalAudio(oyente); s.setBuffer(buf[n]); s.setVolume(vol); s.setRefDistance(ref); s.setRolloffFactor(1.3);
  s.position.set(x, y, z); escena.add(s); s.play();
  s.source.onended = () => { escena.remove(s); s.disconnect(); };
}
// sonido del último video: cada 34 s, la 1ª y 2ª vez siempre; después a veces no; suena 3 veces seguidas y fuerte
let proxVideo = 34, vecesVideo = 0;
function actualizarVideo(dt) {
  proxVideo -= dt; if (proxVideo > 0 || !audio.listo) return;
  const dur = buf.ultimo_video ? buf.ultimo_video.duration : 5;
  if (vecesVideo < 2 || Math.random() >= 0.35) {
    vecesVideo++;
    const s = new THREE.Audio(oyente); s.setBuffer(buf.ultimo_video); s.setVolume(2.2); s.setLoop(true); s.play();
    setTimeout(() => { try { s.stop(); s.disconnect(); } catch (e) { } }, dur * 3 * 1000);
    proxVideo = dur * 3 + 34;
  } else proxVideo = 34;
}

// ---------------------------------------------------------------- jugador
const yo = { x: 0, z: 0, ry: 0, rx: 0, vivo: true, balas: 5, energia: 1, mv: 0, paso: 0, bob: 0 };
let enJuego = false, bloqueado = false;
const teclas = new Set();
addEventListener('keydown', e => {
  teclas.add(e.code);
  if (!enJuego) return;
  if (e.code === 'KeyF') { linternaOn = !linternaOn; }
  if (e.code === 'KeyR') document.body.classList.toggle('vhs');
});
addEventListener('keyup', e => teclas.delete(e.code));
addEventListener('mousemove', e => {
  if (!bloqueado || !yo.vivo) return;
  yo.ry -= e.movementX * 0.0022; yo.rx = Math.max(-1.45, Math.min(1.45, yo.rx - e.movementY * 0.0022));
});
addEventListener('mousedown', e => {
  if (!enJuego || TACTIL) return;
  if (!bloqueado) { capturarRaton(); return; }
  if (e.button === 0) disparar();
});
document.addEventListener('pointerlockchange', () => {
  bloqueado = document.pointerLockElement === renderer.domElement;
  if (!bloqueado && enJuego && yo.vivo && $('escape').classList.contains('oculto')) {
    $('menu').classList.remove('oculto'); $('jugar').textContent = 'CONTINUAR';
  } else if (bloqueado) $('menu').classList.add('oculto');
});

// ---------------------------------------------------------------- celular
const palanca = { f: 0, s: 0, corre: false };
function capturarRaton() {
  if (!TACTIL) { renderer.domElement.requestPointerLock(); return; }
  $('menu').classList.add('oculto'); $('tactil').classList.remove('oculto');
  const d = document.documentElement;
  if (!document.fullscreenElement && d.requestFullscreen)
    d.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => { });
}
function soltarRaton() {
  if (TACTIL) { $('tactil').classList.add('oculto'); palanca.f = palanca.s = 0; palanca.corre = false; } else if (document.pointerLockElement) document.exitPointerLock();
}
if (TACTIL) {
  document.body.classList.add('tactil');
  const zona = $('tactil'), base = $('palanca'), bola = base.firstElementChild, R = 52;
  let idMover = null, idMirar = null, ox = 0, oy = 0, mx = 0, my = 0;
  const soltarPalanca = () => { idMover = null; palanca.f = palanca.s = 0; palanca.corre = false; base.classList.remove('activa', 'corre'); base.style.left = base.style.top = ''; bola.style.transform = ''; };
  zona.addEventListener('touchstart', e => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.target.closest('button')) continue;
      if (t.clientX < innerWidth * 0.45 && idMover === null) {       // la palanca nace donde cae el pulgar
        idMover = t.identifier; ox = t.clientX; oy = t.clientY; base.classList.add('activa'); base.style.left = ox + 'px'; base.style.top = oy + 'px';
      } else if (idMirar === null) { idMirar = t.identifier; mx = t.clientX; my = t.clientY; }
    }
  }, { passive: false });
  zona.addEventListener('touchmove', e => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === idMover) {
        let dx = t.clientX - ox, dy = t.clientY - oy; const d = Math.hypot(dx, dy), k = d > R ? R / d : 1;
        palanca.corre = d > R * 1.35 && dy < 0; dx *= k; dy *= k;
        palanca.s = Math.abs(dx) < 6 ? 0 : dx / R; palanca.f = Math.abs(dy) < 6 ? 0 : -dy / R;
        bola.style.transform = `translate(${dx}px,${dy}px)`; base.classList.toggle('corre', palanca.corre);
      } else if (t.identifier === idMirar) {
        if (yo.vivo) {
          yo.ry -= (t.clientX - mx) * 0.0055; yo.rx = Math.max(-1.45, Math.min(1.45, yo.rx - (t.clientY - my) * 0.0045));
        }
        mx = t.clientX; my = t.clientY;
      }
    }
  }, { passive: false });
  const fin = e => { for (const t of e.changedTouches) { if (t.identifier === idMover) soltarPalanca(); if (t.identifier === idMirar) idMirar = null; } };
  zona.addEventListener('touchend', fin); zona.addEventListener('touchcancel', fin);
  const boton = (id, f) => $(id).addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); if (enJuego) f(); }, { passive: false });
  boton('bFuego', () => disparar());
  boton('bLuz', () => { linternaOn = !linternaOn; $('bLuz').classList.toggle('si', linternaOn); });
  boton('bRec', () => $('bRec').classList.toggle('si', document.body.classList.toggle('vhs')));
  boton('bPausa', () => { soltarPalanca(); soltarRaton(); $('menu').classList.remove('oculto'); $('jugar').textContent = 'CONTINUAR'; });
  document.addEventListener('contextmenu', e => e.preventDefault());
}

// pistola en la mano
const arma = new THREE.Group(), armaX = () => innerWidth < innerHeight ? 0.09 : 0.17;
let matArma = null;
pistolaLista.then(({ geo, mat }) => { matArma = mat; arma.add(new THREE.Mesh(geo, mat)); }, e => console.error('pistola', e));
arma.position.set(armaX(), -0.15, -0.4);
camara.add(arma);
const fogonazo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex('tex/fogonazo.png', 1), color: 0xffd9a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
fogonazo.scale.set(0.25, 0.25, 1); fogonazo.position.set(armaX(), -0.1, -0.62); fogonazo.visible = false; camara.add(fogonazo);
const luzDisparo = new THREE.PointLight(0xffc070, 0, 14, 1.5); luzDisparo.position.set(0.2, -0.1, -0.8); camara.add(luzDisparo);
let retroceso = 0, tFlash = 0;
const rc = new THREE.Raycaster();
function disparar() {
  if (!yo.vivo) return;
  if (yo.balas <= 0) { sonido('impacto', 0.25); return; }
  yo.balas--; actualizarHUD();
  sonido('disparo', 1); retroceso = 1; tFlash = 0.06;
  const p = camara.getWorldPosition(new THREE.Vector3());
  enviar({ t: 'disparo', x: p.x, y: p.y, z: p.z });
  enviar({ t: 'ruido', alAnfitrion: 1, x: yo.x, z: yo.z });
  rc.setFromCamera(new THREE.Vector2(0, 0), camara); rc.far = 60;
  const objs = []; for (const m of monstruosVis.values()) if (!m.muriendo) objs.push(m.obj);
  const hits = rc.intersectObjects(objs, true);
  if (hits.length) {
    const h = hits[0]; let o = h.object; while (o && !o.userData.idMonstruo) o = o.parent;
    if (o && visible(yo.x, yo.z, h.point.x, h.point.z)) enviar({ t: 'tiro', alAnfitrion: 1, id: o.userData.idMonstruo });
  }
}

// ---------------------------------------------------------------- otros jugadores
const remotos = new Map();
function etiqueta(texto, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d'); g.font = 'bold 30px Courier New'; g.textAlign = 'center';
  g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 10, 256, 44); g.fillStyle = color; g.fillText(texto, 128, 43);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: true, transparent: true, color: new THREE.Color(2.2, 2.2, 2.2) }));
  s.scale.set(1.0, 0.25, 1); s.position.y = 2.05; return s;
}
function crearAvatar(color, nombre) {
  const g = new THREE.Group(), cuerpo = new THREE.Group(), piso = sombra(1.1);
  g.add(cuerpo, piso); const et = etiqueta(nombre, color); g.add(et); escena.add(g);
  const av = { g, cuerpo, piso, et, per: null, arma: null, matArma: null };
  hombreListo.then(() => { av.per = crearPersona(color); cuerpo.add(av.per.raiz); }, e => console.error('persona', e));
  pistolaLista.then(({ geo, mat }) => { av.arma = new THREE.Mesh(geo, av.matArma = horneable(mat.clone(), { movil: true, espec: 0.5, brillo: 45 })); cuerpo.add(av.arma); });
  return av;
}
const vMano = new THREE.Vector3();
function posar(r) {                 // camina, corre y apunta con huesos de verdad
  if (!r.per) return;
  const { girar, H } = r.per, amp = r.vivo ? Math.min(1, r.mv / 3) : 0, corre = r.mv > 4 ? 1 : 0;
  const s = Math.sin(r.fase), c = Math.cos(r.fase), A = (0.45 + 0.25 * corre) * amp, resp = Math.sin(performance.now() / 900 + r.id) * 0.012;
  girar('Torso', 0.04 + 0.16 * corre + resp, 0); girar('Cabeza', -0.03 - 0.1 * corre, 0);
  girar('PiernaI', s * A, 0); girar('PiernaD', -s * A, 0);
  girar('calf_l', -Math.max(0, c) * (0.9 + 0.5 * corre) * amp - 0.05, 0); girar('calf_r', -Math.max(0, -c) * (0.9 + 0.5 * corre) * amp - 0.05, 0);
  if (r.vivo) {
    girar('BrazoD', 0.85, 0); girar('lowerarm_r', 0.65, 0);
    girar('BrazoI', -s * A * 0.8 + 0.05, 0); girar('lowerarm_l', 0.25 + corre * 1.0, 0);
  } else { girar('BrazoD', 1.2, -0.9); girar('lowerarm_r', 1.3, -0.9); girar('BrazoI', 0.4, 0.7); girar('lowerarm_l', 0.7, 0.8); }
  if (r.arma && H.hand_r) {
    r.arma.visible = r.vivo; H.hand_r.getWorldPosition(vMano); r.cuerpo.worldToLocal(vMano);
    r.arma.position.set(vMano.x, vMano.y + 0.03, vMano.z + 0.13); r.arma.rotation.y = Math.PI;
  }
}
function alumbrar(mat, x, y, z) { if (mat) mat.userData.u.uHorneado.value.setRGB(...horneado(x, y, z)); }
function agregarRemoto(o) {
  if (remotos.has(o.id)) return;
  const av = crearAvatar(o.color, o.nombre);
  av.g.visible = false;
  remotos.set(o.id, Object.assign(av, { id: o.id, nombre: o.nombre, color: o.color, x: 0, z: 0, ry: 0, tx: 0, tz: 0, tr: 0, mv: 0, vivo: true, fase: 0, paso: 0, visto: false }));
  actualizarLista();
}
function quitarRemoto(id) {
  const r = remotos.get(id); if (!r) return;
  escena.remove(r.g); remotos.delete(id); aviso(`${r.nombre} salió`); actualizarLista();
}
function actualizarRemoto(m) {
  const r = remotos.get(m.de); if (!r) return;
  r.tx = m.x; r.tz = m.z; r.tr = m.ry; r.mv = m.mv; r.vivo = m.v; r.jugando = m.j;
  if (!r.visto) { r.x = m.x; r.z = m.z; r.ry = m.ry; r.visto = true; }
  r.g.visible = !!m.j;
}
function animarRemotos(dt) {
  for (const r of remotos.values()) {
    const k = Math.min(1, dt * 12);
    r.x += (r.tx - r.x) * k; r.z += (r.tz - r.z) * k;
    let dr = r.tr - r.ry; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); r.ry += dr * k;
    r.g.position.set(r.x, 0, r.z); r.g.rotation.y = r.ry + Math.PI;
    r.caido = Math.max(0, Math.min(1, (r.caido || 0) + (r.vivo ? -dt * 4 : dt * 1.8)));
    r.cuerpo.rotation.x = -r.caido * r.caido * Math.PI / 2; r.cuerpo.position.y = r.caido * 0.13; r.et.visible = r.vivo;
    r.piso.scale.setScalar(1 + r.caido * 0.8);
    r.fase += dt * (r.mv > 4 ? 10.5 : r.mv > 0.3 ? 6.4 : 0);
    if (!r.g.visible) continue;
    posar(r);
    for (const m of r.per ? r.per.mats : []) alumbrar(m, r.x, 1.1, r.z);
    alumbrar(r.matArma, r.x, 1.2, r.z);
    if (r.vivo && r.mv > 0.5 && r.g.visible) {
      r.paso -= dt; if (r.paso <= 0) { r.paso = r.mv > 4 ? 0.36 : 0.52; sonido3D('paso_' + Math.floor(Math.random() * 4), r.x, 0.1, r.z, 0.7, 2); }
    }
  }
}

// ---------------------------------------------------------------- monstruos
function crearCuerpo(tipo) {
  const g = new THREE.Group(); g.add(sombra(1.7));
  monstruosListos.then(() => { const m = crearMonstruoMalla(tipo); if (m) { g.add(m); g.userData.mat = m.material; } }, e => console.error('monstruo', e));
  return g;
}
const monstruosVis = new Map();     // lo que se ve (todos los jugadores)
function aplicarMonstruos(lista) {
  const vistos = new Set();
  for (const [id, tipo, x, z, ry, est] of lista) {
    vistos.add(id);
    let m = monstruosVis.get(id);
    if (!m) {
      const obj = crearCuerpo(tipo); obj.userData.idMonstruo = id; obj.position.set(x, 0, z); escena.add(obj);
      m = { id, tipo, obj, x, z, ry, tx: x, tz: z, tr: ry, est, paso: 0, muriendo: 0 };
      monstruosVis.set(id, m);
    }
    if (m.muriendo) continue;
    if (est === 1 && m.est !== 1) sonido3D(Math.random() < 0.5 ? 'rugido' : 'gemido', x, 1.8, z, 1.4, 6);
    m.tx = x; m.tz = z; m.tr = ry; m.est = est;
  }
  for (const [id, m] of monstruosVis) if (!vistos.has(id) && !m.muriendo) { escena.remove(m.obj); monstruosVis.delete(id); }
}
function monstruoMuere(id) {
  const m = monstruosVis.get(id); if (!m) return;
  m.muriendo = 0.001; sonido3D('grito', m.x, 1.6, m.z, 1.3, 6);
}
function animarMonstruos(dt) {
  for (const [id, m] of monstruosVis) {
    if (m.muriendo) {
      m.muriendo += dt; m.obj.rotation.x = -Math.min(1, m.muriendo * 1.5) * Math.PI / 2;
      if (m.muriendo > 4) { escena.remove(m.obj); monstruosVis.delete(id); }
      continue;
    }
    const k = Math.min(1, dt * 8), vx = m.tx - m.x, vz = m.tz - m.z;
    m.x += vx * k; m.z += vz * k;
    let dr = m.tr - m.ry; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); m.ry += dr * k;
    m.obj.position.set(m.x, 0, m.z); m.obj.rotation.y = m.ry;
    const t = performance.now() / 1000 + id;
    m.obj.rotation.z = Math.sin(t * (m.est === 1 ? 7 : 2)) * 0.03;
    const mat = m.obj.userData.mat, rap = Math.hypot(vx, vz) * 8;
    if (mat) {
      alumbrar(mat, m.x, 1.2, m.z);
      m.fase = (m.fase || 0) + dt * (m.est === 1 ? 9.5 : 4.2) * Math.min(1, rap);
      m.amp = (m.amp || 0) + (Math.min(1, rap) * (m.est === 1 ? 0.34 : 0.2) - (m.amp || 0)) * Math.min(1, dt * 5);
      const v = mat.userData.u.uMov.value; v.x = m.fase; v.y = Math.max(0.002, m.amp);
    }
    m.paso -= dt;
    if (m.paso <= 0 && Math.hypot(vx, vz) > 0.02) { m.paso = m.est === 1 ? 0.33 : 0.75; sonido3D('paso_monstruo_' + (Math.random() < 0.5 ? 0 : 1), m.x, 0.2, m.z, 1.2, 4); }
  }
}

// lógica de monstruos: solo la corre el anfitrión y la manda a los demás
const mons = new Map();
let sigMon = 1, tAparecer = 0, tEnvioM = 0;
function jugadoresVivos() {
  const l = [];
  if (enJuego && yo.vivo) l.push({ id: miId, x: yo.x, z: yo.z });
  for (const r of remotos.values()) if (r.visto && r.vivo && r.jugando) l.push({ id: r.id, x: r.tx, z: r.tz });
  return l;
}
function crearMonstruo(x, z) {
  const id = sigMon++ + miId * 100000;
  mons.set(id, { id, tipo: Math.random() < 0.75 ? Math.floor(Math.random() * 4) : 0, x, z, ry: 0, est: 0, tx: x, tz: z, t: 0, mem: 0, cd: 0, hp: 1 });
}
function heredarMonstruos() {
  mons.clear();
  for (const m of monstruosVis.values()) if (!m.muriendo)
    mons.set(m.id, { id: m.id, tipo: m.tipo, x: m.tx, z: m.tz, ry: m.tr, est: 0, tx: m.tx, tz: m.tz, t: 0, mem: 0, cd: 0, hp: 1 });
}
function oirRuido(x, z) {
  for (const m of mons.values()) if (Math.hypot(m.x - x, m.z - z) < 80 && m.est !== 1) { m.est = 2; m.tx = x; m.tz = z; m.t = 12; }
}
function herirMonstruo(id) {
  const m = mons.get(id); if (!m) return;
  if (--m.hp <= 0) { mons.delete(id); enviar({ t: 'mmuere', id }); monstruoMuere(id); }
}
function logicaMonstruos(dt) {
  if (!soyAnfitrion()) return;
  const js = jugadoresVivos();
  tAparecer -= dt;
  if (tAparecer <= 0) {
    tAparecer = 1.5;
    if (mons.size < MAX_MONSTRUOS && js.length) {
      const j = js[Math.floor(Math.random() * js.length)];
      for (let k = 0; k < 8; k++) {
        const a = Math.random() * 6.283, d = 32 + Math.random() * 24;
        const x = (Math.floor((j.x + Math.cos(a) * d) / CELDA) + 0.5) * CELDA, z = (Math.floor((j.z + Math.sin(a) * d) / CELDA) + 0.5) * CELDA;
        if (Math.hypot(x, z) < DIST_MONSTRUOS) continue;
        if (js.some(o => Math.hypot(o.x - x, o.z - z) < 28)) continue;
        crearMonstruo(x, z); break;
      }
    }
    for (const [id, m] of mons) if (js.every(o => Math.hypot(o.x - m.x, o.z - m.z) > 120)) mons.delete(id);
  }
  for (const m of mons.values()) {
    m.cd -= dt;
    let obj = null, dmin = 1e9;
    for (const j of js) {
      const d = Math.hypot(j.x - m.x, j.z - m.z);
      if (d < 32 && d < dmin && (d < 8 || visible(m.x, m.z, j.x, j.z))) { obj = j; dmin = d; }
    }
    if (obj) { m.est = 1; m.tx = obj.x; m.tz = obj.z; m.mem = 4; }
    else if (m.est === 1) { m.mem -= dt; if (m.mem <= 0) { m.est = 0; m.t = 0; } }
    else if (m.est === 2) { m.t -= dt; if (m.t <= 0 || Math.hypot(m.tx - m.x, m.tz - m.z) < 1) { m.est = 0; m.t = 0; } }
    if (m.est === 0) {
      m.t -= dt;
      if (m.t <= 0 || Math.hypot(m.tx - m.x, m.tz - m.z) < 0.8) {
        m.t = 5 + Math.random() * 5;
        m.tx = m.x + (Math.random() - 0.5) * 24; m.tz = m.z + (Math.random() - 0.5) * 24;
      }
    }
    const vel = m.est === 1 ? 4.4 : m.est === 2 ? 3.4 : 1.25;
    const dx = m.tx - m.x, dz = m.tz - m.z, d = Math.hypot(dx, dz);
    if (d > 0.3) {
      const ax = m.x, az = m.z;
      mover(m, dx / d * vel * dt, dz / d * vel * dt, 0.35);
      m.ry = Math.atan2(dx, dz);
      if (Math.hypot(m.x - ax, m.z - az) < vel * dt * 0.2 && m.est !== 1) m.t = 0;
      if (m.est !== 1 && m.est !== 2 && Math.hypot(m.x - ax, m.z - az) < vel * dt * 0.2) { m.tx = m.x + (Math.random() - 0.5) * 20; m.tz = m.z + (Math.random() - 0.5) * 20; }
    }
    if (obj && dmin < 1.15 && m.cd <= 0) { m.cd = 3; enviar({ t: 'muerte', a: obj.id }); }
  }
  tEnvioM -= dt;
  if (tEnvioM <= 0) {
    tEnvioM = 0.1;
    const l = [...mons.values()].map(m => [m.id, m.tipo, +m.x.toFixed(2), +m.z.toFixed(2), +m.ry.toFixed(2), m.est]);
    enviar({ t: 'm', l }); aplicarMonstruos(l);
  }
}
if (P.has('mon')) setInterval(() => {      // prueba: un monstruo delante
  if (soyAnfitrion() && enJuego && mons.size === 0) crearMonstruo(yo.x - Math.sin(yo.ry) * 6, yo.z - Math.cos(yo.ry) * 6);
}, 500);

// ---------------------------------------------------------------- red
document.addEventListener('visibilitychange', () => enviar({ t: 'oculto', v: document.hidden }));
let ws = null, miId = 0, anfitrionId = 0, miNombre = '', miColor = '#fff';
const soyAnfitrion = () => miId !== 0 && miId === anfitrionId;
function enviar(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }
function conectar() {
  $('estado').textContent = 'Conectando...';
  ws = new WebSocket(`ws://${location.host}/ws`);
  ws.onopen = () => enviar({ t: 'unir', nombre: miNombre });
  ws.onmessage = e => recibir(JSON.parse(e.data));
  ws.onclose = () => {
    enJuego = false; soltarRaton();
    $('menu').classList.remove('oculto'); $('hud').classList.add('oculto');
    $('estado').textContent = 'Se perdió la conexión con el servidor. Recarga la página.'; $('jugar').classList.add('oculto');
  };
}
function recibir(m) {
  switch (m.t) {
    case 'hola':
      miId = m.id; anfitrionId = m.anfitrion; semilla = m.semilla; miColor = m.color; limpiarMundo();
      for (const o of m.otros) agregarRemoto(o);
      empezar(); break;
    case 'entra': agregarRemoto(m); aviso(`${m.nombre} entró a los Backrooms`); break;
    case 'sale': { quitarRemoto(m.id); const era = anfitrionId; anfitrionId = m.anfitrion; if (soyAnfitrion() && era !== miId) heredarMonstruos(); break; }
    case 'anfitrion': { const era = soyAnfitrion(); anfitrionId = m.id; if (soyAnfitrion() && !era) heredarMonstruos(); else if (!soyAnfitrion()) mons.clear(); actualizarLista(); break; }
    case 'p': actualizarRemoto(m); break;
    case 'm': if (!soyAnfitrion()) aplicarMonstruos(m.l); break;
    case 'mmuere': monstruoMuere(m.id); break;
    case 'tiro': if (soyAnfitrion()) herirMonstruo(m.id); break;
    case 'ruido': if (soyAnfitrion()) oirRuido(m.x, m.z); break;
    case 'disparo': sonido3D('disparo', m.x, m.y, m.z, 1, 10); break;
    case 'muerte': morir(); break;
    case 'murio': { const r = remotos.get(m.de); if (r) { aviso(`${r.nombre} fue atrapado`); sonido3D('grito', r.tx, 1.6, r.tz, 1.2, 8); } break; }
    case 'escapo': { const r = remotos.get(m.de); if (r) aviso(`${r.nombre} escapó de los Backrooms`); break; }
  }
}

// ---------------------------------------------------------------- interfaz
function aviso(txt) {
  const d = document.createElement('div'); d.textContent = txt; $('avisos').appendChild(d);
  setTimeout(() => d.remove(), 7000);
}
function actualizarHUD() { $('balas').textContent = '▮'.repeat(yo.balas) + '▯'.repeat(5 - yo.balas) + '  ' + yo.balas; }
function actualizarLista() {
  const l = $('lista'); l.textContent = '';
  const fila = (txt, c) => { const d = document.createElement('div'); d.style.color = c; d.textContent = '● ' + txt; l.appendChild(d); };
  fila(miNombre + (soyAnfitrion() ? ' (anfitrión)' : ''), miColor);
  for (const r of remotos.values()) fila(r.nombre, r.color);
}
$('nombre').value = P.get('nombre') || localStorage.getItem('nombreBackrooms') || '';
addEventListener('pointerdown', () => cargarAudio(), { once: true });
$('jugar').onclick = () => {
  cargarAudio();
  if (!ws) {
    miNombre = ($('nombre').value.trim() || 'Explorador').slice(0, 16);
    localStorage.setItem('nombreBackrooms', miNombre);
    conectar();
  } else { $('menu').classList.add('oculto'); capturarRaton(); }
};
function reaparecer() {
  yo.x = (miId % 3 - 1) * 1.2; yo.z = 0; yo.ry = 0; yo.rx = 0; yo.vivo = true; yo.balas = 5; yo.energia = 1;
  actualizarHUD();
}
function empezar() {
  reaparecer();
  if (P.has('x')) { yo.x = +P.get('x'); yo.z = +P.get('z'); yo.ry = +(P.get('yaw') || 0); }
  if (P.has('salida')) { let mejor = 1e9; for (let a = -8; a <= 8; a++) for (let b = -8; b <= 8; b++) if (esSalida(a, b)) { const x = (a * N + SX + 0.5) * CELDA, z = (b * N + SZ + 0.5) * CELDA, d = Math.hypot(x, z); if (d < mejor) { mejor = d; yo.x = x + 0.6; yo.z = z + 3.2; yo.ry = 0.15; } } }
  if (P.has('oscuro')) { for (let r = 2; r < 12; r++) { let ok = false; for (let a = -r; a <= r && !ok; a++) if (luzTrozo(a, r) < 0.1) { yo.x = (a + 0.5) * TAM + 1.5; yo.z = (r + 0.5) * TAM + 1.5; ok = true; } if (ok) break; } }
  enJuego = true; $('estado').textContent = '';
  $('menu').classList.add('oculto'); $('hud').classList.remove('oculto'); $('nombre').classList.add('oculto');
  actualizarLista();
  aviso(remotos.size ? `Hay ${remotos.size} jugador(es) más aquí` : 'Estás solo... por ahora');
  if (!AUTO) capturarRaton(); else $('tactil').classList.toggle('oculto', !TACTIL);
}
function morir() {
  if (!yo.vivo || !enJuego) return;
  yo.vivo = false; sonido('jumpscare', 1.3);
  enviar({ t: 'murio' });
  setTimeout(() => { $('muerte').classList.remove('oculto'); soltarRaton(); }, 1100);
}
$('reaparecer').onclick = () => { $('muerte').classList.add('oculto'); reaparecer(); capturarRaton(); };
function escapar() {
  if (!yo.vivo) return;
  yo.vivo = false; enviar({ t: 'escapo' }); sonido('estatica', 1);
  $('escape').classList.remove('oculto'); soltarRaton();
}
$('volver').onclick = () => { $('escape').classList.add('oculto'); reaparecer(); capturarRaton(); };

// ---------------------------------------------------------------- bucle
const reloj = new THREE.Clock();
let tEnvio = 0, caida = 0;
function cuadro() {
  requestAnimationFrame(cuadro);
  const dt = Math.max(0.001, Math.min(0.05, reloj.getDelta()));
  if (enJuego) {
    if (yo.vivo) {
      let f = 0, s = 0;
      if (teclas.has('KeyW') || teclas.has('ArrowUp')) f++;
      if (teclas.has('KeyS') || teclas.has('ArrowDown')) f--;
      if (teclas.has('KeyD') || teclas.has('ArrowRight')) s++;
      if (teclas.has('KeyA') || teclas.has('ArrowLeft')) s--;
      f += palanca.f; s += palanca.s;
      const corre = (teclas.has('ShiftLeft') || palanca.corre) && yo.energia > 0.05 && f > 0;
      yo.energia = Math.max(0, Math.min(1, yo.energia + (corre ? -0.16 : 0.1) * dt));
      const len = Math.max(1, Math.hypot(f, s)), vel = corre ? 5.4 : 3.0;
      const sn = Math.sin(yo.ry), cs = Math.cos(yo.ry);
      const dx = (-sn * f + cs * s) / len * vel * dt, dz = (-cs * f - sn * s) / len * vel * dt;
      const ax = yo.x, az = yo.z;
      if (f || s) mover(yo, dx, dz, RADIO_J);
      yo.mv = Math.hypot(yo.x - ax, yo.z - az) / dt;
      if (yo.mv > 0.5) {
        yo.bob += dt * (corre ? 13 : 9);
        yo.paso -= dt; if (yo.paso <= 0) { yo.paso = corre ? 0.34 : 0.52; sonido('paso_' + Math.floor(Math.random() * 4), 0.35); }
      }
      // las cintas
      for (const t of trozos.values()) if (t.salida && Math.abs(yo.x - t.salida.x) < 0.6 && yo.z - t.salida.z < 0.48 && yo.z - t.salida.z > -0.05) escapar();
      caida = 0;
    } else caida = Math.min(1, caida + dt * 1.5);
    camara.position.set(yo.x, OJOS - caida * 1.35 + Math.sin(yo.bob) * 0.035 * Math.min(1, yo.mv / 3), yo.z);
    camara.rotation.set(yo.rx + caida * 0.6, yo.ry, caida * 0.5, 'YXZ');
    actualizarTrozos(yo.x, yo.z);
    linterna.intensity = linternaOn ? 22 : 0;
    alumbrar(matArma, yo.x, 1.4, yo.z);
    retroceso = Math.max(0, retroceso - dt * 7);
    arma.position.set(armaX() + Math.sin(yo.bob) * 0.004, -0.15 + Math.sin(yo.bob * 2) * 0.005, -0.4 + retroceso * 0.05); arma.rotation.set(retroceso * 0.35, 0.03, 0);
    fogonazo.position.x = armaX();
    arma.visible = yo.vivo;
    tFlash -= dt; fogonazo.visible = tFlash > 0; luzDisparo.intensity = tFlash > 0 ? 25 : 0;
    $('energia').firstChild.style.width = (yo.energia * 100) + '%';
    if (zumbido) zumbido.setVolume(0.08 + 0.22 * luz(yo.x, yo.z));
    actualizarVideo(dt);
    tEnvio -= dt;
    if (tEnvio <= 0) { tEnvio = 1 / 15; enviar({ t: 'p', x: +yo.x.toFixed(2), z: +yo.z.toFixed(2), ry: +yo.ry.toFixed(3), mv: +yo.mv.toFixed(1), v: yo.vivo, j: enJuego && $('escape').classList.contains('oculto') }); }
    logicaMonstruos(dt);
    if (document.body.classList.contains('vhs')) {
      const d = new Date(); $('vhsHora').textContent = `${d.toLocaleTimeString('es', { hour12: false })}  ${d.toLocaleDateString('es')}`;
    }
  } else {
    camara.position.set(Math.sin(performance.now() / 9000) * 3, OJOS, 0); camara.rotation.set(0, performance.now() / 14000, 0);
    yo.x = camara.position.x; yo.z = camara.position.z; actualizarTrozos(yo.x, yo.z); arma.visible = false;
  }
  animarRemotos(dt); animarMonstruos(dt);
  const lz = Math.min(1, luz(camara.position.x, camara.position.z) + 0.02);
  escena.fog.color.copy(NIEBLA).multiplyScalar(lz); escena.background.copy(escena.fog.color);
  dibujar(document.body.classList.contains('vhs'), yo.vivo ? 0 : 1); adaptar();
}
semilla = 777;      // el fondo del menú; al entrar se usa la semilla del servidor
cuadro();
// al recibir la semilla del servidor el mapa cambia: se borra lo construido con la del menú
function limpiarMundo() {
  for (const [k, t] of [...trozos]) quitarTrozo(k, t);
  cacheDatos.clear(); memoPanel.clear(); memoCajas.clear();
}
window.__estado = () => ({ miId, anfitrionId, yo, calidad, info: renderer.info.render, remotos: remotos.size, monstruos: mons.size, vis: monstruosVis.size });
if (AUTO) { miNombre = P.get('nombre') || 'Prueba'; cargarAudio(); conectar(); }
if (AUTO) window.__prueba = { THREE, escena, camara, yo, teclas, palanca, trozos, remotos, mons, monstruosVis, crearMonstruoMalla, alumbrar, morir, disparar };
