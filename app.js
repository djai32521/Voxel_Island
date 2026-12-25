/* 복셀 섬 — 규칙·조작·의뢰·저장. 지형 규칙은 world.js, 그림은 scene.js
 * Gemini 역할(선택): 주제 → 7x7x7 블록 설계도(구조화 출력). 키가 없어도 의뢰와 기본 설계도는 전부 플레이할 수 있다. */
import { $, $$, DEMO, S, initCore, store, t, esc, setupChrome, toast, gemini, langName, tone, noise } from "./core.js";
import { W, D, H, SEA, AIR, TURF, SOIL, SAND, STONE, WOOD, LEAF, GLASS, GLOW, MARK, CORE, HIDE, HILL, ISLET, PLAZA, GAPS, createWorld, walkable, surge, inside, id } from "./world.js";
import * as R from "./scene.js";
const { V, THREE, camera } = R;

initCore("voxisland");
let TOUCH = matchMedia("(pointer: coarse)").matches;
// 터치 노트북: 손가락을 대면 화면 키패드를 켠다
addEventListener("pointerdown", (e) => { if (e.pointerType === "touch" && !TOUCH) { TOUCH = true; $("#touch").hidden = false; $("#help").hidden = true; titleText(); } }, true);
const REACH = 6.5, GOAL_Y = 20, PAR = [100, 90, 130, 260, 0], STORM = 210, RETRY = 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const HARD = { [TURF]: 0.16, [SOIL]: 0.16, [SAND]: 0.14, [STONE]: 0.38, [WOOD]: 0.24, [LEAF]: 0.07, [GLASS]: 0.28, [GLOW]: 0.5, [MARK]: 0.3 };
const DROP = { [TURF]: SOIL, [SOIL]: SOIL, [SAND]: SAND, [STONE]: STONE, [WOOD]: WOOD, [LEAF]: LEAF, [GLASS]: GLASS, [GLOW]: GLOW, [MARK]: SAND };
const SLOTS = [0, SOIL, SAND, STONE, WOOD, LEAF, GLASS, GLOW], SKYQ = ["morning", "gold", "noon", "dusk", "storm"];

let world = createWorld();
const G = { mode: "title", q: 0, free: false, time: 0, total: 0, stars: [], fails: 0, inv: {}, sel: 0, last: SOIL, shells: [], placed: 0, ghosts: [], bp: null, built: 0, linked: false, leaks: [1, 1, 1], surgeT: 0, lit: false, wet: null };
const P = { p: V(PLAZA.x + 0.5, 9, PLAZA.z + 0.5), v: V(), face: -Math.PI / 2, ground: false, water: false, step: 0, walk: 0, yaw: -Math.PI / 2, pitch: -0.42, first: false };
const keys = new Set(), stick = { x: 0, y: 0, id: null }, held = {};
let dirtyRules = true, dig = null, ptr = { x: 0, y: 0, on: false }, shellObjs = [], lastInput = TOUCH ? "touch" : "mouse";

/* ---------- 저장 ---------- */
function save() {
  const e = []; for (let i = 0; i < world.v.length; i++) if (world.v[i] !== world.base[i]) e.push(i, world.v[i]);
  const { q, total, stars, fails, inv, shells, placed, lit, built, time } = G;
  store.set(G.free ? "free" : "story", { q, total, stars, fails, inv, shells, placed, lit, built, time, e });
}
function load(o) { world = createWorld(); if (o?.e) for (let i = 0; i < o.e.length; i += 2) world.v[o.e[i]] = o.e[i + 1]; }

