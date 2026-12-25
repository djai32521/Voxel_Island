/* scene.js — Three.js 장면: 블록 메시(청크), 하늘, 바다, 등장인물, 입자 */
import * as THREE from "three";
import { W, D, H, SEA, AIR, TURF, SOIL, SAND, STONE, WOOD, LEAF, GLASS, GLOW, MARK, CORE, HIDE, cellNoise, ISLET, HOUSES } from "./world.js";

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const canvas = document.getElementById("cv");
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(58, 1, 0.08, 400);
scene.fog = new THREE.Fog("#bfe9e2", 45, 130);
const hemi = new THREE.HemisphereLight("#ffffff", "#c8a8d8", 1.9), sun = new THREE.DirectionalLight("#fff0d0", 2.1);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 110 });
export const lamp = new THREE.PointLight("#ffd58a", 4, 11, 1.6);
scene.add(hemi, sun, sun.target, lamp);

/* ---------- 하늘 ---------- */
const SKY = {
  morning: { top: "#5fb9d6", bot: "#ffe9cf", fog: "#d9ece0", sun: "#fff0d0", si: 2.1, hi: 1.9, dir: [0.7, 0.75, 0.35], lamp: 1, sea: "#4fd3da" },
  gold: { top: "#7a78c9", bot: "#ffc48f", fog: "#f3c6a8", sun: "#ffc27a", si: 2.3, hi: 1.55, dir: [-0.75, 0.5, 0.3], lamp: 4, sea: "#86b4e6" },
  noon: { top: "#3aa5d8", bot: "#d9f5ee", fog: "#c5ebea", sun: "#ffffff", si: 2.3, hi: 2.0, dir: [0.3, 0.95, -0.25], lamp: 1, sea: "#45d6e4" },
  dusk: { top: "#3d3a78", bot: "#f08f8a", fog: "#a87fa3", sun: "#ff9f80", si: 1.5, hi: 1.35, dir: [-0.8, 0.4, -0.25], lamp: 7, sea: "#6f86cf" },
  storm: { top: "#2c3150", bot: "#6f7f95", fog: "#5a6880", sun: "#c4d2ee", si: 1.1, hi: 1.45, dir: [0.4, 0.8, 0.4], lamp: 6, sea: "#56809e" },
  night: { top: "#14163a", bot: "#4a4a86", fog: "#33366a", sun: "#a9b8ff", si: 0.9, hi: 1.15, dir: [0.5, 0.8, 0.3], lamp: 9, sea: "#3f62b0" },
};
export const SKIES = Object.keys(SKY);
const skyU = { fogc: { value: new THREE.Color() }, top: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, sunDir: { value: V(0, 1, 0) }, sunCol: { value: new THREE.Color() }, stars: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: "varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
  fragmentShader: `varying vec3 d; uniform vec3 fogc,top,bot,sunDir,sunCol; uniform float stars;
  float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
  void main(){ vec3 n=normalize(d); float t=smoothstep(.05,.65,n.y); vec3 c=mix(mix(fogc,bot,smoothstep(.0,.13,n.y)),top,t);
    float s=dot(n,normalize(sunDir)); c=mix(c,sunCol,smoothstep(.9965,.9975,s)*.9); c+=sunCol*pow(max(s,0.),24.)*.12;
    vec3 g=floor(n*90.); float r=h(g); vec3 f=fract(n*90.)-.5; c+=stars*step(.988,r)*smoothstep(.35,.0,length(f))*step(.05,n.y);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }`,
}));
sky.renderOrder = -1; scene.add(sky);
const puffs = new THREE.Group(); scene.add(puffs);
{ // 납작한 알약 모양 구름
  const m = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.8, fog: false });
  for (let i = 0; i < 16; i++) { const c = new THREE.Mesh(new THREE.CapsuleGeometry(2.2 + (i % 3), 9 + (i % 4) * 4, 4, 10), m); c.rotation.z = Math.PI / 2; c.scale.set(0.35, 1, 1); const a = i * 2.4, r = 70 + (i % 5) * 18; c.position.set(32 + Math.cos(a) * r, 34 + (i % 4) * 7, 32 + Math.sin(a) * r); puffs.add(c); }
}
let cur = null, want = null;
export function setSky(name, now) { want = SKY[name] || SKY.morning; setSky.name_ = name; if (now || !cur) { cur = null; stepSky(1); } }
function stepSky(k) {
  if (!cur) { cur = {}; for (const c of ["top", "bot", "fog", "sun", "sea"]) cur[c] = new THREE.Color(want[c]); cur.si = want.si; cur.hi = want.hi; cur.lamp = want.lamp; cur.dir = V(...want.dir).normalize(); cur.st = 0; }
  const tmp = new THREE.Color();
  for (const c of ["top", "bot", "fog", "sun", "sea"]) cur[c].lerp(tmp.set(want[c]), k);
  for (const c of ["si", "hi", "lamp"]) cur[c] += (want[c] - cur[c]) * k;
  cur.dir.lerp(V(...want.dir).normalize(), k).normalize(); cur.st += ((want === SKY.night ? 1 : want === SKY.dusk ? 0.35 : 0) - cur.st) * k;
  skyU.top.value.copy(cur.top); skyU.fogc.value.copy(cur.fog); skyU.bot.value.copy(cur.bot); skyU.sunDir.value.copy(cur.dir); skyU.sunCol.value.copy(cur.sun); skyU.stars.value = cur.st;
  scene.fog.color.copy(cur.fog); hemi.intensity = cur.hi; sun.intensity = cur.si; sun.color.copy(cur.sun); lamp.intensity = cur.lamp; seaMat.color.copy(cur.sea).lerp(tmp.set("#ffffff"), 0.12);
  puffs.children[0].material.color.copy(cur.bot).lerp(tmp.set("#ffffff"), 0.45);
}

