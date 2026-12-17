// Gráficos: materiales con luz horneada, modelos realistas y posproceso HDR que se adapta al teléfono.
import * as THREE from 'three';
import { GLTFLoader } from './lib/loaders/GLTFLoader.js';
import { clone as clonarPiel } from './lib/utils/SkeletonUtils.js';

export const P = new URLSearchParams(location.search);
export const TACTIL = P.has('tactil') || matchMedia('(hover: none) and (pointer: coarse)').matches;
export const ALTO = 2.9;

export const renderer = new THREE.WebGLRenderer({ antialias: TACTIL, powerPreference: 'high-performance' });
// en el teléfono se dibuja directo a la pantalla (sin posproceso), con la misma curva de color metida en los materiales
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
  'vec3 CustomToneMapping( vec3 x ) { x *= 0.85; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }');
renderer.toneMapping = THREE.CustomToneMapping;
document.body.prepend(renderer.domElement);
export const escena = new THREE.Scene();
escena.background = new THREE.Color(0x0b0904);
escena.fog = new THREE.Fog(0x2a2410, TACTIL ? 6 : 9, TACTIL ? 32 : 47);
export const camara = new THREE.PerspectiveCamera(72, 1, 0.04, 90);
escena.add(camara);
// la luz de las lámparas viene horneada en los vértices; este ambiente solo la multiplica (PI = albedo puro)
export const ambiente = new THREE.AmbientLight(0xffffff, Math.PI);
escena.add(ambiente);

const tl = new THREE.TextureLoader();
export function tex(r, color) {
  const t = tl.load(r); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = TACTIL ? 4 : 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const normalGltf = t => { t.flipY = false; return t; };

// ---------------------------------------------------------------- materiales
// vColor (o uHorneado en los objetos que se mueven) es la luz que llega, no el color: multiplica solo lo indirecto,
// así la linterna y los disparos alumbran de verdad las zonas apagadas. El relieve y el brillo salen de la
// dirección de la lámpara más cercana (hay una por celda de 3 m).
export function horneable(mat, { relieve = 1.2, espec = 0.1, brillo = 24, movil = false } = {}) {
  const u = { uHorneado: { value: new THREE.Color(1, 1, 1) }, uMov: { value: new THREE.Vector4(0, 0, 1, 0) } };
  mat.userData.u = u;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPM;\nuniform vec4 uMov;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (uMov.y > 0.0) {                      // los monstruos caminan deformando la malla
          float h = clamp(position.y / uMov.z, 0.0, 1.0);
          float lado = clamp(position.x * 8.0, -1.0, 1.0);
          float pierna = 1.0 - smoothstep(0.0, 0.5, h);
          transformed.z += sin(uMov.x) * lado * pierna * uMov.y;
          transformed.y += max(0.0, cos(uMov.x) * lado) * pierna * uMov.y * 0.35;
          float brazo = smoothstep(0.35, 0.6, h) * smoothstep(0.12, 0.45, abs(position.x));
          transformed.z -= sin(uMov.x) * lado * brazo * uMov.y * 0.8;
          transformed.x += sin(uMov.x * 0.5 + h * 2.5) * h * h * 0.06;
        }`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 pm = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          pm = instanceMatrix * pm;
        #endif
        vPM = (modelMatrix * pm).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPM;\nuniform vec3 uHorneado;')
      .replace('#include <color_fragment>', '')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #ifdef USE_COLOR
          vec3 hn = vColor;
        #else
          vec3 hn = uHorneado;
        #endif
        vec3 oL = vPM - (floor(vPM / 3.0) * 3.0 + 1.5);
        vec3 Lw = vec3(-sin(oL.x * 2.0944), max(${ALTO.toFixed(1)} - (vPM.y - floor(vPM.y / 3.3) * 3.3), 0.35) * 1.1, -sin(oL.z * 2.0944));
        vec3 Lv = normalize((viewMatrix * vec4(Lw, 0.0)).xyz);
        vec3 Hv = normalize(Lv + normalize(vViewPosition));
        ${movil
    ? 'float rel = 0.22 + 1.25 * pow(dot(normal, Lv) * 0.5 + 0.5, 1.6);'
    : `float rel = clamp(1.0 + ${relieve.toFixed(2)} * (dot(normal, Lv) - dot(nonPerturbedNormal, Lv)), 0.25, 2.0);`}
        reflectedLight.indirectDiffuse *= hn * rel;
        reflectedLight.${TACTIL ? 'indirectDiffuse +' : 'indirectSpecular '}= hn * pow(max(dot(normal, Hv), 0.0), ${brillo.toFixed(1)}) * ${espec.toFixed(3)} * vec3(1.0, 0.96, 0.86);`);
  };
  mat.customProgramCacheKey = () => [relieve, espec, brillo, movil].join();
  return mat;
}
export const std = (o, h) => {
  if (!TACTIL) return horneable(new THREE.MeshStandardMaterial(o), h);
  const { roughness, metalness, ...r } = o; return horneable(new THREE.MeshLambertMaterial(r), h);      // mucho más barato por pixel
};