/* ---------- 블록 ---------- */
const solid = (x, y, z) => world.get(x, y, z) !== AIR;
const open = (g) => { const b = world.get(g[0], g[1], g[2]); return g[3] ? b !== g[3] : b === AIR; };
const need = (x, y, z) => G.ghosts.find((g) => g[0] === x && g[1] === y && g[2] === z && open(g));
const left = () => G.ghosts.filter(open);
// 해일 막기: 재료를 가리지 않는 빈 칸(0). 쓸려 가는 모래·잎 대신 단단한 블록을 골라 쓴다
const WALL = [[26, 50], [27, 50], [28, 50], [29, 50], [19, 44], [19, 45], [19, 46], [35, 45], [35, 46], [35, 47]].flatMap(([x, z]) => [[x, SEA + 1, z, 0], [x, SEA + 2, z, 0]]);
const wallMat = () => { const h = SLOTS[G.sel]; if ([SOIL, STONE, WOOD].includes(h) && have(h)) return h; return [SOIL, STONE, WOOD].filter(have).sort((a, b) => have(b) - have(a))[0] || SOIL; };
const matOf = (g) => g[3] || wallMat();
const have = (m) => (G.free ? 99 : G.inv[m] || 0);
const matName = (m) => t("mats")[m];
function change(x, y, z, v) { world.set(x, y, z, v); R.touch(x, z); dirtyRules = true; }
function breakBlock(x, y, z) {
  const b = world.get(x, y, z); if (!HARD[b]) return;
  change(x, y, z, AIR); const m = DROP[b]; if (!G.free) G.inv[m] = (G.inv[m] || 0) + (b === WOOD ? 2 : 1);
  R.burst(x + 0.5, y + 0.5, z + 0.5, b); noise(0.09, 0.22, b === STONE ? 700 : b === GLASS || b === GLOW ? 3200 : 1300); tone([[b === GLOW ? 980 : 260 + b * 30, 0.06]], "triangle", 0.1);
  if (b === MARK) getShell("m" + [x, y, z].join()); hotbar();
}
const hits = (x, y, z) => x + 1 > P.p.x - 0.3 && x < P.p.x + 0.3 && z + 1 > P.p.z - 0.3 && z < P.p.z + 0.3 && y + 1 > P.p.y + 0.001 && y < P.p.y + 1.6;
function place(x, y, z, m, quiet) {
  const g = need(x, y, z); if (g) m = matOf(g);
  if (!inside(x, y, z) || y >= H - 2 || solid(x, y, z)) return false;
  if (!m) { if (!quiet) toast(t("noMat")); return false; }
  if (!have(m)) { if (!quiet) toast(t("needMat", { m: matName(m) })); return false; }
  if (!g && ![[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(([a, b, c]) => solid(x + a, y + b, z + c))) { if (!quiet) toast(t("attach")); return false; }
  if (hits(x, y, z)) { // 살짝 걸친 정도면 옆으로 비켜선다
    const o = P.p.clone(), dx = P.p.x - (x + 0.5), dz = P.p.z - (z + 0.5);
    if (Math.abs(dx) > Math.abs(dz)) P.p.x = x + 0.5 + Math.sign(dx) * 0.81; else P.p.z = z + 0.5 + Math.sign(dz) * 0.81;
    if (Math.max(Math.abs(dx), Math.abs(dz)) < 0.35 || bodyHit()) { P.p.copy(o); if (!quiet) toast(t("noRoom")); return false; }
  }
  change(x, y, z, m); if (!G.free) G.inv[m]--; G.placed++;
  tone([[g ? 660 : 330 + m * 24, 0.05], [g ? 880 : 440 + m * 24, 0.07]], "sine", 0.16); R.burst(x + 0.5, y + 0.9, z + 0.5, m, g ? 8 : 3, 2); hotbar();
  return true;
}
const holding = () => { // 곡괭이를 든 채 놓기를 누르면 마지막 블록 또는 가장 많은 블록
  if (G.sel) return SLOTS[G.sel]; if (have(G.last)) return G.last;
  return SLOTS.slice(1).filter((m) => m !== GLOW && have(m)).sort((a, b) => have(b) - have(a))[0] || 0;
};

/* ---------- 앞쪽 칸 (버튼·키 조작) ---------- */
const cell = () => [Math.floor(P.p.x), Math.floor(P.p.y + 0.3), Math.floor(P.p.z)];
function ahead() { const a = P.first ? P.yaw : P.face, x = -Math.sin(a), z = -Math.cos(a); return Math.abs(x) > Math.abs(z) ? [Math.sign(x), 0] : [0, Math.sign(z)]; }
// 짓던 것을 누르거나 마주 보면 가장 가까운 빈 칸(아래부터)을 골라 준다
const inMe = (g) => hits(g[0], g[1], g[2]) && Math.max(Math.abs(P.p.x - g[0] - 0.5), Math.abs(P.p.z - g[2] - 0.5)) < 0.36; // 내가 서 있는 칸은 나중에
function nearGhost(x, y, z) {
  let best = null, bd = 2.4; for (const g of left()) { const d = Math.hypot(g[0] - x, g[1] - y, g[2] - z) + g[1] * 0.01; if (d < bd && !inMe(g) && (have(matOf(g)) || G.free)) { bd = d; best = g; } }
  return best && best.slice(0, 3);
}
// 방향이 어긋났어도 손 닿는 거리(3칸)의 빈 칸이 있으면 아래층부터 채워 준다
function sideGhost() {
  let best = null, bd = 99; for (const g of left()) { const d = Math.hypot(g[0] + 0.5 - P.p.x, g[2] + 0.5 - P.p.z); if (d > 3.2 || Math.abs(g[1] - P.p.y) > 6 || hits(g[0], g[1], g[2]) || !(have(matOf(g)) || G.free)) continue; if (d + g[1] * 4 < bd) { bd = d + g[1] * 4; best = g; } }
  return best && best.slice(0, 3);
}
function frontPut() {
  const [x, y0, z] = cell(), [dx, dz] = ahead(), y = P.water ? SEA + 1 : y0;
  if (!P.water && P.ground && (G.sel || !G.ghosts.length) && !solid(x, y - 1, z) && !need(x, y - 1, z)) return [x, y - 1, z];
  if (G.ghosts.length) { for (const k of [-1, 0, 1, 2, 3]) if (need(x + dx, y + k, z + dz)) return [x + dx, y + k, z + dz]; for (const k of [0, 1]) if (solid(x + dx, y + k, z + dz)) { const g = nearGhost(x + dx, y + k, z + dz); if (g) return g; }
    const g = nearGhost(x + dx, y - 1, z + dz); if (g) return g; const s = sideGhost(); if (s || !G.sel) return s; } // 곡괭이를 든 채라면 설계도 밖에는 놓지 않는다
  for (const k of [-1, 0, 1]) if (!solid(x + dx, y + k, z + dz)) return [x + dx, y + k, z + dz];
  return null;
}
function frontDig(hold) { // 누르고 있을 때는 발아래로 파 내려가지 않는다
  const [x, y, z] = cell(), [dx, dz] = ahead();
  for (const n of [1, 2]) for (const k of [0, 1, 2, -1]) { if (k === -1 && (hold || n === 2)) continue; if (HARD[world.get(x + dx * n, y + k, z + dz * n)]) return [x + dx * n, y + k, z + dz * n]; }
  return !hold && HARD[world.get(x, y - 1, z)] ? [x, y - 1, z] : null;
}
function stackUnder() {
  if (G.mode !== "play") return; const [x, , z] = cell(), y = Math.floor(P.p.y + 0.05), m = holding();
  if (P.water || !P.ground) return; if (solid(x, y + 2, z) || solid(x, y + 1, z)) return toast(t("noRoom"));
  const o = P.p.clone(); P.p.set(clamp(P.p.x, x + 0.31, x + 0.69), y + 1.001, clamp(P.p.z, z + 0.31, z + 0.69));
  if (bodyHit() || !place(x, y, z, m)) P.p.copy(o); else { P.v.y = 0; P.step -= 1; }
}
const act = { jump() { P.wantJump = 0.12; }, under: stackUnder, view() { P.first = !P.first; }, dig(hold) { const c = frontDig(hold); if (c) startDig(...c); }, put() { const c = frontPut(); if (c) place(...c, holding()); else toast(t(G.ghosts.length ? "nearGap" : "noRoom")); } };
function startDig(x, y, z) { if (dig && dig.x === x && dig.y === y && dig.z === z) return; const b = world.get(x, y, z); if (!HARD[b]) return toast(t("hard")); if (!dig) dig = { x, y, z, t: 0, need: HARD[b] }; }

/* ---------- 화면에서 고르기 ---------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(px, py, m) {
  ndc.set((px / innerWidth) * 2 - 1, -(py / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  const o = ray.ray.origin, d = ray.ray.direction, body = V(P.p.x, P.p.y + 1, P.p.z), camD = o.distanceTo(body);
  let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z), px0 = null, T = 0;
  const st = [Math.sign(d.x), Math.sign(d.y), Math.sign(d.z)], del = [Math.abs(1 / d.x), Math.abs(1 / d.y), Math.abs(1 / d.z)];
  const nx = [d.x > 0 ? (x + 1 - o.x) * del[0] : (o.x - x) * del[0], d.y > 0 ? (y + 1 - o.y) * del[1] : (o.y - y) * del[1], d.z > 0 ? (z + 1 - o.z) * del[2] : (o.z - z) * del[2]];
  const near = (a, b, c) => Math.hypot(a + 0.5 - body.x, b + 0.5 - body.y, c + 0.5 - body.z) <= REACH;
  for (let i = 0; i < 140 && T < 60; i++) {
    const b = world.get(x, y, z), ok = near(x, y, z) && (P.first || T > camD - 2.4);
    if (b !== AIR) {
      if (ok) return { cell: [x, y, z], put: (m && nearGhost(x, y, z)) || (px0 && !solid(...px0) ? px0 : null) };
      if (T > camD) return { far: true };
    } else if (m && ok) {
      if (need(x, y, z)) return { put: [x, y, z] };
      if (y === SEA && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, c]) => solid(x + a, y, z + c))) return { put: [x, y, z] };
    }
    px0 = [x, y, z];
    const k = nx[0] < nx[1] ? (nx[0] < nx[2] ? 0 : 2) : nx[1] < nx[2] ? 1 : 2; T = nx[k]; nx[k] += del[k];
    if (k === 0) x += st[0]; else if (k === 1) y += st[1]; else z += st[2];
  }
  return null;
}
function usePointer(right) {
  const m = right ? holding() : SLOTS[G.sel], h = pick(ptr.x, ptr.y, right || G.sel ? m || SOIL : 0);
  if (!h) return; if (h.far) { if (!usePointer.rep) toast(t("far")); return; }
  if (right || G.sel) { if (h.put) place(...h.put, m, usePointer.rep); else if (h.far === undefined && !usePointer.rep) toast(t("noRoom")); } else if (h.cell) startDig(...h.cell);
}

/* ---------- 입력 ---------- */
const look = new Map(), cv = R.canvas;
cv.addEventListener("contextmenu", (e) => e.preventDefault());
cv.addEventListener("pointerdown", (e) => {
  if (G.mode !== "play") return; lastInput = e.pointerType === "mouse" ? "mouse" : "touch";
  try { cv.setPointerCapture(e.pointerId); } catch {}
  look.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: 0, moved: false, used: false, right: e.button === 2 }); ptr.x = e.clientX; ptr.y = e.clientY;
});
cv.addEventListener("pointermove", (e) => {
  const l = look.get(e.pointerId); if (e.pointerType === "mouse" || l) { ptr.x = e.clientX; ptr.y = e.clientY; ptr.on = true; }
  if (!l) return;
  if (!l.moved && Math.hypot(e.clientX - l.sx, e.clientY - l.sy) > (e.pointerType === "mouse" ? 6 : 11) && !l.used) l.moved = true;
  if (l.moved) turn((e.clientX - l.x) * 0.0062, (e.clientY - l.y) * 0.005); l.x = e.clientX; l.y = e.clientY;
});
const lift = (e) => { const l = look.get(e.pointerId); if (!l) return; look.delete(e.pointerId); if (e.type === "pointerup" && !l.moved && !l.used) { usePointer.rep = false; usePointer(l.right); } };
cv.addEventListener("pointerup", lift); cv.addEventListener("pointercancel", lift);
function turn(dx, dy) { P.yaw -= dx; P.pitch = clamp(P.pitch - dy, -1.35, P.first ? 1.3 : 0.5); if (!P.moving) P.face = P.yaw; }
const KEY = { Space: "jump", KeyC: "under", KeyV: "view", KeyR: "dig", KeyF: "put" };
addEventListener("keydown", (e) => {
  if ($("dialog[open]") || /INPUT|SELECT/.test(e.target.tagName)) return;
  if (e.code === "Escape" && G.mode === "play") return pause();
  if (G.mode !== "play") return;
  if (e.target.tagName === "BUTTON") e.target.blur();
  if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); keys.add(e.code);
  const n = /^Digit([1-8])$/.exec(e.code); if (n) select(+n[1] - 1);
  if (KEY[e.code] && !e.repeat) press(KEY[e.code]);
});
addEventListener("keyup", (e) => { keys.delete(e.code); if (KEY[e.code]) release(KEY[e.code]); });
const letGo = () => { keys.clear(); look.clear(); for (const k in held) delete held[k]; stick.x = stick.y = 0; stick.id = null; $("#stick i").style.transform = ""; $$(".acts button").forEach((b) => b.classList.remove("on")); };
addEventListener("blur", letGo); document.addEventListener("visibilitychange", () => { if (document.hidden) { letGo(); if (G.mode === "play") save(); } });
function press(a) { if (G.mode !== "play") return; held[a] = true; if (a === "put") held.putT = 0; if (a === "dig") held.digT = 0; act[a](); }
function release(a) { delete held[a]; }
$$(".acts button").forEach((b) => {
  const a = b.dataset.act; b.addEventListener("contextmenu", (e) => e.preventDefault());
  b.addEventListener("pointerdown", (e) => { e.preventDefault(); lastInput = "touch"; try { b.setPointerCapture(e.pointerId); } catch {} b.classList.add("on"); press(a); });
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, () => { b.classList.remove("on"); release(a); });
});
{
  const el = $("#stick"), knob = $("#stick i");
  const mv = (e) => { const r = el.getBoundingClientRect(), R0 = r.width / 2, x = (e.clientX - r.left - R0) / (R0 * 0.75), y = (e.clientY - r.top - R0) / (R0 * 0.75), l = Math.max(1, Math.hypot(x, y)); stick.x = x / l; stick.y = y / l; if (Math.hypot(stick.x, stick.y) < 0.16) stick.x = stick.y = 0; knob.style.transform = `translate(${(x / l) * R0 * 0.62}px,${(y / l) * R0 * 0.62}px)`; };
  el.addEventListener("contextmenu", (e) => e.preventDefault());
  el.addEventListener("pointerdown", (e) => { e.preventDefault(); if (stick.id !== null) return; lastInput = "touch"; stick.id = e.pointerId; try { el.setPointerCapture(e.pointerId); } catch {} mv(e); });
  el.addEventListener("pointermove", (e) => e.pointerId === stick.id && mv(e));
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) el.addEventListener(ev, (e) => { if (e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.y = 0; knob.style.transform = ""; });
}
cv.addEventListener("wheel", (e) => { e.preventDefault(); if (G.mode === "play") select((G.sel + (e.deltaY > 0 ? 1 : 7)) % 8); }, { passive: false });