/* ---------- 바다 ---------- */
const seaC = document.createElement("canvas"); seaC.width = seaC.height = W * 4;
const seaTex = new THREE.CanvasTexture(seaC); seaTex.colorSpace = THREE.SRGBColorSpace;
const seaMat = new THREE.MeshLambertMaterial({ color: "#2f9fb0", map: seaTex, transparent: true });
{
  const g = new THREE.PlaneGeometry(700, 700, 1, 1); g.rotateX(-Math.PI / 2); g.translate(32, 0, 32);
  const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W, 1 - p.getZ(i) / D);
  const m = new THREE.Mesh(g, seaMat); m.position.y = SEA + 0.82; m.receiveShadow = true; scene.add(m);
}
export function paintSea(world) { // 얕은 곳은 밝게, 물가에는 흰 거품 띠
  const g = seaC.getContext("2d"), n = W * 4, im = g.createImageData(n, n);
  const deep = (x, z) => { x = Math.max(0, Math.min(W - 1, x)); z = Math.max(0, Math.min(D - 1, z)); return Math.max(0, SEA - world.hm[x + W * z]); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / 4 - 0.5, z = j / 4 - 0.5, a = Math.floor(x), b = Math.floor(z), u = x - a, v = z - b;
    const ed = Math.min(x, z, W - 1 - x, D - 1 - z), q = Math.max(0, 2.5 - ed) * 2 + (deep(a, b) * (1 - u) + deep(a + 1, b) * u) * (1 - v) + (deep(a, b + 1) * (1 - u) + deep(a + 1, b + 1) * u) * v;
    const s = Math.max(0, 1 - q / 3.6), foam = q > 0.02 && q < 0.75 ? 0.8 : q > 1.25 && q < 1.5 ? 0.3 : 0, k = (j * n + i) * 4;
    im.data[k] = 165 + s * 60 + foam * 60; im.data[k + 1] = 212 + s * 40 + foam * 30; im.data[k + 2] = 228 + s * 15 + foam * 30; im.data[k + 3] = 255 * Math.min(1, 0.7 + q * 0.075);
  }
  g.putImageData(im, 0, 0); seaTex.needsUpdate = true;
}