function texturaPanel() {            // difusor prismático con marco de aluminio
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 256, 30, 128, 256, 300);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#d8d2c0'); g.fillStyle = gr; g.fillRect(0, 0, 256, 512);
  g.fillStyle = 'rgba(120,110,85,.16)';
  for (let x = 0; x < 256; x += 8) g.fillRect(x, 0, 1.5, 512);
  for (let y = 0; y < 512; y += 8) g.fillRect(0, y, 256, 1.5);
  g.strokeStyle = '#4b483f'; g.lineWidth = 14; g.strokeRect(5, 5, 246, 502);
  g.strokeStyle = '#8d897c'; g.lineWidth = 4; g.strokeRect(3, 3, 250, 506);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const tPanel = texturaPanel();
export const MAT = {
  muro: std({ color: new THREE.Color(1.0, 0.86, 0.8), map: tex('tex/muro_color.jpg', 1), normalMap: tex('tex/muro_normal.jpg'), vertexColors: true, roughness: 0.8 }, { relieve: 1.5, espec: 0.1, brillo: 18 }),
  alfombra: std({ map: tex('tex/alfombra_color.jpg', 1), normalMap: tex('tex/alfombra_normal.jpg'), normalScale: new THREE.Vector2(1.4, 1.4), vertexColors: true, roughness: 1 }, { relieve: 1.5, espec: 0.015, brillo: 8 }),
  techo: std({ map: tex('tex/techo_color.jpg', 1), normalMap: tex('tex/techo_normal.jpg'), normalScale: new THREE.Vector2(0.5, 0.5), vertexColors: true, roughness: 0.95 }, { relieve: 0.8, espec: 0 }),
  zocalo: std({ color: 0xb3a988, vertexColors: true, roughness: 0.5 }, { relieve: 0, espec: 0.14, brillo: 40 }),
  panelOn: new THREE.MeshBasicMaterial({ map: tPanel, color: new THREE.Color(4.2, 4.0, 3.5), fog: false }),
  panelOff: std({ map: tPanel, color: 0x8a877c, vertexColors: true, roughness: 0.5 }, { relieve: 0, espec: 0.05 }),
  hormigon: std({ color: 0x8d877a, vertexColors: true, roughness: 1 }, { relieve: 0, espec: 0 }),
  vacio: new THREE.MeshBasicMaterial({ color: 0x000000 }),
  cinta: std({ map: tex('tex/cinta_color.png', 1), normalMap: null, color: 0x6fa0ff, roughness: 0.45, emissive: 0x0a2a80, emissiveIntensity: 0.35, vertexColors: true }, { relieve: 0, espec: 0.12, brillo: 30 }),
};
// sombra de contacto bajo personas y monstruos
const tSombra = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.85)'); r.addColorStop(0.5, 'rgba(0,0,0,.4)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();
export function sombra(tam) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(tam, tam), new THREE.MeshBasicMaterial({ map: tSombra, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.012; m.raycast = () => { }; return m;
}

// ---------------------------------------------------------------- modelos
const gl = new GLTFLoader();
const cargar = n => gl.loadAsync(`glb/${n}.glb`), L = TACTIL ? '_l' : '';      // _l: versión liviana
const primeraMalla = g => { let m = null; g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if (o.isMesh && !m) m = o; }); return m.geometry.applyMatrix4(m.matrixWorld); };