/* ---------- 몸 움직이기 ---------- */
function bodyHit(p = P.p) {
  for (let x = Math.floor(p.x - 0.3); x <= Math.floor(p.x + 0.3); x++) for (let z = Math.floor(p.z - 0.3); z <= Math.floor(p.z + 0.3); z++) for (let y = Math.floor(p.y + 0.002); y <= Math.floor(p.y + 1.6); y++) if (solid(x, y, z)) return true;
  return false;
}
// 놓기를 누른 채 걸을 때는 물이나 낭떠러지 앞에서 멈춰, 블록이 깔린 만큼만 나아간다
function edge() { const x = Math.floor(P.p.x), y = Math.floor(P.p.y + 0.3), z = Math.floor(P.p.z); return !solid(x, y - 1, z) && !solid(x, y, z) && !(y - 1 > SEA && solid(x, y - 2, z)); }
function slide(ax, d) {
  if (!d) return; const o = P.p[ax]; P.p[ax] = clamp(o + d, 0.4, W - 0.4); if (!bodyHit()) { if (held.put && P.ground && !P.water && edge()) { P.p[ax] = o; if (edge()) P.p[ax] = o + d; else P.v[ax] = 0; } return; }
  if (P.ground || P.water) { const y = P.p.y; P.p.y = (P.water ? SEA + 1 : Math.floor(y + 1.02)) + 0.001; if (P.p.y - y < (P.water ? 2 : 1.05) && !bodyHit()) { const n = P.p[ax]; P.p[ax] = o; const head = bodyHit(); P.p[ax] = n; if (!head) { P.step += P.p.y - y; P.v.y = Math.max(0, P.v.y); return; } } P.p.y = y; }
  P.p[ax] = o;
}
function physics(dt) {
  let mx = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0) + stick.x, mz = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) - stick.y;
  if (keys.has("KeyQ")) turn(-dt * 2.2, 0); if (keys.has("KeyE")) turn(dt * 2.2, 0); if (stick.id !== null) P.yaw -= stick.x * dt * 0.9;
  const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } P.moving = l > 0.05;
  const [cx, , cz] = cell(); P.water = P.p.y < SEA + 0.75 && world.get(cx, Math.floor(P.p.y + 0.4), cz) === AIR && P.p.y + 0.4 < SEA + 1;
  const sp = P.water ? 3.4 : held.put ? 2.8 : 5.4, // 놓으면서 걸을 때는 천천히: 다리에 빈칸이 생기지 않는다
    sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), vx = (-sy * mz + cy * mx) * sp, vz = (-cy * mz - sy * mx) * sp, k = 1 - Math.exp(-dt * (P.ground ? 14 : 7));
  P.v.x += (vx - P.v.x) * k; P.v.z += (vz - P.v.z) * k;
  if (P.moving) { const w = Math.atan2(-vx, -vz); let a = w - P.face; a = Math.atan2(Math.sin(a), Math.cos(a)); P.face += a * (1 - Math.exp(-dt * 14)); }
  P.wantJump = Math.max(0, (P.wantJump || 0) - dt);
  if (P.water) { P.v.y += ((SEA + 0.1 - P.p.y) * 9 - P.v.y * 4) * dt; if (held.jump) P.v.y = 3; }
  else P.v.y = Math.max(-22, P.v.y - 24 * dt);
  if (P.ground && (P.wantJump > 0 || held.jump) && !P.water) { P.v.y = 8.6; P.ground = false; P.wantJump = 0; tone([[330, 0.05], [440, 0.06]], "sine", 0.07); }
  slide("x", P.v.x * dt); slide("z", P.v.z * dt);
  const o = P.p.y; P.p.y += P.v.y * dt; P.ground = false;
  if (bodyHit()) { if (P.v.y <= 0) { P.p.y = Math.floor(P.p.y) + 1.0005; if (P.p.y > o + 0.01 || bodyHit()) P.p.y = o; P.ground = true; } else P.p.y = o; P.v.y = 0; }
  else if (P.v.y <= 0) { P.p.y -= 0.02; P.ground = bodyHit(); P.p.y += 0.02; } // 아주 짧은 프레임에서도 바닥을 놓치지 않는다
  if (P.p.y < 0.5) P.p.set(PLAZA.x + 0.5, 10, PLAZA.z + 0.5);
  P.step *= Math.exp(-dt * 13); P.walk += Math.hypot(P.v.x, P.v.z) * dt * 2.6;
  if (P.moving && P.ground && Math.floor(P.walk / Math.PI) !== P.foot) { P.foot = Math.floor(P.walk / Math.PI); noise(0.04, 0.05, 500); }
}
function hands(dt) {
  for (const [id0, l] of look) { l.t += dt; if (!l.moved && l.t > (lastInput === "touch" ? 0.3 : 0.16)) { if (!l.used) { l.used = true; l.rep = 0; usePointer.rep = false; usePointer(l.right); } else if ((l.rep += dt) > 0.2 && !dig) { l.rep = 0; usePointer.rep = true; usePointer(l.right); } } }
  if (held.put && (held.putT += dt) > 0.2) { const c = frontPut(), [, y] = cell(); if (c && (c[1] === (P.water ? SEA : y - 1) || need(...c))) place(...c, holding(), true); }
  if (held.dig && !dig && (held.digT += dt) > 0.1) act.dig(true);
  if (dig) { if (!HARD[world.get(dig.x, dig.y, dig.z)]) dig = null; else if ((dig.t += dt) >= dig.need) { const { x, y, z } = dig; dig = null; breakBlock(x, y, z); } }
}