/* ---------- 블록 메시 ---------- */
export const COLORS = { [TURF]: "#54c9a4", [SOIL]: "#ef8f70", [SAND]: "#ffdfb8", [STONE]: "#9a90d6", [WOOD]: "#d1835a", [LEAF]: "#ff8088", [GLASS]: "#74e3dc", [GLOW]: "#fff0a0", [MARK]: "#f3b6ee", [CORE]: "#55508c" };
const C3 = Object.fromEntries(Object.entries(COLORS).map(([k, v]) => [k, new THREE.Color(v)]));
const LEAVES = ["#ff7f8b", "#ffab5e", "#ffd45f"].map((c) => new THREE.Color(c)), RING = new THREE.Color("#f6c08d");
const tile = (() => { // 유약 바른 타일 같은 둥근 모서리
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
  g.fillStyle = "#c9c0d2"; g.fillRect(0, 0, 128, 128);
  g.fillStyle = "#ffffff"; g.beginPath(); g.roundRect(4, 4, 120, 120, 22); g.fill();
  g.strokeStyle = "rgba(120,100,150,.16)"; g.lineWidth = 6; g.beginPath(); g.roundRect(11, 11, 106, 106, 17); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
})();
const M_OP = new THREE.MeshLambertMaterial({ map: tile, vertexColors: true }), M_GL = new THREE.MeshLambertMaterial({ map: tile, vertexColors: true, transparent: true, opacity: 0.72, emissive: "#1d6d70", emissiveIntensity: 0.35 }), M_LIT = new THREE.MeshBasicMaterial({ map: tile, vertexColors: true });
// 카메라와 등지기 사이를 가리는 잎은 촘촘한 구멍으로 비쳐 보이게 한다
export const leafCut = { value: 0 };
const M_LF = new THREE.MeshLambertMaterial({ map: tile, vertexColors: true });
M_LF.onBeforeCompile = (s) => { s.uniforms.uCut = leafCut; s.fragmentShader = "uniform float uCut;\n" + s.fragmentShader.replace("#include <map_fragment>", "if (length(vViewPosition) < uCut && (mod(gl_FragCoord.x, 4.) > 1.5 || mod(gl_FragCoord.y, 4.) > 1.5)) discard;\n#include <map_fragment>"); };
const FACES = [
  { n: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] }, { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0] }, { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] }, { n: [0, 0, -1], u: [0, 1, 0], v: [1, 0, 0] },
];
const CORN = [[0, 0], [1, 0], [1, 1], [0, 1]], AO = [0.56, 0.74, 0.88, 1];
const opaque = (t) => t !== AIR && t !== GLASS && t !== HIDE;
const leafHue = (w, x, z) => { let b = 0, bd = 1e9; w.trees.forEach(([a, c], i) => { const d = (a - x) ** 2 + (c - z) ** 2; if (d < bd) { bd = d; b = i; } }); return b % 3; };
const CS = 16, chunks = new Map(), dirty = new Set();
function build(world, cx, cz) {
  const buf = [M_OP, M_GL, M_LIT, M_LF].map(() => ({ p: [], n: [], c: [], uv: [], i: [] })), { get } = world, col = new THREE.Color();
  const roof = (x, z) => { let y = H - 1; while (y > 0) { const t = get(x, y, z); if (opaque(t) && t !== LEAF && t !== WOOD) break; y--; } return y; };
  const rc = new Map(), roofAt = (x, z) => { const k = x + 100 * z; if (!rc.has(k)) rc.set(k, roof(x, z)); return rc.get(k); };
  for (let z = cz * CS; z < cz * CS + CS; z++) for (let x = cx * CS; x < cx * CS + CS; x++) for (let y = 0; y < H; y++) {
    const t = get(x, y, z); if (t === AIR || t === HIDE) continue;
    const b = buf[t === GLASS ? 1 : t === GLOW ? 2 : t === LEAF ? 3 : 0], jit = 0.93 + cellNoise(x + y * 7, z - y * 5, 9) * 0.12;
    for (let f = 0; f < 6; f++) {
      const { n, u, v } = FACES[f], ax = x + n[0], ay = y + n[1], az = z + n[2]; if (ay < 0) continue;
      const o = get(ax, ay, az); if (opaque(o) || (t === GLASS && o === GLASS)) continue;
      if (t === TURF) col.copy(C3[f === 2 ? TURF : SOIL]); else if (t === LEAF) col.copy(LEAVES[leafHue(world, x, z)]); else if (t === WOOD && (f === 2 || f === 3)) col.copy(RING); else col.copy(C3[t]);
      col.multiplyScalar(jit * (t !== GLOW && ay < roofAt(ax, az) ? 0.62 : 1));
      const s = b.p.length / 3, ao = [];
      for (const [a, c] of CORN) {
        const du = a ? 1 : -1, dv = c ? 1 : -1;
        const s1 = opaque(get(ax + u[0] * du, ay + u[1] * du, az + u[2] * du)), s2 = opaque(get(ax + v[0] * dv, ay + v[1] * dv, az + v[2] * dv)), s3 = opaque(get(ax + u[0] * du + v[0] * dv, ay + u[1] * du + v[1] * dv, az + u[2] * du + v[2] * dv));
        const k = t === GLOW ? 3 : s1 && s2 ? 0 : 3 - s1 - s2 - s3; ao.push(k);
        b.p.push(x + (n[0] > 0 ? 1 : 0) + u[0] * a + v[0] * c, y + (n[1] > 0 ? 1 : 0) + u[1] * a + v[1] * c, z + (n[2] > 0 ? 1 : 0) + u[2] * a + v[2] * c);
        b.n.push(...n); b.uv.push(a, c); b.c.push(col.r * AO[k], col.g * AO[k], col.b * AO[k]);
      }
      if (ao[0] + ao[2] < ao[1] + ao[3]) b.i.push(s + 1, s + 2, s + 3, s + 1, s + 3, s); else b.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
    }
  }
  const key = cx + "," + cz, old = chunks.get(key); if (old) for (const m of old) { scene.remove(m); m.geometry.dispose(); }
  const list = [];
  [M_OP, M_GL, M_LIT, M_LF].forEach((mat, i) => {
    const b = buf[i]; if (!b.i.length) return; const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(b.c, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2)); g.setIndex(b.i);
    const m = new THREE.Mesh(g, mat); m.castShadow = i === 0 || i === 3; m.receiveShadow = i !== 2; scene.add(m); list.push(m);
  });
  chunks.set(key, list);
}
export function touch(x, z) { for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const cx = Math.floor((x + a) / CS), cz = Math.floor((z + b) / CS); if (cx >= 0 && cz >= 0 && cx < W / CS && cz < D / CS) dirty.add(cx + "," + cz); } }
export function flush(world) { for (const k of dirty) build(world, ...k.split(",").map(Number)); dirty.clear(); }
export function rebuildAll(world) { for (let a = 0; a < W / CS; a++) for (let b = 0; b < D / CS; b++) dirty.add(a + "," + b); flush(world); }