export const MUEBLES = ['metal_office_desk', 'SchoolChair_01', 'drawer_cabinet', 'Shelf_01', 'Sofa_01', 'ArmChair_01'];
export const muebles = [];
export const mueblesListos = Promise.all(MUEBLES.map(async (n, k) => {
  const geo = primeraMalla(await cargar(n + L));
  muebles[k] = { geo, mat: std({ map: normalGltf(tex(`tex/${n}_color.jpg`, 1)), normalMap: normalGltf(tex(`tex/${n}_normal.jpg`)), roughness: 0.7 }, { movil: true, espec: 0.12, brillo: 28 }) };
}));

export const pistolaLista = cargar('pistola' + L).then(g => {
  const geo = primeraMalla(g); geo.rotateY(Math.PI / 2);      // el cañón queda hacia -z
  const mat = std({ map: normalGltf(tex('tex/pistola_color.jpg', 1)), normalMap: normalGltf(tex('tex/pistola_normal.jpg')), color: 0x6a6a70, roughness: 0.4, metalness: 0.15 }, { movil: true, espec: 0.5, brillo: 45 });
  return { geo, mat };
});

// cosas para recoger: agua de almendras y caja de balas
function rotulo(w, h, pinta) { const c = document.createElement('canvas'); c.width = w; c.height = h; pinta(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const perfil = [[0, 0], [0.036, 0], [0.04, 0.006], [0.04, 0.15], [0.034, 0.175], [0.017, 0.2], [0.015, 0.225]].map(p => new THREE.Vector2(...p));
const gBotella = new THREE.LatheGeometry(perfil, 24), gTapa = new THREE.CylinderGeometry(0.018, 0.018, 0.022, 20).translate(0, 0.232, 0), gEtiq = new THREE.CylinderGeometry(0.0408, 0.0408, 0.085, 28, 1, true).translate(0, 0.085, 0);
const gCaja = new THREE.BoxGeometry(0.15, 0.075, 0.1).translate(0, 0.0375, 0);
let tEtiq, tCaja;
export function crearCosa(tipo) {
  const o = new THREE.Group(), mats = [], m = (p, e) => { const x = std(p, { movil: true, ...e }); mats.push(x); return x; };
  if (tipo === 0) {
    tEtiq ??= rotulo(512, 160, (c, w, h) => { c.fillStyle = '#efe3c2'; c.fillRect(0, 0, w, h); c.fillStyle = '#7b4a22'; c.fillRect(0, 0, w, 14); c.fillRect(0, h - 14, w, 14); c.font = 'bold 40px Georgia'; c.textAlign = 'center'; for (const x of [w / 4, w * 3 / 4]) { c.fillText('AGUA DE', x, 68); c.fillText('ALMENDRAS', x, 116); } });
    o.add(new THREE.Mesh(gBotella, m({ color: 0xd9cfae, roughness: 0.15 }, { espec: 0.9, brillo: 70 })), new THREE.Mesh(gTapa, m({ color: 0xeeeeee, roughness: 0.5 }, { espec: 0.2 })), new THREE.Mesh(gEtiq, m({ map: tEtiq, roughness: 0.7 }, { espec: 0.06 })));
  } else {
    tCaja ??= rotulo(256, 170, (c, w, h) => { c.fillStyle = '#5a2018'; c.fillRect(0, 0, w, h); c.fillStyle = '#d8b45a'; c.fillRect(0, 22, w, 8); c.fillRect(0, h - 30, w, 8); c.font = 'bold 58px Arial'; c.textAlign = 'center'; c.fillText('9 mm', w / 2, 92); c.font = '20px Arial'; c.fillText('2 CARTUCHOS', w / 2, 124); });
    o.add(new THREE.Mesh(gCaja, m({ map: tCaja, roughness: 0.75 }, { espec: 0.08 })));
  }
  o.add(sombra(tipo ? 0.3 : 0.18));
  return { o, mats };
}

// persona MakeHuman con huesos
let hombre = null;
export const hombreListo = cargar('hombre' + L).then(g => { hombre = g.scene; });
const texH = {};
const th = (n, c) => texH[n] ??= normalGltf(tex(`tex/${n}`, c));
export function crearPersona(color) {
  const raiz = clonarPiel(hombre), mats = [];
  const tinte = new THREE.Color(color).lerp(new THREE.Color(1, 1, 1), 0.3);
  const nuevo = (o, h) => { const m = std(o, { movil: true, espec: 0.08, brillo: 20, ...h }); mats.push(m); return m; };
  const M = {
    Cuerpo: () => nuevo({ map: th('H_Cuerpo.jpg', 1), roughness: 0.55 }, { espec: 0.16, brillo: 16 }),
    Ropa: () => nuevo({ map: th('H_Ropa.jpg', 1), normalMap: th('H_Ropa_normal.jpg'), color: tinte, roughness: 0.9 }, { espec: 0.03 }),
    Zapatos: () => nuevo({ map: th('H_Zapatos.jpg', 1), roughness: 0.5 }, { espec: 0.25 }),
    Ojos: () => nuevo({ map: th('H_Ojos.jpg', 1), color: 0x8a8580, roughness: 0.2 }, { espec: 0.5, brillo: 90 }),
    Pelo: () => nuevo({ color: 0x17120f, roughness: 0.75 }, { espec: 0.1, brillo: 12 }),
    Cejas: () => nuevo({ map: th('H_Cejas.png', 1), alphaTest: 0.35, side: THREE.DoubleSide }),
    Pestanas: () => nuevo({ map: th('H_Pestanas.png', 1), alphaTest: 0.35, side: THREE.DoubleSide }),
  };
  raiz.traverse(o => {
    if (!o.isMesh) return;
    const n = (o.material.name || o.name).replace('MH_', '');
    o.material = (M[n] || M.Cuerpo)(); o.frustumCulled = false;
  });
  const H = {}; raiz.traverse(o => { if (o.isBone) H[o.name] = o; });
  const r0 = new Map(Object.values(H).map(b => [b, b.quaternion.clone()]));
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qR = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
  // gira un hueso alrededor de los ejes del cuerpo: adelante > 0 lleva la punta hacia el frente; afuera > 0 la separa hacia +x
  const Y = new THREE.Vector3(0, 1, 0), q3 = new THREE.Quaternion();
  const girar = (n, adelante, afuera = 0, giro = 0) => {
    const b = H[n]; if (!b) return;
    b.parent.getWorldQuaternion(q1); raiz.getWorldQuaternion(q2); q1.premultiply(q2.invert());    // padre en el espacio del cuerpo
    qR.setFromAxisAngle(X, -adelante).multiply(q2.setFromAxisAngle(Z, afuera)).multiply(q3.setFromAxisAngle(Y, giro));
    b.quaternion.copy(q1).invert().multiply(qR).multiply(q1).multiply(r0.get(b));
  };
  return { raiz, mats, girar, H };
}

export const MONSTRUOS = [['flaco_1', 2.6], ['flaco_3', 2.45], ['deforme_1', 2.25], ['sabueso_3', 1.45]];
const geoMon = [];
export const monstruosListos = Promise.all(MONSTRUOS.map(async ([n], k) => { geoMon[k] = primeraMalla(await cargar(n)).rotateY(Math.PI); /* la IA los generó mirando hacia atrás */ }));
const texMon = [];
export function crearMonstruoMalla(tipo) {
  if (!geoMon[tipo]) return null;
  texMon[tipo] ??= normalGltf(tex(`tex/${MONSTRUOS[tipo][0]}.jpg`, 1));
  const mat = std({ map: texMon[tipo], color: new THREE.Color(1.9, 1.75, 1.6), roughness: 0.6 }, { movil: true, espec: 0.07, brillo: 12 });
  mat.userData.u.uMov.value.z = MONSTRUOS[tipo][1];
  const m = new THREE.Mesh(geoMon[tipo], mat); geoMon[tipo].computeBoundingSphere(); return m;
}

// ---------------------------------------------------------------- posproceso: HDR + resplandor + película
export const media = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
const op = { type: media ? THREE.HalfFloatType : THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
const rtE = new THREE.WebGLRenderTarget(4, 4, { ...op, depthBuffer: true, samples: TACTIL ? 0 : 4 });
const rt4a = new THREE.WebGLRenderTarget(4, 4, op), rt4b = rt4a.clone(), rt16a = rt4a.clone(), rt16b = rt4a.clone();
const camP = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), escP = new THREE.Scene();
const pant = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); pant.frustumCulled = false; escP.add(pant);
const sh = (uniforms, frag) => new THREE.ShaderMaterial({
  uniforms, depthTest: false, depthWrite: false,
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: 'varying vec2 vUv;\n' + frag,
});
const mBrillo = sh({ t: { value: null }, px: { value: new THREE.Vector2() } }, `uniform sampler2D t; uniform vec2 px;
  void main(){ vec3 c = vec3(0.0);
    for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1.0 : 1.0, (i == 0 || i == 2) ? -1.0 : 1.0); c += min(texture2D(t, vUv + o * px).rgb, vec3(6.0)); }
    c *= 0.25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(0.75, 1.6, l), 1.0); }`);
const mBorroso = sh({ t: { value: null }, d: { value: new THREE.Vector2() } }, `uniform sampler2D t; uniform vec2 d;
  void main(){ vec3 c = texture2D(t, vUv).rgb * 0.227;
    c += (texture2D(t, vUv + d * 1.385).rgb + texture2D(t, vUv - d * 1.385).rgb) * 0.316;
    c += (texture2D(t, vUv + d * 3.231).rgb + texture2D(t, vUv - d * 3.231).rgb) * 0.0703; gl_FragColor = vec4(c, 1.0); }`);
const mFinal = sh({ t: { value: null }, b1: { value: null }, b2: { value: null }, tiempo: { value: 0 }, vhs: { value: 0 }, asp: { value: 1 }, susto: { value: 0 } }, `
  uniform sampler2D t, b1, b2; uniform float tiempo, vhs, asp, susto;
  float azar(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
  void main(){
    vec2 uv = vUv, c = uv - 0.5;
    if (vhs > 0.5) {
      float l = floor(uv.y * 240.0);
      uv.x += (azar(vec2(l, floor(tiempo * 24.0))) - 0.5) * 0.0025 + sin(uv.y * 5.0 + tiempo * 2.0) * 0.0008;
      uv.x += smoothstep(0.035, 0.0, uv.y) * (azar(vec2(l, tiempo)) - 0.5) * 0.08;
    }
    float ca = (vhs > 0.5 ? 0.0032 : 0.0012 * dot(c, c) * 4.0) + susto * 0.01;
    vec3 col = texture2D(t, uv).rgb;
    col.r = texture2D(t, uv + vec2(ca, 0.0)).r; col.b = texture2D(t, uv - vec2(ca, 0.0)).b;
    col += texture2D(b1, uv).rgb * 0.22 + texture2D(b2, uv).rgb * 0.3;
    col = aces(col * 0.8);
    col = pow(col, vec3(1.0 / 2.2));
    float r = length(c * vec2(mix(1.0, asp, 0.4), 1.0));
    col *= 1.0 - smoothstep(0.35, 1.0, r) * 0.6;
    float lum = dot(col, vec3(0.3, 0.59, 0.11));
    if (vhs > 0.5) {
      col = mix(vec3(lum), col, 0.6) * vec3(1.04, 1.0, 0.94);
      col = (col - 0.5) * 1.12 + 0.54; col *= 0.93 + 0.07 * sin(vUv.y * 1500.0);
    }
    float g = azar(gl_FragCoord.xy * 0.0137 + fract(tiempo * 7.13)) - 0.5;
    col += g * mix(0.05, 0.022, lum) * (vhs > 0.5 ? 2.4 : 1.0);
    gl_FragColor = vec4(col, 1.0);
  }`);

const DPR = Math.min(devicePixelRatio || 1, TACTIL ? 2 : 1.75);
// nivel 0: directo a la pantalla · 1: con posproceso. El teléfono parte en 0 y solo sube si le sobra
export const calidad = { nivel: TACTIL ? 0 : 1, escala: TACTIL ? Math.min(DPR, 1.3) : DPR, tope: TACTIL ? Math.min(DPR, 1.6) : DPR, fps: 60 };
export function tamano() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(calidad.escala); renderer.setSize(w, h);
  const W = Math.max(4, Math.floor(w * calidad.escala)), H = Math.max(4, Math.floor(h * calidad.escala)), f = (n, k) => Math.max(2, Math.floor(n / k));
  if (calidad.nivel) rtE.setSize(W, H); rt4a.setSize(f(W, 4), f(H, 4)); rt4b.setSize(f(W, 4), f(H, 4)); rt16a.setSize(f(W, 14), f(H, 14)); rt16b.setSize(f(W, 14), f(H, 14));
  camara.aspect = w / h; camara.fov = w < h ? 86 : 72; camara.updateProjectionMatrix();
}
addEventListener('resize', tamano);
tamano();