/* ---------- 별조개 ---------- */
function setupShells() {
  shellObjs.forEach((s) => s.o.parent?.remove(s.o)); shellObjs = [];
  if (G.free) return;
  for (const [x, y, z] of world.shells) { const k = [x, y, z].join(); if (G.shells.includes(k)) continue; const o = R.shellMesh(); o.position.set(x + 0.5, y + 0.55, z + 0.5); shellObjs.push({ k, o }); }
}
function getShell(k) { if (G.shells.includes(k) || G.free) return; G.shells.push(k); tone([[784, 0.08], [988, 0.08], [1319, 0.16]], "sine", 0.2); toast(t("shellGot", { n: G.shells.length })); const i = shellObjs.findIndex((s) => s.k === k); if (i >= 0) { shellObjs[i].o.parent?.remove(shellObjs[i].o); shellObjs.splice(i, 1); } R.burst(P.p.x, P.p.y + 1.6, P.p.z, "#ffd257", 14, 4); hud(); }

/* ---------- 의뢰 ---------- */
const EAST = []; for (let x = 24; x <= 40; x += 4) for (let z = 24; z <= 38; z += 3) EAST.push([x, 9, z]); // 본섬 어디에서든 출발
const BELL = [53, 7, 31];
function simStorm(skipGap) { // 모래·잎은 쓸려 가고, skipGap 이 아닌 곳은 막혔다고 가정
  const v = world.v.slice(), at = (x, y, z) => id(x, y, z); let washed = [];
  for (let y = SEA + 1; y <= SEA + 2; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { const i = at(x, y, z); if ((v[i] === SAND || v[i] === LEAF) && world.base[i] === AIR) { v[i] = AIR; washed.push([x, y, z]); } }
  if (skipGap !== undefined) GAPS.forEach((g, i) => { if (i === skipGap) return; const line = i === 0 ? [26, 27, 28, 29].map((x) => [x, 50]) : i === 1 ? [44, 45, 46].map((z) => [19, z]) : [45, 46, 47].map((z) => [35, z]); for (const [x, z] of line) for (const y of [6, 7]) v[at(x, y, z)] = STONE; });
  return { ...surge({ get: (x, y, z) => (inside(x, y, z) ? v[at(x, y, z)] : AIR) }), washed };
}
function rules() { // 블록이 바뀐 뒤 한 번만
  dirtyRules = false; R.flush(world); R.showGhosts(left());
  if (G.free) { if (G.bp && !left().length) { G.built++; tone([[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.25]], "sine", 0.22); toast(t("bpDone", { n: G.bp, k: G.built })); G.ghosts.forEach(([x, y, z], i) => i % 4 === 0 && R.burst(x + 0.5, y + 1, z + 0.5, "#ffd257", 3, 4)); G.bp = null; G.ghosts = []; } }
  else { if (G.q === 2) G.linked = walkable(world, EAST, BELL); if (G.q === 4) G.leaks = [0, 1, 2].map((i) => (simStorm(i).wet.some(Boolean) ? 1 : 0)); }
  hud();
}
const lack = (m) => left().filter((g) => g[3] === m).length - have(m);
function checkGoal() {
  if (G.free || G.mode !== "play") return;
  if (G.q === 0 && !left().length) done(); else if (G.q === 1 && P.ground && P.p.y >= GOAL_Y - 0.01) done();
  else if (G.q === 2 && G.linked && P.ground && Math.hypot(P.p.x - BELL[0] - 0.5, P.p.z - BELL[2] - 0.5) < 1.9) { R.bell.swing = 0.7; tone([[1175, 0.5], [880, 0.7]], "sine", 0.25); done(); }
  else if (G.q === 3 && !left().length) { G.lit = R.crown.g.visible = true; R.setSky("night"); done(); }
}
const starsFor = (q) => (q === 4 ? Math.max(1, 3 - G.fails) : G.time <= PAR[q] ? 3 : G.time <= PAR[q] * 2 ? 2 : 1);
function done() {
  const q = G.q, s = starsFor(q), sec = Math.round(G.time); G.stars[q] = s; G.total += q === 4 ? Math.max(0, (G.fails ? RETRY : STORM) - G.time) : G.time; // 해일은 남은 시간이 거꾸로 간다
  G.mode = "card"; letGo(); hud();
  tone([[523, 0.12], [659, 0.12], [784, 0.12], [1047, 0.3]], "triangle", 0.25); for (let i = 0; i < 4; i++) R.burst(P.p.x, P.p.y + 2, P.p.z, ["#ffd257", "#f0735a", "#3fb894", "#8d7fd8"][i], 14, 7);
  if (q === 4) { G.q = 5; save(); return setTimeout(ending, 900); }
  G.q++; G.time = 0; save(); setTimeout(() => brief(q, s, sec), q === 3 ? 3600 : 900);
}
const starHtml = (n) => `<div class="stars" aria-label="${n}/3">${"★".repeat(n)}<s>${"★".repeat(3 - n)}</s></div>`;
function show(html) { $("#card").innerHTML = html; $("#cardScr").hidden = false; $("#cardScr").scrollTop = 0; $("#hud").hidden = true; $("#pauseBtn").hidden = true; layout(); }
function brief(prev, s, sec) {
  const q = t("q")[G.q]; G.mode = "card"; R.setSky(SKYQ[G.q]);
  show(`${prev !== undefined ? `<h2>${t("doneT", { t: t("q")[prev].t })}</h2>${starHtml(s)}<p class="muted">${t("took", { s: sec })}</p>` : ""}<h2>${G.q + 1}. ${q.t}</h2><div class="say"><span class="who">${q.who}</span><br>${q.say}</div><ul class="tips">${q.tips.map((x) => `<li>${x.replace("{h}", GOAL_Y)}</li>`).join("")}</ul><div class="row"><button class="primary big" id="goBtn">${t("go")}</button></div>`);
  $("#goBtn").onclick = () => { if (G.q === 4 && !G.gift) { G.gift = true; G.inv[STONE] = (G.inv[STONE] || 0) + 10; } beginQuest(); };
}
function beginQuest() {
  if (G.q === 4) { G.fails = 0; G.time = STORM; }
  G.ghosts = G.free ? [] : G.q === 0 ? world.dock : G.q === 3 ? world.tower : G.q === 4 ? WALL : []; R.setSky(G.free ? "noon" : SKYQ[Math.min(4, G.q)]); play();
}
function play() {
  G.mode = "play"; $("#cardScr").hidden = $("#startScr").hidden = true; $("#hud").hidden = $("#pauseBtn").hidden = false; document.body.classList.add("play"); $("#touch").hidden = !TOUCH; $("#help").hidden = TOUCH; $("#help").classList.remove("off"); clearTimeout(play.h); play.h = setTimeout(() => $("#help").classList.add("off"), 14000);
  R.crown.g.visible = G.lit; dirtyRules = true; hotbar(); hud(); layout(); save();
}
function callStorm() {
  if (G.mode !== "play" || G.q !== 4) return; letGo(); const r = simStorm(); G.mode = "surge"; G.surgeT = 0; G.wet = r.wet;
  for (const c of r.washed) { change(...c, AIR); } R.flush(world); R.showFlood(r.cells); if (r.washed.length) toast(t("washed", { n: r.washed.length }), 3500); else toast(t("storm"), 3000);
  noise(3, 0.3, 300); hud();
}
function stormResult() {
  if (!G.wet.some(Boolean)) { tone([[784, 0.1], [1047, 0.2]]); return done(); }
  const open = G.leaks.map((v, i) => v && t("gaps")[i]).filter(Boolean); G.fails++; G.total += 30; G.mode = "card"; tone([[330, 0.2], [247, 0.35]], "sawtooth", 0.1);
  show(`<h2>${t("failT")}</h2><p>${t("failS")}</p><p class="say">${t("leak", { g: open.join(", ") || t("gaps").join(", ") })}</p><div class="row"><button class="primary big" id="goBtn">${t("retry")}</button></div>`);
  $("#goBtn").onclick = () => { R.hideFlood(); G.time = RETRY; play(); };
}
function ending() {
  const n = G.stars.reduce((a, b) => a + b, 0), sc = n * 200 + G.shells.length * 50 + Math.max(0, 900 - Math.round(G.total)), best = store.get("best", null), nb = !best || sc > best.s;
  if (nb) store.set("best", { s: sc, n }); localStorage.removeItem("voxisland.story"); R.setSky("night");
  show(`<h2>${t("endT")}</h2><p>${t("endS")}</p><div class="score">${sc}</div>${nb ? `<p class="who">${t("newBest")}</p>` : `<p class="muted">${t("best", { s: best.s, n: best.n })}</p>`}<table class="res"><tr><td>${t("rStars")}</td><td>${n}/15</td></tr><tr><td>${t("rShell")}</td><td>${G.shells.length}/12</td></tr><tr><td>${t("rTime")}</td><td>${mmss(G.total)}</td></tr><tr><td>${t("rBlocks")}</td><td>${G.placed}</td></tr></table><div class="row"><button class="primary big" id="goBtn">${t("again")}</button><button id="keepBtn">${t("keepFree")}</button><button id="homeBtn">${t("home")}</button></div>`);
  G.mode = "end"; $("#goBtn").onclick = () => newGame(); $("#keepBtn").onclick = () => { R.hideFlood(); G.free = true; G.shells = []; setupShells(); beginQuest(); }; $("#homeBtn").onclick = title;
}
function reset(o = {}, free = false) {
  load(o); Object.assign(G, { q: o.q || 0, free, time: o.time || 0, total: o.total || 0, stars: o.stars || [], fails: o.fails || 0, inv: o.inv || {}, sel: 0, last: free ? STONE : SOIL, shells: o.shells || [], placed: o.placed || 0, ghosts: [], bp: null, built: o.built || 0, linked: false, leaks: [1, 1, 1], lit: free || !!o.lit, gift: false, wet: null });
  P.p.set(PLAZA.x + 0.5, 9.01, PLAZA.z + 0.5); P.v.set(0, 0, 0); P.yaw = P.face = -Math.PI / 2 + 0.35; P.pitch = -0.4; P.first = false; if (bodyHit()) { let y = 9; while (y < H - 3 && bodyHit()) P.p.y = ++y; }
  dig = null; R.hideFlood(); R.rebuildAll(world); R.crown.g.visible = G.lit; setupShells(); dirtyRules = true;
}
const newGame = () => { reset(); brief(); };
function title() {
  letGo(); if (G.mode === "play") save(); G.mode = "title"; $("#cardScr").hidden = $("#hud").hidden = $("#pauseBtn").hidden = true; $("#startScr").hidden = false; document.body.classList.remove("play"); reset(); G.lit = true; R.crown.g.visible = true; R.setSky("morning"); titleText(); layout();
}
function titleText() {
  const c = ["#d1835a", "#8d7fd8", "#3fb894", "#ffcf5a", "#f0735a"], b = store.get("best", null), s = store.get("story", null);
  $("#route").innerHTML = t("routes").map((r, i) => `<li><i style="background:${c[i]}"></i>${r}</li>`).join("");
  $("#howLine").textContent = t(TOUCH ? "howT" : "howK"); $("#bestLine").textContent = b ? t("best", { s: b.s, n: b.n }) : ""; $("#contBtn").hidden = !s || s.q > 4;
}
function pause() {
  if (G.mode !== "play") return; letGo(); save(); G.mode = "pause";
  show(`<h2>${t("pauseT")}</h2><p>${t("pauseS")}</p>${TOUCH ? "" : `<p class="muted">${t("help")}</p>`}<div class="row"><button class="primary big" id="goBtn">${t("resume")}</button><button id="reBtn">${t("restart")}</button><button id="homeBtn">${t("quit")}</button></div>`);
  $("#goBtn").onclick = play; $("#reBtn").onclick = () => { if (G.free) { reset({}, true); beginQuest(); } else newGame(); }; $("#homeBtn").onclick = () => { G.mode = "pause"; title(); };
}

/* ---------- 화면 표시 ---------- */
const mmss = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
function select(i) { G.sel = i; if (i) G.last = SLOTS[i]; hotbar(); }
function hotbar() {
  const el = $("#hotbar");
  if (!el.children.length) SLOTS.forEach((m, i) => { const b = document.createElement("button"); b.innerHTML = `<em>${i + 1}</em><i></i><span></span>`; if (!m) { b.className = "pick"; b.children[1].textContent = "⛏"; } else b.children[1].style.background = R.COLORS[m]; b.addEventListener("pointerdown", (e) => { e.preventDefault(); select(i); }); b.onclick = () => select(i); el.append(b); });
  [...el.children].forEach((b, i) => { const m = SLOTS[i]; b.classList.toggle("sel", i === G.sel); b.classList.toggle("none", !!m && !have(m)); b.lastChild.textContent = !m ? (innerWidth < 640 ? "" : t("pick")) : G.free ? "∞" : have(m); b.setAttribute("aria-label", m ? matName(m) : t("pick")); });
  if (G.mode === "play") hud();
}
function hud() {
  $("#quest").hidden = G.free; $("#freebar").hidden = !G.free;
  if (G.free) { $("#bpName").textContent = G.bp ? t("bpProg", { n: G.bp, a: G.ghosts.length - left().length, b: G.ghosts.length }) : t("bpNone"); return; }
  const q = t("q")[Math.min(4, G.q)], L = [], n = left().length; if (!q) return;
  const li = (a, b, ok) => L.push(`<li class="${ok ? "ok" : ""}"><span>${a}</span><b>${b}</b></li>`);
  if (G.q === 0) { const w = Math.min(n, have(WOOD)); li(t("oWood"), `${w + 6 - n}/6`, w >= n); li(t("oFill"), `${6 - n}/6`, !n); }
  if (G.q === 1) li(t("oHeight"), `${Math.floor(P.p.y + 0.01)}/${GOAL_Y}`, P.p.y >= GOAL_Y);
  if (G.q === 2) { li(t("oLink"), t(G.linked ? "oYes" : "oNo"), G.linked); li(t("oBell"), t("oNo"), false); }
  if (G.q === 3) for (const [m, k] of [[STONE, "oStone"], [GLASS, "oGlass"], [GLOW, "oGlow"]]) { const a = world.tower.filter((g) => g[3] === m).length, r = left().filter((g) => g[3] === m).length; li(t(k) + ` (${have(m)})`, `${a - r}/${a}`, !r); }
  if (G.q === 4) t("oGap").forEach((x, i) => li(x, t(G.leaks[i] ? "oNo" : "oYes"), !G.leaks[i]));
  $("#qTitle").textContent = q.t; $("#qList").innerHTML = L.join(""); $("#qShell").textContent = t("shells", { n: G.shells.length }); $("#stormBtn").hidden = G.q !== 4 || G.mode !== "play"; clock();
}
function clock() {
  $("#qTime").textContent = mmss(G.q === 4 ? Math.ceil(G.time) : G.time); $("#quest").classList.toggle("warn", G.q === 4 && G.time < 30);
  const s = starsFor(Math.min(4, G.q)); $("#qStars").textContent = G.q === 4 ? "★".repeat(s) : s === 3 ? t("starIn", { s: PAR[G.q] }) : s === 2 ? t("starIn2", { s: PAR[G.q] * 2 }) : t("star1");
}
function target() {
  if (G.free) return G.bp ? left()[0] : null; const near = (l) => l.slice().sort((a, b) => Math.hypot(a[0] - P.p.x, a[2] - P.p.z) - Math.hypot(b[0] - P.p.x, b[2] - P.p.z))[0];
  const tree = () => near(world.trees.map(([x, z]) => [x, world.hm[x + W * z] + 1, z]).filter(([x, y, z]) => [0, 1, 2].some((k) => world.get(x, y + k, z) === WOOD)));
  if (G.q === 0) return lack(WOOD) > 0 ? tree() : near(left()); if (G.q === 1) return [HILL.x, world.top(HILL.x, HILL.z) + 1, HILL.z];
  if (G.q === 2) { if (G.linked) return BELL; for (let x = 42; x < 53; x++) if (!solid(x, 5, 31)) return [x, 5, 31]; return BELL; }
  if (G.q === 3) { if (lack(GLOW) > 0) return Math.hypot(P.p.x - 16, P.p.z - 20) < 11 && P.p.z < 31 ? near(world.glow.filter((c) => world.get(...c) === GLOW)) : [16, 9, 32]; if (lack(STONE) > 0) return P.p.x < 45 ? [16, 10, 27] : near([[57, 3, 31]]); if (lack(GLASS) > 0) return near(world.glass.filter((c) => world.get(...c) === GLASS)); return near(left()); }
  if (G.q === 4) { const i = G.leaks.findIndex(Boolean); return i < 0 ? null : [GAPS[i].at[0], 7, GAPS[i].at[1]]; } return null;
}
const tv = V();
function arrow() {
  const c = G.mode === "play" && target(), el = $("#arrow"); R.marker.visible = !!c; el.hidden = !c; if (!c) return;
  R.marker.position.set(c[0] + 0.5, c[1] + 2 + Math.sin(performance.now() / 260) * 0.15, c[2] + 0.5); R.marker.rotation.y += 0.03;
  const d = Math.hypot(c[0] + 0.5 - P.p.x, c[2] + 0.5 - P.p.z); R.marker.visible = d > 3.5; tv.copy(R.marker.position).project(camera);
  const back = tv.z > 1; let x = tv.x * (back ? -1 : 1), y = tv.y * (back ? -1 : 1); const on = !back && Math.abs(x) < 0.86 && y < 0.6 && y > -0.4;
  let rot = 180; if (!on) { const a = Math.atan2(y, x), k = 1 / Math.max(Math.abs(Math.cos(a)) / 0.84, Math.abs(Math.sin(a)) / (y > 0 ? 0.3 : 0.25)); x = Math.cos(a) * k; y = Math.sin(a) * k; rot = 90 - (a * 180) / Math.PI; }
  el.style.transform = `translate(${((x + 1) / 2) * innerWidth}px,${((1 - y) / 2) * innerHeight - (on ? 34 : 0)}px)`; el.firstElementChild.style.transform = `rotate(${rot}deg)`; el.lastElementChild.textContent = Math.round(d) + "m";
}

/* ---------- 설계도 (자유 모드) ---------- */
const BP = {
  gate: () => { const b = []; for (const x of [0, 1, 5, 6]) for (let y = 0; y < 5; y++) b.push([x, y, 3, y % 2 ? STONE : WOOD]); for (let x = 0; x < 7; x++) b.push([x, 5, 3, STONE]); for (const x of [2, 4]) b.push([x, 4, 3, STONE]); b.push([3, 6, 3, GLOW], [0, 6, 3, LEAF], [6, 6, 3, LEAF]); return b; },
  heart: () => { const b = []; [".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."].forEach((r, j) => [...r].forEach((c, x) => c === "#" && b.push([x, 5 - j, 3, x === 1 && j === 1 ? GLASS : LEAF]))); return b; },
  boat: () => { const b = []; for (let x = 1; x < 6; x++) for (let z = 2; z < 5; z++) b.push([x, 0, z, WOOD]); for (let x = 0; x < 7; x++) for (const z of [2, 4]) if (x > 0 && x < 6) b.push([x, 1, z, WOOD]); b.push([0, 1, 3, WOOD], [6, 1, 3, WOOD]); for (let y = 1; y < 7; y++) b.push([3, y, 3, WOOD]); for (let y = 2; y < 6; y++) for (let x = 4; x < 4 + Math.min(3, 6 - y); x++) b.push([x, y, 3, SAND]); return b; },
  mush: () => { const b = []; for (let y = 0; y < 3; y++) for (let x = 2; x < 5; x++) for (let z = 2; z < 5; z++) if ((x !== 3 || z !== 3) && !(x === 3 && z === 2 && y < 2)) b.push([x, y, z, SAND]); for (let x = 0; x < 7; x++) for (let z = 0; z < 7; z++) if (Math.hypot(x - 3, z - 3) < 3.3) b.push([x, 3, z, LEAF]); for (let x = 1; x < 6; x++) for (let z = 1; z < 6; z++) if (Math.hypot(x - 3, z - 3) < 2.3) b.push([x, 4, z, (x + z) % 4 ? LEAF : SAND]); b.push([3, 5, 3, GLOW]); return b; },
  whale: () => { const b = []; for (let x = 0; x < 5; x++) for (let z = 2; z < 5; z++) for (let y = 0; y < 3; y++) if (!((x === 0 || x === 4) && y === 2)) b.push([x, y, z, y ? STONE : SAND]); b.push([5, 1, 3, STONE], [6, 2, 3, STONE], [6, 3, 2, STONE], [6, 3, 4, STONE], [2, 3, 3, GLASS], [2, 4, 3, GLASS], [1, 5, 3, GLASS], [3, 5, 3, GLASS]); return b; },
};
function useBlueprint(name, list) {
  const seen = new Set(), ox = PLAZA.x - 3, oz = PLAZA.z - 3, g = [];
  for (const [x, y, z, m] of list) { if (![x, y, z].every((v) => Number.isInteger(v) && v >= 0 && v < 7) || !SLOTS.slice(1).includes(m)) continue; const k = x + "," + y + "," + z; if (seen.has(k) || g.length >= 160) continue; seen.add(k); g.push([ox + x, 9 + y, oz + z, m]); }
  if (g.length < 5) throw new Error(t("bpBad"));
  for (let x = ox - 1; x < ox + 8; x++) for (let z = oz - 1; z < oz + 8; z++) { for (let y = 9; y < 17; y++) if (solid(x, y, z)) change(x, y, z, AIR); if (!solid(x, 8, z)) change(x, 8, z, TURF); }
  G.ghosts = g; G.bp = name; P.p.set(PLAZA.x + 0.5, 9.01, PLAZA.z + 6.5); P.yaw = P.face = 0; dirtyRules = true; if (!G.sel) select(3); $("#bpDlg").close();
}
$("#bpBtn").onclick = () => {
  letGo(); $("#bpList").innerHTML = ["gate", "heart", "boat"].map((k) => `<button data-bp="${k}">${t("bp")[k]}</button>`).join("");
  $$("[data-bp]").forEach((b) => (b.onclick = () => useBlueprint(t("bp")[b.dataset.bp], BP[b.dataset.bp]()))); $("#bpNote").textContent = t(DEMO ? "bpNoteDemo" : S.key ? "bpNoteOn" : "bpNoteKey"); $("#bpDlg").showModal();
};
$("#bpClose").onclick = () => $("#bpDlg").close();
$("#bpGo").onclick = async () => {
  if (DEMO) { const k = G.demoK === "whale" ? "mush" : "whale"; G.demoK = k; return useBlueprint(`${t("bp")[k]} (${t("bpSample")})`, BP[k]()); }
  if (!S.key) { $("#bpDlg").close(); toast(t("needKey")); return $("#keyBtn").click(); }
  const b = $("#bpGo"), want = $("#bpIn").value.trim() || (S.lang === "ko" ? "작은 고래" : "a small whale"); b.disabled = true; $("#bpNote").textContent = t("bpWait");
  try {
    const names = { soil: SOIL, sand: SAND, stone: STONE, wood: WOOD, leaf: LEAF, glass: GLASS, glow: GLOW };
    const r = await gemini(`Design a small voxel model of: "${want}". Grid is 7x7x7, integer coordinates 0..6, y is up, y=0 is the ground layer. Use 20 to 110 blocks, recognisable silhouette, connected, standing on the ground. Materials and looks: soil=coral orange, sand=cream, stone=lavender, wood=brown, leaf=pink/orange, glass=aqua translucent, glow=glowing yellow (max 4). Give a short name in ${langName()}.`,
      { type: "OBJECT", properties: { name: { type: "STRING" }, blocks: { type: "ARRAY", items: { type: "OBJECT", properties: { x: { type: "INTEGER" }, y: { type: "INTEGER" }, z: { type: "INTEGER" }, m: { type: "STRING", enum: Object.keys(names) } }, required: ["x", "y", "z", "m"] } } }, required: ["name", "blocks"] });
    useBlueprint(String(r.name || want).slice(0, 24), r.blocks.map((c) => [c.x, c.y, c.z, names[c.m]]));
  } catch (e) { $("#bpNote").textContent = t("fail") + ": " + e.message; }
  b.disabled = false;
};
$("#skyBtn").onclick = () => R.setSky(R.SKIES[(R.SKIES.indexOf(R.setSky.name_) + 1) % R.SKIES.length]);

/* ---------- 카메라·매 프레임 ---------- */
let pr = Math.min(devicePixelRatio || 1, 1.75), slow = 0, last = performance.now(), camD = 6.5, tuneT = 0, pentaT = 0;
function layout() {
  const w = innerWidth, h = innerHeight; R.resize(w, h, pr);
  if (G.mode === "title") { if (w > 900) camera.setViewOffset(w, h, -w * 0.17, 0, w, h); else camera.setViewOffset(w, h, 0, h * 0.24, w, h); } else camera.clearViewOffset();
}
addEventListener("resize", layout);
let camLift = 0;
function cam(dt) {
  R.leafCut.value = 0;
  if (G.mode === "title") { const a = performance.now() / 16000 + 0.6; camera.position.set(36 + Math.cos(a) * 34, 25, 32 + Math.sin(a) * 36); camera.lookAt(37, 7, 32); return; }
  if (G.mode === "surge") { const a = 0.9 + G.surgeT * 0.05; camera.position.set(27 + Math.sin(a) * 15, 20, 46 + Math.cos(a) * 15); camera.lookAt(28, 6, 45); return; }
  if (G.mode === "end" || (G.mode === "card" && G.q === 4 && G.lit && G.time === 0)) { const a = performance.now() / 14000; camera.position.set(ISLET.x + Math.cos(a) * 17, 17, ISLET.z + Math.sin(a) * 17); camera.lookAt(ISLET.x, 9, ISLET.z); return; }
  const tg = V(P.p.x, P.p.y + 1.45 - P.step, P.p.z), cp = Math.cos(P.pitch), f = V(-Math.sin(P.yaw) * cp, Math.sin(P.pitch), -Math.cos(P.yaw) * cp);
  if (P.first) { camera.position.copy(tg); camera.lookAt(tg.clone().add(f)); return; }
  tg.y += 0.35; const max = innerWidth < innerHeight ? 7.6 : 6.6;
  const dir = (p) => f.set(-Math.sin(P.yaw) * Math.cos(p), Math.sin(p), -Math.cos(P.yaw) * Math.cos(p));
  const room = (p) => { dir(p); let d = 0; for (; d < max; d += 0.15) { const x = tg.x - f.x * (d + 0.35), y = tg.y - f.y * (d + 0.35), z = tg.z - f.z * (d + 0.35), b = world.get(Math.floor(x), Math.floor(y), Math.floor(z)); if (b !== AIR && b !== LEAF) break; } return d; };
  // 등 뒤가 막혀 화면이 벽으로 가득 차면 카메라를 위로 들어 내려다본다
  let lift = 0; if (room(P.pitch) < 2.8) { let best = room(P.pitch) + 0.5; for (const l of [0.3, 0.6, 0.9]) { const q = Math.max(-1.42, P.pitch - l), r = room(q); if (r > best) { best = r; lift = P.pitch - q; } if (r >= 3.4) break; } }
  camLift += (lift - camLift) * Math.min(1, dt * 7); const d = room(P.pitch - camLift);
  camD = d < camD ? d : camD + (d - camD) * Math.min(1, dt * 5); camera.position.copy(tg).addScaledVector(f, -camD); camera.lookAt(tg); R.leafCut.value = camD - 0.6;
}
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000, dt = Math.min(0.1, Math.max(0, raw)); last = now;
  if (raw < 0.5) { slow = slow * 0.97 + raw * 0.03; if (slow > 0.034 && pr > 0.8 && now > 4000) { pr = Math.max(0.75, pr * 0.8); slow = 0.016; layout(); } }
  if (G.mode === "play") {
    if (!$("dialog[open]")) {
      G.time += G.q === 4 && !G.free ? -dt : dt; for (let r = dt; r > 0; r -= 1 / 60) physics(Math.min(r, 1 / 60)); hands(dt); if (dirtyRules) rules();
      for (const s of [...shellObjs]) { s.o.rotation.y += dt * 2; if (s.o.position.distanceTo(tv.set(P.p.x, P.p.y + 0.7, P.p.z)) < 1.1) getShell(s.k); }
      if (!G.free && Math.floor(G.time) !== clock.s) { clock.s = Math.floor(G.time); clock(); if (clock.s % 10 === 0) save(); } if (G.q === 1 && !G.free && Math.floor(P.p.y + 0.01) !== hud.y) { hud.y = Math.floor(P.p.y + 0.01); hud(); }
      checkGoal(); if (G.mode === "play" && !G.free && G.q === 4 && G.time <= 0) callStorm();
    }
  } else if (G.mode === "surge") { G.surgeT += dt; R.raiseFlood(clamp(G.surgeT / 3.5, 0, 1), now / 1000); if (G.surgeT > 6) stormResult(); }
  if (G.mode !== "play" && dirtyRules) { R.flush(world); if (G.mode === "title") R.showGhosts([]); dirtyRules = G.mode === "title" ? false : dirtyRules; }
  // 등지기
  const k = R.keeper, m = Math.min(1, Math.hypot(P.v.x, P.v.z) / 4), sw = Math.sin(P.walk) * 0.75 * m, busy = dig ? Math.sin(now / 45) * 0.7 - 1.1 : 0; k.g.visible = !P.first && (G.mode !== "play" || camD > 1.1); k.g.position.set(P.p.x, P.p.y - P.step + Math.abs(Math.cos(P.walk)) * 0.05 * m, P.p.z); k.g.rotation.y = P.face; k.legs[0].rotation.x = sw; k.legs[1].rotation.x = -sw; k.arms[0].rotation.x = -sw; k.arms[1].rotation.x = dig ? busy : sw; k.head.rotation.z = Math.sin(now / 700) * 0.05;
  R.lamp.position.set(P.p.x, P.p.y + 1.9, P.p.z);
  const nq = [[world.px - 1, world.pz - 2], [19, 29], [41, 29], [54, 33], [27, 41]]; R.npcs.forEach((n, i) => { const [x, z] = nq[i], y = world.top(x, z) + 1; n.position.set(x + 0.5, y + Math.abs(Math.sin(now / 420 + i)) * 0.07, z + 0.5); n.rotation.y = Math.atan2(n.position.x - P.p.x, n.position.z - P.p.z); });
  R.bell.g.position.set(BELL[0] + 0.5, 7, BELL[2] + 0.5);
  cam(dt); arrow();
  // 조준 표시
  let sel = null, put = null; if (G.mode === "play") { if (dig) sel = [dig.x, dig.y, dig.z]; else if (lastInput === "mouse" && ptr.on && !P.dragging) { const h = pick(ptr.x, ptr.y, SLOTS[G.sel]); if (h) { if (G.sel) put = h.put; else sel = h.cell; } } if (lastInput === "touch" && !put && holding()) put = frontPut(); }
  R.selBox.visible = !!sel; if (sel) R.selBox.position.set(sel[0] + 0.5, sel[1] + 0.5, sel[2] + 0.5); R.putBox.visible = !!put; if (put) R.putBox.position.set(put[0] + 0.5, put[1] + 0.5, put[2] + 0.5);
  R.crack.visible = !!dig; if (dig) { R.crack.position.set(dig.x + 0.5, dig.y + 0.5, dig.z + 0.5); R.crack.material.opacity = 0.35 * Math.min(1, dig.t / dig.need); }
  // 느린 오음계 배경음
  if (G.mode !== "title" && now > pentaT && S.sound) { if (pentaT) { const n = [262, 294, 330, 392, 440, 523]; tone([[n[Math.floor(Math.random() * 6)], 0.5], [n[Math.floor(Math.random() * 6)] * 1.5, 0.7]], "sine", G.q === 4 && !G.free ? 0.02 : 0.045); } pentaT = now + 2200 + Math.random() * 2600; }
  R.updateScene(dt, G.mode === "title" ? V(34, 8, 32) : G.mode === "surge" ? V(27, 6, 45) : P.p, !G.free && G.q === 4 && G.mode !== "end" && G.mode !== "title"); R.renderer.render(R.scene, camera);
}

/* ---------- 시작 ---------- */
setupChrome({ onLang() { titleText(); $("#hotbar").innerHTML = ""; hotbar(); hud(); } });
$("#startBtn").onclick = newGame; $("#freeBtn").onclick = () => { reset(store.get("free", {}), true); beginQuest(); };
$("#contBtn").onclick = () => { const o = store.get("story", null); if (!o) return newGame(); reset(o); if (G.q === 4) { G.gift = true; brief(); } else beginQuest(); };
$("#pauseBtn").onclick = pause; $("#stormBtn").onclick = callStorm;
R.paintSea(world); title(); layout(); requestAnimationFrame(frame);
window.__vox = { G, P, renderer: R.renderer, get world() { return world; }, SLOTS, place, change, project(x, y, z) { const v = V(x, y, z).project(camera); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight, v.z]; }, target, frontPut, frontDig, left, pick };