/* ---------- 설계도(반투명 칸)와 선택 테두리 ---------- */
const ghostM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.94, 0.94, 0.94), new THREE.MeshBasicMaterial({ map: tile, transparent: true, opacity: 0.5, depthWrite: false }), 200); ghostM.count = 0; ghostM.renderOrder = 3; ghostM.frustumCulled = false; scene.add(ghostM);
const mat4 = new THREE.Matrix4(), gc = new THREE.Color(), white = new THREE.Color("#ffe98f");
export function showGhosts(list) { ghostM.count = Math.min(200, list.length); list.slice(0, 200).forEach(([x, y, z, t], i) => { ghostM.setMatrixAt(i, mat4.makeTranslation(x + 0.5, y + 0.5, z + 0.5)); ghostM.setColorAt(i, gc.copy(C3[t || 8]).lerp(white, 0.42)); }); ghostM.instanceMatrix.needsUpdate = true; if (ghostM.instanceColor) ghostM.instanceColor.needsUpdate = true; }
const edge = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02)), box = (c, o) => { const m = new THREE.LineSegments(edge, new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o })); m.visible = false; scene.add(m); return m; };
export const selBox = box("#2f2a55", 0.95), putBox = box("#ffffff", 0.85);
export const crack = new THREE.Mesh(new THREE.BoxGeometry(1.03, 1.03, 1.03), new THREE.MeshBasicMaterial({ color: "#2f2a55", transparent: true, opacity: 0, depthWrite: false })); crack.visible = false; scene.add(crack);
export const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), new THREE.MeshBasicMaterial({ color: "#ffcf5a", fog: false })); marker.scale.y = 1.5; scene.add(marker);

