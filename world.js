/* world.js — 섬 데이터(순수 로직, 렌더링 없음): 지형 생성, 길 찾기(다리 판정), 해일 침수 판정 */
export const W = 64, D = 64, H = 30, SEA = 5;            // y <= SEA 인 빈 칸은 바다
export const AIR = 0, TURF = 1, SOIL = 2, SAND = 3, STONE = 4, WOOD = 5, LEAF = 6, GLASS = 7, GLOW = 8, MARK = 9, CORE = 10, HIDE = 11;
export const id = (x, y, z) => x + W * (z + D * y);
export const inside = (x, y, z) => x >= 0 && z >= 0 && y >= 0 && x < W && z < D && y < H;

const hash = (x, z, s = 0) => { let n = (x * 374761393 + z * 668265263 + s * 1274126177) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export const cellNoise = hash;
function vnoise(x, z, s) {
  const xi = Math.floor(x), zi = Math.floor(z), f = (v) => v * v * (3 - 2 * v), u = f(x - xi), v = f(z - zi);
  const a = hash(xi, zi, s), b = hash(xi + 1, zi, s), c = hash(xi, zi + 1, s), d = hash(xi + 1, zi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const HILL = { x: 16, z: 20 }, TOWN = { x: 27, z: 45 }, ISLET = { x: 57, z: 31 }, PLAZA = { x: 27, z: 30 };

function height(x, z) {
  const n = vnoise(x / 6, z / 6, 3) - 0.5, d = Math.hypot((x - 25) / 19, (z - 31) / 19) + n * 0.14;
  let h = d < 1 ? 5 + Math.floor(Math.min(3, (1 - d) * 9)) : Math.max(1, Math.floor(4.4 - (d - 1) * 9));
  const r = Math.hypot(x - HILL.x, z - HILL.z) / 9.5;
  if (r < 1 && d < 1.05) h += Math.round((1 - r * r) * 7 + n * 1.6);
  if (Math.abs(x - PLAZA.x) <= 5 && Math.abs(z - PLAZA.z) <= 5) h = 8;
  // 마을 분지: 능선이 둘러싸고 세 곳만 트여 있다
  const nd = Math.hypot((x - TOWN.x) / 7, (z - TOWN.z) / 4.6);
  if (nd < 1.42) {
    if (nd >= 1) h = Math.max(h, 8);
    else h = z < TOWN.z - 1 && nd > 0.62 ? Math.min(8, 6 + Math.floor((nd - 0.62) / 0.13)) : 5;
  }
  if (GAPS.some((g) => x >= g.x0 && x <= g.x1 && z >= g.z0 && z <= g.z1)) h = 5;
  const e = Math.hypot(x - ISLET.x, z - ISLET.z) + n;
  if (e < 5.6) h = e < 4.4 ? 6 : 5; else if (e < 8) h = Math.max(h, 3);
  return h;
}
// 트인 곳: 남쪽 4칸, 서쪽 3칸, 동쪽 3칸
export const GAPS = [
  { x0: 26, x1: 29, z0: 49, z1: 53, at: [27.5, 50] },
  { x0: 15, x1: 20, z0: 44, z1: 46, at: [19, 45] },
  { x0: 34, x1: 40, z0: 45, z1: 47, at: [35, 46] },
];
export const HOUSES = [{ x: 23, z: 44, c: 0 }, { x: 28, z: 46, c: 1 }, { x: 31, z: 43, c: 2 }]; // 2x2 바닥의 왼쪽 위 칸

export function createWorld() {
  const v = new Uint8Array(W * H * D), hm = new Uint8Array(W * D);
  const get = (x, y, z) => (inside(x, y, z) ? v[id(x, y, z)] : y < 0 ? CORE : AIR);
  const set = (x, y, z, t) => { if (inside(x, y, z)) v[id(x, y, z)] = t; };
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const h = (hm[x + W * z] = height(x, z)), r = Math.hypot(x - HILL.x, z - HILL.z);
    for (let y = 0; y <= h; y++) {
      let t = y === 0 ? CORE : y < h - 2 || (r < 9 && y < h - 1) ? STONE : SOIL;
      if (y === h) t = h <= 5 ? SAND : h >= 12 ? STONE : TURF;
      if (h <= 5 && y >= h - 1 && y > 0) t = SAND;
      set(x, y, z, t);
    }
  }
  // 수정 동굴
  const glow = [];
  for (let z = 18; z <= 32; z++) for (let x = 15; x <= 16; x++) for (let y = 9; y <= 11; y++) set(x, y, z, AIR);
  for (let z = 14; z <= 22; z++) for (let x = 12; x <= 20; x++) for (let y = 9; y <= 12; y++) if (Math.hypot(x - 16, (y - 9) * 1.1, z - 18) < 3.9) set(x, y, z, AIR);
  for (let z = 14; z <= 32; z++) for (let x = 12; x <= 20; x++) if (get(x, 9, z) === AIR && get(x, 8, z) === AIR) set(x, 8, z, STONE);
  for (const [x, y, z] of [[13, 9, 18], [19, 9, 17], [16, 9, 15], [14, 9, 20], [18, 10, 20], [18, 9, 20], [14, 9, 16]]) { set(x, y, z, GLOW); glow.push([x, y, z]); }
  // 우산나무: 기둥 + 납작한 원반 잎 두 장
  const trees = [[33, 24], [36, 28], [31, 36], [22, 36], [38, 34], [28, 22], [33, 19], [24, 24], [12, 33], [16, 37], [39, 23], [20, 32], [37, 39], [11, 27]];
  trees.forEach(([x, z], i) => {
    const h = hm[x + W * z]; if (h < 6) return;
    const n = 4 + (i % 2);
    for (let y = 1; y <= n; y++) set(x, h + y, z, WOOD);
    const disc = (y, R) => { for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) if (Math.hypot(a, b) <= R && get(x + a, y, z + b) === AIR) set(x + a, y, z + b, LEAF); };
    disc(h + n, 2.3); disc(h + n + 1, 1.2);
  });
  // 바다유리: 물가에 밀려온 청록 덩어리
  const glass = [];
  for (let k = 0; k < 1500 && glass.length < 12; k++) {
    const a = k * 2.399, R = 14 + (k % 9), x = Math.round(25 + Math.cos(a) * R), z = Math.round(31 + Math.sin(a) * R);
    if (hm[x + W * z] === 5 && get(x, 6, z) === AIR && Math.hypot(x - TOWN.x, z - TOWN.z) > 10 && glass.every(([p, , q]) => Math.hypot(p - x, q - z) > 3)) { set(x, 6, z, GLASS); glass.push([x, 6, z]); }
  }
  // 부두: 물가에서 동쪽으로 8칸, 2줄. 여섯 칸이 빠져 있다
  const pz = 22; let px = 44; while (hm[px + W * pz] < 5 || hm[px + W * (pz + 1)] < 5) px--;
  const dock = [], lost = new Set(["2,0", "2,1", "4,0", "5,1", "6,0", "6,1"]);
  for (let i = 1; i <= 8; i++) for (let j = 0; j < 2; j++) lost.has((i - 1) + "," + j) ? dock.push([px + i, 5, pz + j, WOOD]) : set(px + i, 5, pz + j, WOOD);
  for (const i of [2, 5, 8]) for (let y = 1; y < 5; y++) { set(px + i, y, pz, WOOD); }
  // 등대: 3x3 고리 4층 + 유리층 + 수정. 아래쪽은 무너진 채 남아 있다
  const tower = [], L = ISLET;
  for (let k = 0; k < 4; k++) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    if (!a && !b) { if (k === 3) tower.push([L.x, 10, L.z, GLOW]); else set(L.x, 7 + k, L.z, STONE); continue; }
    const c = [L.x + a, 7 + k, L.z + b, k === 3 && (!a || !b) ? GLASS : STONE];
    if (k === 0 || (k === 1 && a < 1 && b < 1)) set(...c.slice(0, 3), STONE); else tower.push(c);
  }
  for (const h of HOUSES) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let y = 6; y < 8; y++) set(h.x + a, y, h.z + b, HIDE);
  // 별조개: 8개는 땅 위, 4개는 ✕ 표시 아래
  const top = (x, z) => { let y = H - 1; while (y > 0 && !get(x, y, z)) y--; return y; };
  const shells = [[16, 20], [31, 32], [59, 34], [21, 48], [px + 8, pz], [40, 31], [24, 17]].map(([x, z]) => [x, top(x, z) + 1, z]);
  shells.push([17, 9, 16]);
  const marks = [[34, 34], [22, 28], [13, 35], [55, 34]].map(([x, z]) => { const y = hm[x + W * z]; set(x, y, z, MARK); return [x, y, z]; });
  return { v, hm, get, set, dock, tower, shells, marks, glow, glass, trees, px, pz, top, base: v.slice() };
}