const pasar = (mat, destino) => { pant.material = mat; renderer.setRenderTarget(destino); renderer.render(escP, camP); };
export function dibujar(vhs, susto = 0) {
  if (!calidad.nivel) { renderer.setRenderTarget(null); renderer.render(escena, camara); calidad.tris = renderer.info.render.triangles; calidad.dibujos = renderer.info.render.calls; return; }
  renderer.setRenderTarget(rtE); renderer.render(escena, camara); calidad.tris = renderer.info.render.triangles; calidad.dibujos = renderer.info.render.calls;
  mBrillo.uniforms.t.value = rtE.texture; mBrillo.uniforms.px.value.set(1 / rtE.width, 1 / rtE.height); pasar(mBrillo, rt4a);
  const bor = (de, a, x, y) => { mBorroso.uniforms.t.value = de.texture; mBorroso.uniforms.d.value.set(x / a.width, y / a.height); pasar(mBorroso, a); };
  bor(rt4a, rt4b, 1, 0); bor(rt4b, rt4a, 0, 1);
  bor(rt4a, rt16b, 1, 0); bor(rt16b, rt16a, 0, 1); bor(rt16a, rt16b, 2, 0); bor(rt16b, rt16a, 0, 2);
  const u = mFinal.uniforms; u.t.value = rtE.texture; u.b1.value = rt4a.texture; u.b2.value = rt16a.texture;
  u.tiempo.value = performance.now() / 1000 % 100; u.vhs.value = vhs ? 1 : 0; u.asp.value = camara.aspect; u.susto.value = susto;
  pasar(mFinal, null);
}
// sube o baja la calidad según lo que aguante el aparato
let cuadros = 0, t0 = performance.now(), buenos = 0, espera = 3, techoN = 1;
function nivel(n) { calidad.nivel = n; document.body.classList.toggle('directo', !n); buenos = 0; espera = 2; tamano(); }
export function adaptar() {
  cuadros++; const t = performance.now(); if (t - t0 < 900) return;
  const real = cuadros * 1000 / (t - t0); cuadros = 0; t0 = t;
  if (document.hidden || real < 1) return;
  calidad.fps = Math.round(real); if (espera > 0) { espera--; return; }
  const min = calidad.nivel ? 0.8 : 0.6;
  if (real < 42) {
    buenos = 0;
    if (TACTIL && calidad.nivel) { techoN = 0; nivel(0); return; }
    if (calidad.escala > min) { calidad.escala = Math.max(min, calidad.escala * (real < 25 ? 0.7 : 0.85)); calidad.tope = Math.max(min, calidad.escala * 1.05); espera = 1; tamano(); } else if (calidad.nivel) nivel(0);
  } else if (real > 56) {
    if (++buenos < (calidad.escala < calidad.tope - 0.01 ? 4 : 10)) return; buenos = 0;
    if (calidad.escala < calidad.tope - 0.01) { calidad.escala = Math.min(calidad.tope, calidad.escala * 1.12); tamano(); } else if (!calidad.nivel && techoN) nivel(1);
  } else buenos = 0;
}
document.body.classList.toggle('directo', !calidad.nivel);