/* ---------- 등장인물·물건 ---------- */
const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const add = (g, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
function eyes(g, y, z, dx = 0.12, r = 0.045) { const m = lam("#2f2a55"); for (const s of [-1, 1]) add(g, new THREE.SphereGeometry(r, 8, 6), m, s * dx, y, z); }
function makeKeeper() { // 머리가 종이등인 등지기. -z 를 바라본다
  const g = new THREE.Group(), coat = lam("#f0735a"), dark = lam("#3b3568"), paper = lam("#fff3cf", { emissive: "#ffc45c", emissiveIntensity: 0.55 });
  add(g, new THREE.CylinderGeometry(0.17, 0.36, 0.66, 12), coat, 0, 0.58, 0); add(g, new THREE.TorusGeometry(0.2, 0.07, 6, 14), lam("#3fb894"), 0, 0.93, 0).rotation.x = Math.PI / 2;
  const head = new THREE.Group(); head.position.y = 1.26; g.add(head);
  add(head, new THREE.SphereGeometry(0.33, 16, 12), paper).scale.set(1, 0.88, 1);
  for (const y of [-0.13, 0, 0.13]) add(head, new THREE.TorusGeometry(Math.sqrt(1 - (y / 0.29) ** 2) * 0.33, 0.012, 4, 24), lam("#e8a94a"), 0, y, 0).rotation.x = Math.PI / 2;
  add(head, new THREE.CylinderGeometry(0.17, 0.2, 0.1, 12), dark, 0, 0.29, 0); add(head, new THREE.TorusGeometry(0.09, 0.02, 5, 12), dark, 0, 0.4, 0);
  eyes(head, 0.02, -0.31, 0.11, 0.04);
  const legs = [-1, 1].map((s) => { const l = new THREE.Group(); l.position.set(s * 0.13, 0.32, 0); add(l, new THREE.CapsuleGeometry(0.08, 0.14, 3, 8), dark, 0, -0.16, 0); g.add(l); return l; });
  const arms = [-1, 1].map((s) => { const l = new THREE.Group(); l.position.set(s * 0.26, 0.78, 0); add(l, new THREE.CapsuleGeometry(0.065, 0.2, 3, 8), coat, 0, -0.14, 0); g.add(l); return l; });
  scene.add(g); return { g, head, legs, arms };
}
export const keeper = makeKeeper();
function makeNpc(k) {
  const g = new THREE.Group();
  if (k === 0) { add(g, new THREE.SphereGeometry(0.36, 14, 10), lam("#f0735a"), 0, 0.34, 0).scale.y = 0.75; add(g, new THREE.ConeGeometry(0.3, 0.6, 7), lam("#ffcf5a"), 0, 0.78, 0.12).rotation.x = 0.4; for (const s of [-1, 1]) add(g, new THREE.SphereGeometry(0.14, 8, 6), lam("#d1503a"), s * 0.45, 0.3, -0.2); }
  if (k === 1) { add(g, new THREE.SphereGeometry(0.3, 14, 10), lam("#fff0e0"), 0, 0.32, 0); for (let i = 0; i < 4; i++) add(g, new THREE.TorusGeometry(0.27 - i * 0.06, 0.1, 7, 14), lam(i % 2 ? "#b8a6ee" : "#8d7fd8"), 0, 0.62 + i * 0.14, 0.04).rotation.x = Math.PI / 2; }
  if (k === 2) { add(g, new THREE.CapsuleGeometry(0.26, 0.34, 4, 12), lam("#ffffff"), 0, 0.5, 0); add(g, new THREE.ConeGeometry(0.08, 0.28, 8), lam("#ffab3c"), 0, 0.68, -0.36).rotation.x = -Math.PI / 2; for (const s of [-1, 1]) add(g, new THREE.SphereGeometry(0.2, 8, 6), lam("#90a4c4"), s * 0.28, 0.48, 0.03).scale.set(0.35, 1.1, 0.8); add(g, new THREE.BoxGeometry(0.3, 0.22, 0.12), lam("#c9753f"), 0, 0.36, 0.3); }
  if (k === 3) { add(g, new THREE.CapsuleGeometry(0.24, 0.3, 4, 12), lam("#3b3568"), 0, 0.46, 0); add(g, new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshBasicMaterial({ color: "#ffe98a" }), 0, 0.36, 0.24); for (const s of [-1, 1]) add(g, new THREE.CapsuleGeometry(0.02, 0.2, 2, 5), lam("#3b3568"), s * 0.1, 0.95, -0.05).rotation.z = -s * 0.4; add(g, new THREE.SphereGeometry(0.2, 10, 8), lam("#ffd9b8"), 0, 0.68, -0.1); }
  if (k === 4) { add(g, new THREE.CapsuleGeometry(0.3, 0.22, 4, 12), lam("#d99a62"), 0, 0.44, 0); add(g, new THREE.SphereGeometry(0.35, 14, 8, 0, 6.3, 0, 1.5), lam("#8d5a3c"), 0, 0.66, 0); add(g, new THREE.CylinderGeometry(0.03, 0.03, 0.16, 6), lam("#8d5a3c"), 0, 1.06, 0); add(g, new THREE.ConeGeometry(0.13, 0.26, 8), lam("#fff6e9"), 0, 0.36, -0.28); }
  eyes(g, k === 3 ? 0.7 : k === 1 ? 0.38 : k === 2 ? 0.76 : k === 4 ? 0.58 : 0.42, k === 0 ? -0.33 : k === 1 ? -0.29 : k === 2 ? -0.25 : k === 3 ? -0.29 : -0.29, 0.1, 0.04);
  scene.add(g); return g;
}
export const npcs = [0, 1, 2, 3, 4].map(makeNpc);
export const windows = new THREE.MeshBasicMaterial({ color: "#ffe28a" });
HOUSES.forEach((h) => { // 술통 지붕 집
  const g = new THREE.Group(), c = ["#f0735a", "#3fb894", "#8d7fd8"][h.c];
  add(g, new THREE.BoxGeometry(1.8, 1.15, 1.8), lam("#fff3e2"), 0, 0.57, 0).receiveShadow = true;
  const r = add(g, new THREE.CylinderGeometry(1.05, 1.05, 2.04, 20, 1, false, 0, Math.PI), lam(c), 0, 1.1, 0); r.rotation.z = Math.PI / 2; r.scale.x = 0.8;
  add(g, new THREE.CylinderGeometry(0.13, 0.16, 0.5, 8), lam("#6d6893"), 0.5, 1.95, 0.2);
  for (const s of [-1, 1]) { add(g, new THREE.CapsuleGeometry(0.2, 0.4, 3, 10), lam(c), -0.35, 0.35, s * 0.8); add(g, new THREE.CircleGeometry(0.2, 16), windows, 0.4, 0.68, s * 0.905).rotation.y = s > 0 ? 0 : Math.PI; }
  g.position.set(h.x + 1, 6, h.z + 1); scene.add(g);
});
export const bell = (() => { const g = new THREE.Group(), w = lam("#d1835a"); for (const s of [-1, 1]) add(g, new THREE.CylinderGeometry(0.07, 0.09, 1.7, 8), w, 0, 0.85, s * 0.5); add(g, new THREE.CapsuleGeometry(0.08, 1.1, 3, 8), w, 0, 1.72, 0).rotation.x = Math.PI / 2; const b = new THREE.Group(); b.position.y = 1.62; add(b, new THREE.CylinderGeometry(0.13, 0.33, 0.5, 14), lam("#ffcf5a"), 0, -0.32, 0); add(b, new THREE.SphereGeometry(0.08, 8, 6), lam("#c9503a"), 0, -0.6, 0); g.add(b); scene.add(g); return { g, b }; })();
export const crown = (() => { // 등대 지붕과 빛줄기
  const g = new THREE.Group(); g.position.set(ISLET.x + 0.5, 11, ISLET.z + 0.5);
  add(g, new THREE.CylinderGeometry(2.05, 2.2, 0.28, 8), lam("#fff3e2"), 0, 0.14, 0); add(g, new THREE.SphereGeometry(1.7, 16, 8, 0, 6.3, 0, 1.5), lam("#f0735a"), 0, 0.25, 0); add(g, new THREE.SphereGeometry(0.22, 10, 8), lam("#ffcf5a"), 0, 2.05, 0);
  const beam = new THREE.Group(), bm = new THREE.MeshBasicMaterial({ color: "#fff0a8", transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
  for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 3, 40, 18, 1, true), bm); c.rotation.z = (s * Math.PI) / 2; c.position.x = s * 20; c.rotation.z = s > 0 ? Math.PI / 2 : -Math.PI / 2; beam.add(c); }
  beam.position.y = -0.5; g.add(beam); g.visible = false; scene.add(g); return { g, beam };
})();
export const shellMesh = (() => { // 별조개
  const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 0.17 : 0.36; s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, -Math.sin(a) * r); }
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }), m = lam("#ffd257", { emissive: "#e08a1e", emissiveIntensity: 0.45 });
  return () => { const o = new THREE.Mesh(geo, m); o.castShadow = true; scene.add(o); return o; };
})();