const solid = (t) => t !== AIR;
/** 걸어서 갈 수 있는가(물 제외): 오르막 1칸, 내리막 3칸까지. from 은 출발 후보 [x, 높이, z] 목록 */
export function walkable(world, from, to, near = 1.5) {
  const { get } = world, stand = (x, y, z) => solid(get(x, y - 1, z)) && !solid(get(x, y, z)) && !solid(get(x, y + 1, z)) && y > SEA;
  const seen = new Set(), q = [];
  for (const [sx, sy, sz] of from) for (let y = sy + 2; y > SEA; y--) if (stand(sx, y, sz)) { q.push([sx, y, sz]); seen.add(id(sx, y, sz)); break; }
  for (let i = 0; i < q.length; i++) {
    const [x, y, z] = q[i];
    if (Math.hypot(x - to[0], z - to[2]) <= near) return true;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let ny = y + 1; ny >= y - 3; ny--) {
      if (!inside(x + a, ny, z + b) || !stand(x + a, ny, z + b)) continue;
      if (ny > y && solid(get(x, y + 2, z))) continue;
      const k = id(x + a, ny, z + b); if (!seen.has(k)) { seen.add(k); q.push([x + a, ny, z + b]); }
      break;
    }
  }
  return false;
}
/** 해일: 바다 가장자리에서 y=6..7 칸으로 물이 번진다. 잠긴 집 번호와 잠긴 칸(거리순)을 돌려준다 */
export function surge(world, top = SEA + 2) {
  const { get } = world, seen = new Set(), q = [];
  const push = (x, y, z, d) => { if (!inside(x, y, z) || y > top || y <= SEA) return; const t = get(x, y, z); if (t !== AIR) return; const k = id(x, y, z); if (seen.has(k)) return; seen.add(k); q.push([x, y, z, d]); };
  for (let i = 0; i < W; i++) { push(i, top, 0, 0); push(i, top, D - 1, 0); push(0, top, i, 0); push(W - 1, top, i, 0); }
  for (let i = 0; i < q.length; i++) { const [x, y, z, d] = q[i]; push(x, y - 1, z, d); push(x + 1, y, z, d + 1); push(x - 1, y, z, d + 1); push(x, y, z + 1, d + 1); push(x, y, z - 1, d + 1); }
  const wet = HOUSES.map((h) => { for (let a = -1; a <= 2; a++) for (let b = -1; b <= 2; b++) if (seen.has(id(h.x + a, 6, h.z + b))) return true; return false; });
  return { cells: q, wet };
}