/* ---------- 입자·비·해일 ---------- */
const NP = 140, bits = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), new THREE.MeshLambertMaterial(), NP), PB = []; bits.frustumCulled = false; scene.add(bits);
for (let i = 0; i < NP; i++) { PB.push({ p: V(0, -50, 0), v: V(), l: 0 }); bits.setMatrixAt(i, mat4.makeScale(0, 0, 0)); bits.setColorAt(i, C3[1]); }
let pi = 0;
export function burst(x, y, z, t, n = 8, sp = 3) { for (let i = 0; i < n; i++) { const b = PB[(pi = (pi + 1) % NP)]; b.p.set(x + (Math.random() - 0.5) * 0.7, y + (Math.random() - 0.5) * 0.7, z + (Math.random() - 0.5) * 0.7); b.v.set((Math.random() - 0.5) * sp, Math.random() * sp + 1, (Math.random() - 0.5) * sp); b.l = 0.7 + Math.random() * 0.5; bits.setColorAt(pi, typeof t === "string" ? new THREE.Color(t) : C3[t] || C3[1]); } bits.instanceColor.needsUpdate = true; }
const rainG = new THREE.BufferGeometry(), RN = 500, rp = new Float32Array(RN * 6); for (let i = 0; i < RN; i++) { const x = Math.random() * 44 - 22, y = Math.random() * 26, z = Math.random() * 44 - 22; rp.set([x, y, z, x + 0.1, y + 0.8, z], i * 6); }
rainG.setAttribute("position", new THREE.BufferAttribute(rp, 3)); const rain = new THREE.LineSegments(rainG, new THREE.LineBasicMaterial({ color: "#d5e6ff", transparent: true, opacity: 0.45 })); rain.visible = false; rain.frustumCulled = false; scene.add(rain);
let flood = null;
export function showFlood(cells) {
  hideFlood(); const p = [], set = new Set(cells.map(([x, y, z]) => x + "," + y + "," + z)), q = (x0, z0, x1, z1, y) => p.push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0);
  for (const [x, y, z] of cells) if (!set.has(x + "," + (y + 1) + "," + z)) q(x, z, x + 1, z + 1, y + 0.82);
  const y = SEA + 2.82; q(-150, -150, W + 150, 0, y); q(-150, D, W + 150, D + 150, y); q(-150, 0, 0, D, y); q(W, 0, W + 150, D, y);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
  flood = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: "#5fa9c4", transparent: true, opacity: 0.86 })); flood.position.y = -2; scene.add(flood);
}
export const raiseFlood = (k, t) => { if (flood) flood.position.y = -2 * (1 - k) + Math.sin(t * 3) * 0.05; };
export function hideFlood() { if (flood) { scene.remove(flood); flood.geometry.dispose(); flood = null; } }

let tick = 0, flash = 0;
export function updateScene(dt, focus, raining) {
  tick += dt; stepSky(Math.min(1, dt * 1.3));
  sky.position.copy(camera.position); puffs.rotation.y = 0; for (const c of puffs.children) { c.position.x += dt * 0.5; if (c.position.x > 180) c.position.x -= 300; }
  sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(cur.dir, 55);
  ghostM.material.opacity = 0.72 + Math.sin(tick * 4) * 0.18;
  crown.beam.rotation.y = tick * 0.55; bell.b.rotation.x = Math.sin(tick * 6) * bell.swing; bell.swing *= 1 - dt * 0.8;
  for (let i = 0; i < NP; i++) { const b = PB[i]; if (b.l <= 0) { continue; } b.l -= dt; b.v.y -= 11 * dt; b.p.addScaledVector(b.v, dt); const s = b.l <= 0 ? 0 : Math.min(1, b.l * 2); mat4.makeRotationFromEuler(new THREE.Euler(b.l * 6, b.l * 4, 0)).scale(V(s, s, s)).setPosition(b.p); bits.setMatrixAt(i, mat4); } bits.instanceMatrix.needsUpdate = true;
  rain.visible = raining; if (raining) { rain.position.set(focus.x, focus.y - 5 - ((tick * 22) % 6), focus.z); if (Math.random() < dt * 0.12) flash = 1; }
  flash = Math.max(0, flash - dt * 4); hemi.intensity += flash * 2.5;
}
bell.swing = 0;
export function resize(w, h, pr) { renderer.setPixelRatio(pr); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 68 : 58; camera.updateProjectionMatrix(); }
export { THREE, sun };
