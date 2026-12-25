// 「미니하프 연주하기」의 첫 화면인 3D 운지표. 배우기(3D 손 시범), 직접 연주, 퀴즈, 인쇄가 모두 여기 있다. 손은 스스로 시간을 세지 않고 소리 시계(AudioContext)를 따른다.
// 하프 셋(15·19·21음)은 줄 간격과 울림판 선이 같아서 손의 움직임(data/motion.json)을 함께 쓰고, 줄과 손 높이 표(data/harps.json)와 모델만 다르다.
import * as THREE from "./vendor/three.module.min.js";
import { GLTFLoader } from "./vendor/GLTFLoader.js";
import { MeshoptDecoder } from "./vendor/meshopt_decoder.module.js";
import { OrbitControls } from "./vendor/OrbitControls.js";
import { PlayHand, twin } from "./js/hand.js";
import { CH, Motion, PUSH, TOUCH } from "./js/motion.js";
import { longName, noteOfKey, octave, shortcut } from "./js/keys.js";
import { chartPage, nowPage, preview } from "./js/print.js";
import { Quiz } from "./js/quiz.js";
import { canBoth, makePlan, Show, slope } from "./js/score.js";
import { softShadows, studio } from "./js/skin.js";
import { Sound } from "./js/sound.js";
import { GOLD, Strings } from "./js/strings.js";
import { MARKUP } from "./markup.js";

let root = null; const $ = (id) => root.querySelector("#" + id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (t) => t * t * (3 - 2 * t), smooth = (t) => { t = clamp(t, 0, 1); return t * t * t * (10 - 15 * t + 6 * t * t); };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

const MODES = { right: "오른손", left: "왼손", turn: "양손 번갈아", both: "양손 함께" }, HAND = { R: "오른손", L: "왼손" }, WAYS = { up: "올라가기", down: "내려가기", round: "오르내리기" };
const TEMPO = { slow: ["느리게", 44], mid: ["보통", 66], fast: ["빠르게", 96] }, STILL = 66;
const TABS = { learn: "배우기", play: "직접 연주", quiz: "퀴즈" }, KEEP = "miniharp-harp"; // KEEP: 마지막에 고른 하프를 적어 두는 이름
const ready4 = () => { // 자주 쓰는 계이름. 도(C4)에서 시작하고, 두 옥타브는 들어갈 때만 있다
  const c = D.strings.findIndex((q) => q.note === "C4"), end = D.strings.length - 1, two = c + 14 <= end ? c : c >= 7 && c + 7 <= end ? c - 7 : -1;
  return [[c, c + 3, "도~파"], [c, c + 4, "도~솔"], [c, c + 7, "한 옥타브"], ...(two < 0 ? [] : [[two, two + 14, "두 옥타브"]]), [0, end, "줄 전체"]];
};
const count = (n) => (n === 20 ? "스무" : ["", "열", "스물", "서른", "마흔"][Math.floor(n / 10)] + ["", "한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉"][n % 10]);
const LINK = { // 묶음을 잇는 동작: 단추의 그림, 이름, 읽어 줄 말
  under: ["M3 7v3.6a7.2 7.2 0 0 0 14.4 0V7M13.2 10.8l4.2-4.4 4.2 4.4", "넘기기", "엄지 아래로 넘기기 보기"],
  over: ["M3 17v-3.6a7.2 7.2 0 0 1 14.4 0V17M13.2 13.2l4.2 4.4 4.2-4.4", "넘기기", "엄지를 위로 넘기기 보기"],
  again: ["M6 19h7.5a5 5 0 0 0 0-10H4.5M8.6 4.6L4.2 9l4.4 4.4", "다시 놓기", "돌아서며 다시 놓기 보기"],
};
const s = { harp: "19", tab: "learn", mode: "right", way: "round", a: 4, b: 11, tempo: "mid", slow: false, view: "front", tags: true, tau: 0 };
let book, moves, D, M, S, snd, harp, hands = {}, scene, camera, controls, renderer, key, plan, still, perf = null, fly = null, dirty = true, tags = [], names = [], lead = "R", frozen = false, host = null, active = false, ready = false, raf = 0, quiz, mark = -1, veil = false;
const free = new Map(); // 사람이 누른 줄의 울림. mark: 퀴즈에서 빛나는 줄, veil: 퀴즈에서 이름표를 가림

// ---------------------------------------------------------------- 손자리: 묶음의 자리 i가 기준(도 C4)에서 옮겨 간 거리(mm)
const rise = (i) => { const k = Math.floor(i), at = (q) => D.rise[clamp(q, -3, D.top) + 3]; return at(k) + (at(k + 1) - at(k)) * (i - k); };
const level = (h, i) => (plan.line ? plan.line[h] + D.under.step * i : rise(i)), spot = (i, h) => ({ x: (i - D.base) * D.spacing, y: level(h, i) }); // 넘기며 오르내릴 때는 곧은 선을 따라 옮겨 간다
function duck({ seg, x, i0, i1, a }) { // 높은 줄에서 오른손이 줄을 떠나고 돌아올 때, 하프의 목에 닿지 않게 조금 낮추고 더 물러나는 거리(mm)
  const mix = (f) => f(i0) + (f(i1) - f(i0)) * a, y = mix((i) => D.duckY[i + 2] || 0), z = mix((i) => D.duckZ[i + 2] || 0), over = plan.way === "up" ? 0 : mix((i) => Math.max(0, level("R", i) - D.down.safe[i + 2])); // over: 내려온 손은 정한 높이보다 높이 있을 수 있다. 그만큼 낮춘다
  if (seg === "close4" || seg.startsWith("dend")) return [-(D.duckY[i0 + 2] || 0) * smooth(x / 0.08), 0];
  return seg.startsWith("raise") ? [-y - over * smooth(x / 0.3), -z * smooth(x / 0.3)] : /^d?place/.test(seg) ? [-(y + over) * (1 - smooth((x - 0.55) / 0.3)), -z * (1 - smooth((x - 0.12) / 0.42))] : [0, 0];
}

// ---------------------------------------------------------------- 시계. 재생 중에는 일정의 시간 v가 소리 시계를 따라간다
const clock = () => (snd?.ctx?.state === "running" ? snd.now : performance.now() / 1000), heard = () => clock() - (snd?.ctx?.state === "running" ? snd.lag : 0);
class Run { // v0에서 시작해 k배 느리게 간다. t0 전에는 v0에 머문다(손이 시작 자세로 가는 동안)
  constructor(show, v0, t0, loop, end = Infinity) { this.show = show; this.v0 = v0; this.t0 = t0; this.k = s.slow ? 4 : 1; this.loop = loop; this.end = end; this.from = v0; this.next = {}; for (const h in show.plan.hands) this.next[h] = [0, 0]; }
  v(t) { return Math.min(this.end, this.v0 + Math.max(0, t - this.t0) / this.k); }
  real(v) { return this.t0 + (v - this.v0) * this.k; }
  feed(now) { // 앞으로 0.35초 안에 날 소리를 미리 건다
    for (const h in this.next) for (;;) {
      const [m, j] = this.next[h], q = this.show.part(h, m); if (!q) break; const w = q.hit[j], at = this.real(w); if (at > now + 0.35 || w > this.end) break; this.next[h] = j + 1 < q.hit.length ? [m, j + 1] : [m + 1, 0];
      if (w < this.from || at < now - 0.2) continue; const n = q.g.notes[j], e = this.loop ? this.show.stop(n, w) : Infinity; snd.play(D.strings[n].note, at, e < Infinity ? this.real(e) : 0);
    }
  }
}

// ---------------------------------------------------------------- 불러오기. 하프와 움직임 자료를 먼저 받아 화면을 열고, 손은 뒤이어 붙인다
const SIZE = { harp15: 811528, harp19: 1253676, harp21: 1058984, hand: 3241116 }, files = {}; // 모델 파일의 크기(받는 동안 보여 줄 막대에 쓴다)
async function get(path, total, seen) {
  const r = await fetch(new URL(path, import.meta.url)); if (!r.ok) throw new Error(path + " " + r.status); if (!total) return r.json();
  const parts = [], rd = r.body.getReader(); let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; seen?.(Math.min(1, got / total)); }
  return new Blob(parts).text();
}
let loader;
function model(name, seen) { // 한 번 받은 모델은 다시 받지 않는다. 받다가 끊기면 다음에 다시 받는다
  if (!loader) { loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); loader.register((p) => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: "img" }; }); }
  return (files[name] ??= get(`./data/${name}.glb.txt`, SIZE[name], seen).then((text) => loader.parseAsync(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer, "")).catch((e) => { delete files[name]; throw e; }));
}
function cover(text, ...more) { // 3D 자리를 덮는 안내. text가 없으면 걷는다
  const box = $("wait"); box.hidden = !text; if (!text) return; const line = el("div"); line.append(el("i")); box.replaceChildren(el("span", "", text), ...(more.length ? more : [line]));
}
const fill = (k) => { const i = $("wait").querySelector("i"); if (i) i.style.width = clamp(k * 100, 3, 98) + "%"; };
function sorry(text) { // 3D를 열 수 없을 때. 15음과 21음은 2D 화면이 남아 있다
  const pair = el("p", "v3-pair"); for (const id of ["15", "21"]) { const b = el("button", "v3-pill", `${id}음 2D로 연주`); b.type = "button"; b.onclick = () => host.flat(id); pair.append(b); } cover(text, pair);
}
async function boot() {
  if (!document.createElement("canvas").getContext("webgl2")) throw new Error("이 브라우저에서는 3D 화면을 열 수 없습니다. 크롬, 사파리, 엣지의 최신 버전에서 열어 주세요.");
  const first = model("harp" + s.harp, fill); first.catch(() => {}); [book, moves] = await Promise.all([get("./data/harps.json"), get("./data/motion.json")]); M = new Motion(moves);
  const every = Object.fromEntries(Object.values(book.harps).flatMap((h) => h.strings.map((q) => [q.note, q]))); snd = new Sound(Object.values(every), host.context); snd.setVolume(host.volume());
  dress(); wear(); const gltf = await first; theatre(); putHarp(gltf); ready = true; cover(""); root.classList.add("ready"); pose(); if (active) raf = requestAnimationFrame(loop);
  voices(); setTimeout(() => voices(Object.keys(every)), 1500); getHands(); if (wish) setHarp(wish);
}
async function getHands() {
  const say = $("late"); say.hidden = false; say.textContent = "3D 손을 불러오는 중입니다";
  try { const [gltf, spec] = await Promise.all([model("hand", (k) => { say.textContent = `3D 손을 불러오는 중입니다 ${Math.round(k * 100)}%`; }), get("./data/master_hand_spec.json")]); putHands(gltf, spec); say.hidden = true; }
  catch (e) { console.error(e); const b = el("button", "v3-pill", "다시 시도"); b.type = "button"; b.onclick = getHands; say.replaceChildren(el("span", "", "3D 손을 불러오지 못했습니다."), b); }
}
function voices(all) { return window.OfflineAudioContext && plan ? snd.load(all ?? [...new Set(Object.values(plan.hands).flatMap((l) => l.flatMap((g) => g.notes.map((n) => D.strings[n].note))))]).catch(() => {}) : Promise.resolve(); }

// ---------------------------------------------------------------- 하프 고르기
function dress() { // 고른 하프의 자료: 움직임은 셋이 함께 쓰고, 줄과 손 높이의 표만 하프의 것이다
  const h = book.harps[s.harp]; D = { ...moves, ...h, top: h.strings.length - 4, wire: book.wire, under: { ...moves.under, low: h.low, high: h.high, first: h.first }, down: { ...moves.down, safe: h.safe } };
}
function wear() { // 단추와 이름표를 고른 하프에 맞춘다
  const list = D.strings, span = `${list[0].note}~${list.at(-1).note}`; $("harp").querySelector("b").textContent = s.harp + "음"; $("harp").setAttribute("aria-label", `하프 고르기, 지금 ${s.harp}음 ${span}`); for (const b of root.querySelectorAll("[data-harp]")) b.setAttribute("aria-pressed", b.dataset.harp === s.harp);
  $("flat").hidden = s.harp === "19"; $("p-chart").textContent = `${s.harp}음 전체 운지표`; $("p-now").textContent = "지금 음의 손 모양"; for (const e of names) e.remove(); names = list.map((st) => tag("nm " + st.color, st.sol)); $("ready").replaceChildren(); row("ready", ready4().map(([a, b, name]) => [a + "-" + b, name]), (v) => choose(...v.split("-").map(Number)));
  rail(); pad(); const [a, b] = ready4()[2]; choose(a, b, true);
}
let wearing = 0, wish = ""; // wish: 첫 하프를 불러오는 동안 고른 하프
async function setHarp(id) {
  sheet(""); if (!ready) { wish = id; return; } if (id === s.harp) return; halt(true); const my = ++wearing, was = s.tab; cover(`${id}음 하프를 불러오는 중입니다`);
  let gltf; try { gltf = await model("harp" + id, fill); } catch (e) { console.error(e); if (my === wearing) { const b = el("button", "v3-pill", "닫기"); b.type = "button"; b.onclick = () => cover(""); cover("하프를 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 골라 주세요.", b); } return; }
  if (my !== wearing) return; free.clear(); if (was === "quiz") { quiz.close(); release(false); } s.harp = id; try { localStorage.setItem(KEEP, id); } catch { /* 저장할 수 없는 화면 */ } dress(); putHarp(gltf); wear(); cover(""); pose(); if (s.tab === "quiz") quiz.open(); voices();
}

// ---------------------------------------------------------------- 무대
function theatre() {
  renderer = new THREE.WebGLRenderer({ canvas: $("view"), antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0, 0); renderer.toneMapping = THREE.NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.BasicShadowMap; renderer.shadowMap.autoUpdate = false;
  scene = new THREE.Scene(); scene.environment = studio(renderer); scene.environmentIntensity = 0.88;
  key = new THREE.DirectionalLight(0xfffaf4, 2.2); key.castShadow = true; key.shadow.mapSize.setScalar(2048); key.shadow.bias = -0.0006; const rim = new THREE.DirectionalLight(0xdfe8ff, 0.8); rim.position.set(0.7, 0.5, -0.9); scene.add(key, key.target, rim);
  camera = new THREE.PerspectiveCamera(16, 1, 0.05, 12); controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !calm; controls.dampingFactor = 0.12; controls.minDistance = 0.25; controls.maxDistance = 6; controls.zoomToCursor = true; controls.addEventListener("change", () => { dirty = true; }); controls.addEventListener("start", () => { fly = null; s.view = ""; press("views", ""); });
  for (const h of ["R", "L"]) for (let i = 0; i < 4; i++) { tags.push({ e: tag("num", D.digits[i].n), h, i }); tags.push({ e: tag("str", ""), h, i, str: true }); }
  new ResizeObserver(resize).observe($("stage")); renderer.domElement.addEventListener("webglcontextlost", (e) => e.preventDefault()); renderer.domElement.addEventListener("webglcontextrestored", () => { scene.environment = studio(renderer); dirty = true; });
  listen(renderer.domElement);
  window.MiniHarp3D = { s, M, THREE, focus, free, seek, look, choose, mode, way, stop, shot, tab, setHarp, pluck, quiz, picture, Run, Show, makePlan, get D() { return D; }, get S() { return S; }, get snd() { return snd; }, get camera() { return camera; }, get controls() { return controls; }, get renderer() { return renderer; }, get scene() { return scene; }, get hands() { return hands; }, get names() { return names; }, get plan() { return plan; }, get still() { return still; }, get perf() { return perf; }, set perf(p) { perf = p; }, still_(v, show) { paint(v, 1, show); draw(); }, freeze() { frozen = true; } };
}
function putHarp(gltf) { // 하프 모델과 그 하프의 줄을 무대에 세운다
  if (harp) { scene.remove(harp, S.group); S.dispose(); } const fresh = !gltf.harp; harp = gltf.harp ??= gltf.scene.getObjectByName("MiniHarp");
  if (fresh) harp.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; softShadows(o.material); for (const t of [o.material.map, o.material.normalMap, o.material.roughnessMap]) if (t) t.anisotropy = 8; } });
  S = new Strings(D.strings); scene.add(harp, S.group); dirty = true;
}
function putHands(gltf, spec) {
  const src = gltf.scene.getObjectByName("RightHand"), second = twin(src); hands = { R: new PlayHand(src, spec, "R", D.limb), L: new PlayHand(second, spec, "L", D.limb) };
  for (const h of Object.values(hands)) { h.out = new Float32Array(CH); h.off = { x: 0, y: 0, z: 0 }; h.group.visible = false; scene.add(h.group); }
  if (s.tab === "learn" && !perf) { paint(s.tau, 1); aim(true); if (s.view) look(s.view, true); read(s.tau); } if (asked) quizApi.hand(asked, false); for (const b of root.querySelectorAll("[data-print]")) b.disabled = false; dirty = true;
}
function tag(cls, text) { const e = el("span", cls, text); e.hidden = true; $("tags").append(e); return e; }
function pose() { // 탭에 맞는 3D. 배우기는 손과 고른 계이름, 직접 연주와 퀴즈는 손 없이 줄
  if (!renderer) return; controls.enabled = s.tab === "learn"; mark = -1; for (const h of Object.values(hands)) h.from = null;
  if (s.tab === "learn") { cast = true; veil = false; for (const o of Object.values(S.of)) o.heatNow = undefined; paint(s.tau, 1); aim(true); seen = ""; read(s.tau); s.view = seat; } else { cast = false; bare(); s.view = "bench"; } resize(); dirty = true;
}
let cast = true, seat = "front"; // cast: 손을 보일지, seat: 배우기에서 마지막에 고른 보는 쪽
function bare() { for (const h of Object.values(hands)) { h.group.visible = false; h.from = null; } S.rest(); S.settle(); renderer.shadowMap.needsUpdate = true; dirty = true; } // 손을 치우고 줄을 가만히 둔다
let dpr = Math.min(devicePixelRatio || 1, 2); // 배우기에서는 아래쪽 단추 줄에 손끝이 가리지 않게 그림을 20px 위로 올려 그린다
function resize() { const { clientWidth: w, clientHeight: h } = $("stage"); if (!w || !h || !renderer) return; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); camera.aspect = w / h; camera.setViewOffset(w, h, 0, s.tab === "learn" ? 20 : 0, w, h); dirty = true; if (s.view) look(s.view, true); }

// ---------------------------------------------------------------- 한 장면 그리기
const BUSY = ["pull", "close", "hold", "cross", "over"]; // 뜯는 음의 줄과 번호를 붉게 하는 동작
const along = (a, u) => { const p = clamp(u, 0, 1) * (a.length - 1), k = Math.min(Math.floor(p), a.length - 2); return a[k] + (a[k + 1] - a[k]) * (p - k); };
function paint(v, dt, show = perf ? perf.show : still, real = heard()) {
  S.rest(); const mine = show.plan.hands, k = perf ? perf.k : 1, hot = {}, near = {}, rings = perf ? show.rings(v) : {};
  for (const [id, h] of Object.entries(hands)) {
    const on = cast && !!mine[id]; if (h.group.visible !== on) { h.group.visible = on; h.from = null; } if (!on) continue;
    const at = show.hand(id, v), x = M.pose(at, h.out), p = spot(at.i0, id), q = spot(at.i1, id); let ox = p.x + (q.x - p.x) * at.a, oy = p.y + (q.y - p.y) * at.a, oz = 0; const b = h.from; h.at = at; if (id === "R") { const [y, z] = duck(at); oy += y; oz = z; }
    if (b) { // 다른 자세에서 이어 간다. 자리가 바뀌거나 손가락이 다시 줄에 들어가야 하면 줄 뒤로 물러났다가 들어간다
      const a = clamp((real - b.t) / b.len, 0, 1); if (a >= 1) h.from = null;
      else {
        const e = b.hop ? smooth((a - 0.28) / 0.44) : ease(a); for (let c = 0; c < PUSH; c++) x[c] = b.was[c] + (x[c] - b.was[c]) * e; ox = b.off.x + (ox - b.off.x) * e; oy = b.off.y + (oy - b.off.y) * e; oz = b.off.z + (oz - b.off.z) * e;
        if (b.hop) { x[5] -= 26 * (smooth(a / 0.3) - smooth((a - 0.7) / 0.3)); const u = a < 0.12 ? 1 - a / 0.12 : a > 0.88 ? (a - 0.88) / 0.12 : 0; for (let c = PUSH; c < TOUCH; c++) x[c] = (a < 0.5 ? b.was[c] : x[c]) * u; } else for (let c = PUSH; c < CH; c++) x[c] = b.was[c] + (x[c] - b.was[c]) * e;
      }
    }
    h.put(x, ox, oy, oz); h.off = { x: ox, y: oy, z: oz }; const z = id === "L" ? -1 : 1, g = at.q.g, done = at.act === "raise";
    if (!done) for (const [f, n, r] of show.touching(at)) {
      const st = D.strings[n]; if (!st) continue; let dx = x[PUSH + f * 2], dz = x[PUSH + 1 + f * 2]; const far = Math.hypot(dx, dz); if (far <= 0.01) continue;
      dx -= (f < 3 ? 1 : -1) * (D.wire[r - D.base + 1] - st.r) * clamp(far / 0.4, 0, 1); S.pull(st.note, x[TOUCH + f] + oy, dx, dz * z); near[n] = -1;
    }
    if (g.notes[at.j] !== undefined && BUSY.includes(at.act)) hot[D.strings[g.notes[at.j]].note] = 1;
    // 새로 놓인 손끝 바로 옆에서 떨리는 줄은 그 틈 안에서만 떨린다. 올라갈 때 엄지가 방금 놓은 줄 옆에는 넘긴 손끝이, 내려갈 때 방금 뜯은 가장 낮은 줄 옆에는 넘긴 엄지가 있다
    if (at.seg.startsWith("turn")) near[g.s - 1] ??= along(D.under.gap[g.r], at.x / M.seg[at.seg].dur);
    else if (at.seg.startsWith("back")) near[at.i1 + 4] ??= along(D.down.gap[at.seg.slice(4)], at.x / M.seg[at.seg].dur);
    else if (!done && !at.old && (at.act !== "shift" || at.a >= 1)) { near[g.s - 1] ??= D.below[g.r - 1]; if (g.dir < 0 && (at.seg === "dpull1" || at.act === "hold")) near[g.i + 4] ??= D.down.above; }
  }
  for (const n in rings) {
    if (near[n] < 0) continue; const o = rings[n], st = D.strings[n], age = o.age * k, amp = (2.3 * Math.exp(-age / 0.1) + (o.q.g.dir > 0 ? D.room[o.f] : D.down.room) * Math.exp(-age / (0.62 * Math.sqrt(262 / st.hz)))) * (o.damp > 0 ? Math.exp((-o.damp * k) / 0.03) : 1); S.ring(st.note, Math.min(amp, near[n] ?? 9), Math.exp(-age / 0.13));
  }
  for (const [n, o] of Object.entries(S.of)) { const to = hot[n] || 0, a = o.heatNow ?? 0; o.heatNow = to > a ? Math.min(to, a + dt * 9) : Math.max(to, a - dt * 5); S.heat(o, o.heatNow); }
  S.settle(); renderer.shadowMap.needsUpdate = true;
}

// ---------------------------------------------------------------- 보는 쪽: 방향, 보는 곳(m), 화면에 담을 크기(m). 손자리가 옮겨 가면 따라간다. 왼손만 볼 때는 앞뒤를 뒤집는다
const VIEWS = {
  front: { name: "맞은편", one: [[0, 0.03, 1], [0.112, 0.372, -0.02], [0.25, 0.22]], two: [[-0.92, 0.44, 0.48], [0.101, 0.3525, 0], [0.33, 0.32]] },
  player: { name: "연주자 눈", one: [[0.62, 0.68, 0.40], [0.100, 0.362, -0.03], [0.26, 0.23]], two: [[0.70, 0.90, 0.52], [0.101, 0.3425, 0], [0.38, 0.34]] },
  tip: { name: "손끝", one: [[-0.42, 0.30, 0.86], [0.083, 0.357, 0], [0.146, 0.152]], two: [[-0.88, 0.60, 0.38], [0.076, 0.3555, 0], [0.22, 0.25]] },
  whole: { name: "전체" }, // 하프마다 크기가 다르다(whole)
};
const focus = { x: 0, y: 0, to: 0, on: true }, SLACK = 18; // 손이 이만큼(mm) 벗어나면 화면이 따라간다
const middle = () => { const v = Object.values(hands).filter((h) => h.group.visible); return v.reduce((a, h) => a + h.off.x, 0) / (v.length || 1); };
const high = (x) => { const v = Object.entries(hands).filter(([, h]) => h.group.visible), m = middle(); return v.length ? v.reduce((a, [id, h]) => a + level(id, D.base + (x + h.off.x - m) / D.spacing), 0) / v.length : rise(D.base + x / D.spacing); }; // 화면 가운데가 x일 때 손들의 높이
const spread = () => { const x = Object.values(plan.hands).map((l) => l.map((g) => (g.i - D.base) * D.spacing)); return x.length ? Math.max(...x.map((l) => Math.max(...l) - Math.min(...l))) : 0; };
function aim(fresh) { // 새 계이름을 고르면 첫 자리와 다음 자리가 함께 보이는 곳에서 시작한다
  const first = Object.values(plan.hands).map((l) => (l[0].i - D.base) * D.spacing), m = first.reduce((a, x) => a + x, 0) / first.length, w = spread(); focus.to = m + Math.min(SLACK, w / 2); if (fresh) { focus.x = focus.to; focus.y = high(focus.x); }
}
function follow(dt) {
  const slack = s.view === "tip" ? 5 : SLACK, m = middle(); focus.to = clamp(focus.to, m - slack, m + slack); const d = focus.to - focus.x; if (Math.abs(d) < 0.05) return; const k = 1 - Math.exp(-dt / 0.24), x = focus.x + d * k, y = high(x), mx = (x - focus.x) / 1000, my = (y - focus.y) / 1000; focus.x = x; focus.y = y;
  if (focus.on && !fly) { controls.target.x += mx; controls.target.y += my; camera.position.x += mx; camera.position.y += my; } if (focus.on) shadow(); dirty = true;
}
function bench() { // 직접 연주와 퀴즈: 줄이 화면 너비에 꼭 차게 앞에서 본다. 한 옥타브만 묻는 퀴즈에서는 그 줄들만 크게 본다
  const near = s.tab === "quiz" && quiz.range === "octave", c = D.strings.findIndex((q) => q.note === "C4"), a = D.strings[near ? Math.max(0, c - 2) : 0], b = D.strings[near ? Math.min(D.strings.length - 1, c + 9) : D.strings.length - 1];
  const w = (b.x - a.x + 30) / 1000, h = Math.max(near ? 0.15 : 0.25, w / camera.aspect), top = (a.y1 + (near ? 26 : 56)) / 1000; return [[0, 0, 1], [(a.x + b.x) / 2000, top - h / 2, 0], [w, h]]; // 가장 높은 이름표(줄 끝에서 42mm 위)까지 보인다
}
const whole = () => { const [x0, y0, x1, y1] = D.box; return [[-0.34, 0.16, 0.93], [(x0 + x1) / 2, (y0 + y1) / 2, 0], [(x1 - x0) * 1.21, (y1 - y0) * 1.12]]; }; // 하프 전체
function place(v) {
  const two = Object.keys(plan.hands).length > 1, on = v !== "whole" && v !== "bench"; let [dir, to, size] = v === "bench" ? bench() : v === "whole" ? whole() : VIEWS[v][two ? "two" : "one"]; const z = s.mode === "left" && v !== "bench" ? -1 : 1, w = on && v !== "tip" ? Math.min(spread() / 2, SLACK) / 500 : 0; dir = [dir[0], dir[1], dir[2] * z]; to = [to[0], to[1], to[2] * z];
  const t = Math.tan((camera.fov * Math.PI) / 360), d = Math.max((size[1] + w * 0.5) / 2 / t, (size[0] + w) / 2 / (t * camera.aspect)), T = new THREE.Vector3(...to); return { to: T, eye: new THREE.Vector3(...dir).normalize().multiplyScalar(d).add(T), on };
}
const lean = new THREE.Vector3(), moved = (on) => (on ? lean.set(focus.x / 1000, focus.y / 1000, 0) : lean.set(0, 0, 0));
function look(v, now) {
  if (!camera) return; s.view = v; if (v !== "bench") seat = v; press("views", v); const p = place(v); if (now || calm) { fly = null; focus.on = p.on; controls.target.copy(p.to).add(moved(p.on)); camera.position.copy(p.eye).add(moved(p.on)); controls.update(); shadow(); dirty = true; return; }
  const base = moved(focus.on).clone(), a = camera.position.clone().sub(controls.target), b = p.eye.clone().sub(p.to), ta = controls.target.clone().sub(base), was = focus.on ? 1 : 0, is = p.on ? 1 : 0, la = a.length(), lb = b.length(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize()), t0 = performance.now(); focus.on = p.on; shadow();
  fly = (n) => { const t = clamp((n - t0) / 640, 0, 1), e = ease(t); controls.target.lerpVectors(ta, p.to, e).addScaledVector(moved(true), was + (is - was) * e); camera.position.copy(a).normalize().applyQuaternion(qa.identity().slerp(qb, e)).multiplyScalar(la + (lb - la) * e).add(controls.target); controls.update(); dirty = true; if (t >= 1) fly = null; };
}
function shadow() {
  const two = Object.keys(plan.hands).length > 1, wide = !focus.on, z = s.mode === "left" && s.view !== "bench" ? -1 : 1, [x0, y0, x1, y1] = D.box, c = key.shadow.camera, w = wide ? 0.6 * Math.hypot(x1 - x0, y1 - y0) : two ? 0.27 : 0.19, m = moved(!wide), to = wide ? [(x0 + x1) / 2, (y0 + y1) / 2, 0] : two ? [0.101 + m.x, 0.3475 + m.y, 0] : [0.10 + m.x, 0.36 + m.y, -0.03 * z];
  key.target.position.set(...to); key.target.updateMatrixWorld(); key.position.set(to[0] - 0.55, to[1] + 1.0, to[2] + 0.95 * z); if (c.right !== w) { c.left = -w; c.right = w; c.top = w; c.bottom = -w; c.near = 0.3; c.far = 3; c.updateProjectionMatrix(); } key.shadow.radius = 0.0022 * (0.19 / w); key.shadow.normalBias = wide ? 0.0012 : 0.0006; renderer.shadowMap.needsUpdate = true;
}

// ---------------------------------------------------------------- 이름표
const v3 = new THREE.Vector3(), foot3 = new THREE.Vector3();
const behind = (h, c) => c.position.z * (h === "L" ? 1 : -1) > 0.12 && Math.abs(c.position.z) > c.position.x, knob = (d, back) => (!back ? d.tip : d.n === 1 ? "thumb-phalanx-distal" : d.id + "-phalanx-proximal"); // 손등 쪽에서 볼 때는 번호를 손끝이 아니라 손등의 마디에 단다
function label() {
  const { clientWidth: w, clientHeight: h } = $("stage"), near = focus.on, small = w < 600;
  const gap = (() => { const p = (x) => v3.set(x, 0.42, 0).project(camera).x; return Math.abs(p(0.1) - p(0.1 + D.spacing / 1000)) * w * 0.5; })(); // 이웃한 두 줄이 화면에서 떨어진 거리(px)
  $("tags").classList.toggle("tight", gap < 31); const listed = s.tab === "play" && s.tags;
  D.strings.forEach((st, n) => { const e = names[n]; if (e.hidden === listed) e.hidden = !listed; if (!listed) return; v3.set(st.x / 1000, (st.y1 + 42) / 1000, -0.009).project(camera); e.style.transform = `translate(${((v3.x * 0.5 + 0.5) * w).toFixed(1)}px,${((-v3.y * 0.5 + 0.5) * h).toFixed(1)}px) translate(-50%,-50%)`; }); // 직접 연주: 줄마다 목 위에 계이름
  for (const t of tags) {
    const H = hands[t.h], at = H?.at; t.at = null; if (!H) { t.e.hidden = true; continue; } const via = !!at?.n && t.i === (at.q.g.dir > 0 ? 4 - at.n.g.r : 3); let on = s.tags && !veil && H.group.visible && !!at && (via || t.i >= 4 - at.q.g.r); const n = !on ? 0 : (via ? at.n : at.q).g.i + t.i, hot = on && !via && at.q.g.fs[at.j] === t.i && BUSY.includes(at.act), back = behind(t.h, camera);
    if (on) on = t.str ? gap > (small ? 17 : 21) || hot : near && (s.mode !== "turn" || t.h === lead);      // 번갈아 뜯을 때는 두 손이 가까이 있어 지금 뜯는 손의 번호만 보인다
    if (on) {
      let foot = null; if (t.str) { const st = D.strings[n], top = near ? Math.min(st.y1 / 1000 - 0.02, 0.452 + H.off.y / 1000) : st.y1 / 1000 + 0.05; if (near) foot = foot3.set(st.x / 1000, top - 0.09, 0).project(camera); v3.set(st.x / 1000, top, 0); if (t.e.textContent !== st.sol) t.e.textContent = st.sol; }
      else H.joint(knob(D.digits[t.i], back), v3);
      v3.project(camera); let x = (v3.x * 0.5 + 0.5) * w, y = (-v3.y * 0.5 + 0.5) * h; const least = small ? 92 : 64;
      if (foot && y < least) { const fx = (foot.x * 0.5 + 0.5) * w, fy = (-foot.y * 0.5 + 0.5) * h; if (fy > least + 20) { x = fx + ((x - fx) * (least - fy)) / (y - fy); y = least; } }      // 가까이 볼 때 이름표가 화면 위로 벗어나면 줄을 따라 내려온다
      on = v3.z < 1 && x > -14 && x < w + 14 && y > -8 && y < h - 30; if (on) t.at = [t.str || back ? x : x + (small ? 20 : 25), t.str ? Math.max(least, y) : y];
      if (t.hot !== hot) { t.hot = hot; t.e.classList.toggle("next", hot); }
    }
    if (t.e.hidden === on) t.e.hidden = !on;
  }
  // 번호가 서로 겹치면 조금씩 밀어낸다
  const nums = tags.filter((t) => t.at && !t.str), far = small ? 21 : 27;
  for (let k = 0; k < 6; k++) for (let i = 0; i < nums.length; i++) for (let j = 0; j < i; j++) { const a = nums[i].at, b = nums[j].at; let dx = a[0] - b[0], dy = a[1] - b[1]; const d = Math.hypot(dx, dy); if (d >= far) continue; if (d < 1) { dx = 0; dy = 1; } const p = (far - d) / 2 / Math.max(d, 1); a[0] += dx * p; a[1] += dy * p; b[0] -= dx * p; b[1] -= dy * p; }
  for (const a of nums) for (const { at: b } of tags.filter((t) => t.at && t.str)) { const dx = a.at[0] - b[0], dy = a.at[1] - b[1]; if (Math.abs(dx) < far * 0.9 && Math.abs(dy) < far * 0.95) a.at[1] = b[1] + (dy < 0 ? -1 : 1) * far * 0.95; } // 계이름 이름표를 가리지 않는다
  for (const t of tags) if (t.at) t.e.style.transform = `translate(${t.at[0].toFixed(1)}px,${t.at[1].toFixed(1)}px) translate(-50%,-50%)`;
}
function draw() { renderer.render(scene, camera); label(); }

// ---------------------------------------------------------------- 글, 칸, 막대
let seen = "";
function read(v, show = perf ? perf.show : still) {
  const n = plan.notes.length, k = show.now(v); lead = k >= 0 && k < n ? plan.notes[k].hand : k < 0 ? plan.notes[0].hand : plan.notes[n - 1].hand; const at = hands[lead]?.at ?? show.hand(lead, v), on = k >= 0 && k < n, link = on && ["cross", "turn", "over", "back", "again"].includes(at.act), id = "k" + k + (link ? at.act : "");
  if (seen !== id) {
    seen = id; const to = link ? (at.n ?? at.q) : null, go = to ? to.g.k : -1; cells.forEach((e) => e.b.classList.toggle("on", e.k === k || (go > 0 && e.go === go))); const b = el("b"), q = el("span"), nums = (r) => [4, 3, 2, 1].slice(4 - r).join("·"), rest = (r) => [2, 3, 4].slice(0, r - 1).join("·"), g0 = plan.groups[0];
    if (k < 0) { b.textContent = "올려놓기"; q.textContent = nums(g0.r) + "번을 줄에"; }
    else if (k >= n) { b.textContent = "떼기"; q.textContent = "손을 펴서 다시"; }
    else { const d = D.digits[plan.notes[k].f]; b.textContent = D.strings[plan.notes[k].s].sol; const say = link && { cross: () => `${to.g.r}번을 엄지 아래로`, turn: () => nums(to.g.r - 1) + "번을 다음 줄에", over: () => `엄지를 ${at.q.g.r}번 위로`, back: () => rest(to.g.r) + "번을 다음 줄에", again: () => rest(to.g.r) + "번을 다시 줄에" }[at.act]; q.textContent = say ? say() : (s.mode === "turn" ? HAND[lead] + " " : "") + `${d.n}번 ${d.name}`; }
    $("now").replaceChildren(b, q); const e = cells.find((c) => c.k === k)?.b, box = $("cells"); if (e && box.scrollWidth > box.clientWidth + 4) { const x = e.offsetLeft - (box.clientWidth - e.offsetWidth) / 2; box.scrollTo({ left: x, behavior: calm ? "auto" : "smooth" }); }
  }
  if (document.activeElement !== $("scrub") || perf) $("scrub").value = perf ? back(v) : v;
}
const back = (v) => { if (!perf?.loop) return v; const c = plan.cycle * perf.show.sec, r = STILL ? perf.show.sec * (STILL / 60) : 1; let u = ((v + 2.2 * perf.show.sec) % c + c) % c - 2.2 * perf.show.sec; return clamp(u / r, still.start, still.end); }; // 되풀이 중인 시간을 막대의 시간으로

// ---------------------------------------------------------------- 움직이기
function bridge(show, v, len) { // 지금 자세에서 show의 시간 v로 이어 갈 준비. 걸리는 시간을 돌려준다
  const t = heard(); let most = len;
  for (const [id, h] of Object.entries(hands)) {
    if (!show.plan.hands[id] || !h.group.visible) { h.from = null; continue; } const at = show.hand(id, v), x = M.pose(at), p = spot(at.i0, id), q = spot(at.i1, id), ox = p.x + (q.x - p.x) * at.a; let far = 0; for (let c = 6; c < PUSH; c++) far = Math.max(far, Math.abs(x[c] - h.out[c]));
    const hop = Math.abs(ox - h.off.x) > 1 || far > 22, n = hop ? 0.66 : len; h.from = { t, len: n, hop, was: h.out.slice(), off: { ...h.off } }; most = Math.max(most, n);
  }
  return most;
}
let turn = 0; const awake = (go) => { // 소리가 열리고 쓸 음이 준비되면 시작한다. 그사이 다른 것을 누르면 앞의 것은 그만둔다
  snd.open(); const w = Date.now(), my = ++turn, wait = () => (!snd.ctx || snd.ctx.state === "running" || Date.now() - w > 600 ? my === turn && go() : setTimeout(wait, 20)); Promise.race([voices(), new Promise((r) => setTimeout(r, 900))]).then(wait);
};
function play() {
  if (!ready) return; if (perf?.loop) { halt(); return; }
  free.clear();
  awake(() => { const show = new Show(D, plan, TEMPO[s.tempo][1], true), v = Math.min(...Object.keys(plan.hands).map((h) => show.part(h, 0).P)); snd.hush(0.08); const len = bridge(show, v, 0.32); perf = new Run(show, v, heard() + len, true); aim(); button(); });
}
function shot(k, move) { // 한 음만 뜯고 그 손가락을 접은 데서 멈추거나(k: 몇 번째 음), 앞 묶음의 끝에서 두 번째 음부터 넘겨서 다음 줄까지 놓는다(move: 몇 번째 묶음)
  if (!ready) return;
  free.clear();
  awake(() => {
    snd.hush(0.08); still.solo = null; let v, end; const h = (move ? plan.groups[move] : plan.notes[k]).hand, hs = plan.hands[h], m = hs.findIndex((g) => g.k === (move || plan.notes[k].g)), q = still.part(h, m);
    if (move) { v = (q.how === "again" ? q.ts : q.tc) - still.tp; end = q.P; } else { const j = plan.notes[k].beat - q.g.beat; v = q.go[j] - (j ? still.tp : q.tp); end = q.go[j] + D.close - 0.001; still.solo = { m, t: q.go.at(-1) }; }
    const len = bridge(still, v, 0.2); perf = new Run(still, v, heard() + len, false, end); perf.rest = 0.9; button();
  });
}
function seek(v) { if (!ready) return; halt(true); free.clear(); still.solo = null; for (const h of Object.values(hands)) h.from = null; s.tau = clamp(v, still.start, still.end); paint(s.tau, 1); read(s.tau); dirty = true; } // 멈춘 채 그 순간을 본다
function halt(quiet) { turn++; if (!perf) return; s.tau = back(perf.v(heard())); perf = null; for (const o of Object.values(S.of)) o.u.uRing.value.x = 0; S.settle(); snd.hush(quiet ? 0.06 : 0.25); button(); dirty = true; }
function button() { const on = !!perf?.loop; $("play").setAttribute("aria-pressed", on); $("play").querySelector("span").textContent = on ? "멈춤" : "연주"; $("play").querySelector("path").setAttribute("d", on ? "M7 5h4v14H7zM14 5h4v14h-4z" : "M7 4.5v15l12-7.5z"); }
function retime() { // 빠르기를 바꿔도 지금 박에서 이어 간다
  if (!perf?.loop) return; const now = clock(), t = heard(), beat = perf.v(t) / perf.show.sec, show = new Show(D, plan, TEMPO[s.tempo][1], true), v = beat * show.sec; bridge(show, v, 0.2); snd.cancel(now + 0.03); const p = new Run(show, v, t, true); p.from = v + (now + 0.03 - t) / p.k; for (const h in p.next) { let [m, j] = [Math.max(0, Math.floor(beat / plan.cycle) - 1) * plan.hands[h].length, 0]; p.next[h] = [m, j]; } perf = p;
}
let last = 0, slowFrames = 0;
function loop(n) {
  if (!active) return; raf = requestAnimationFrame(loop); if (document.hidden || frozen) return; const dt = Math.min(0.1, (n - last) / 1000); last = n; const t = heard();
  if (perf) { perf.feed(clock()); const v = perf.v(t); paint(v, dt); read(v); dirty = true; if (!perf.loop && t > perf.real(perf.end) + perf.rest) { s.tau = perf.end; perf = null; S.settle(); button(); } }
  else if (free.size) ringing();
  follow(dt); fly?.(n); if (!fly) controls.update(); if (dirty) { dirty = false; draw(); }
  if (perf && dt > 0) { slowFrames = dt > 0.036 ? slowFrames + 1 : Math.max(0, slowFrames - 0.5); if (slowFrames > 24 && dpr > 0.9) { dpr = Math.max(0.85, dpr * 0.8); slowFrames = 0; const keep = s.view; s.view = ""; resize(); s.view = keep; } } // 느린 기기에서는 해상도를 낮춘다
}

// ---------------------------------------------------------------- 사람이 줄을 뜯기. 배우기: 톡 누르면 울리고 끌면 보는 쪽이 돈다. 직접 연주: 누르거나 문지른다(여러 손가락). 줄 찾기 퀴즈: 누른 채 옮겨 고르고 떼면 답이 된다
function listen(canvas) {
  let tap = null; const held = new Map(), at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, r.width, r.height]; }, seekString = () => s.tab === "quiz" && quiz.kind === "find" && quiz.state === "ask";
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button > 0 || !ready) return; if (s.tab === "learn") { tap = e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId } : null; return; }
    const [x, y, w, h] = at(e), hit = nearest(x, y, w, h, seekString() ? 60 : 24); held.set(e.pointerId, { x, y, hit, first: hit?.n }); canvas.setPointerCapture?.(e.pointerId); if (seekString()) point(hit?.n ?? -1); else if (hit && !cast) (s.tab === "quiz" ? quiz.tap(hit.n) : pluck(hit.n, hit.at));
  });
  canvas.addEventListener("pointermove", (e) => {
    const q = held.get(e.pointerId); if (!q) return; if (seekString()) { const [x, y, w, h] = at(e); q.hit = nearest(x, y, w, h, 60); point(q.hit?.n ?? -1); return; } if (s.tab !== "play") return;
    for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { // 누를 때 이미 울린 줄(first)은 지나가도 다시 울리지 않는다
      const [x, y, w, h] = at(c); crossed(q.x, q.y, x, y, w, h).forEach((o, k) => { const again = o.n === q.first; q.first = -1; if (!again && performance.now() - (free.get(D.strings[o.n].note)?.t ?? 0) * 1000 > 85) pluck(o.n, o.at, k * 0.014); }); q.x = x; q.y = y; }
  });
  canvas.addEventListener("pointercancel", (e) => { tap = null; held.delete(e.pointerId); point(-1); });
  canvas.addEventListener("pointerup", (e) => {
    const o = held.get(e.pointerId); held.delete(e.pointerId); if (o && seekString()) { point(-1); if (o.hit) quiz.tap(o.hit.n); return; }
    const q = tap; tap = null; if (!q || q.id !== e.pointerId || perf || Math.hypot(e.clientX - q.x, e.clientY - q.y) > 8 || performance.now() - q.t > 500) return;
    const hit = nearest(...at(e)); if (hit) pluck(hit.n, hit.at);
  });
}
const v2 = new THREE.Vector3(), flat = (x, y, w, h) => { v2.set(x / 1000, y / 1000, 0).project(camera); return [(v2.x * 0.5 + 0.5) * w, (-v2.y * 0.5 + 0.5) * h]; };
function nearest(px, py, w, h, reach = 18) { // 화면에서 누른 자리와 가장 가까운 줄과 그 줄의 높이(0~1)
  let best = null; D.strings.forEach((st, n) => { const a = flat(st.x, st.y0, w, h), b = flat(st.x, st.y1, w, h), dx = b[0] - a[0], dy = b[1] - a[1], u = clamp(((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), far = Math.hypot(px - a[0] - dx * u, py - a[1] - dy * u); if (far < (best?.far ?? reach)) best = { n, far, at: clamp(u, 0.1, 0.9) }; });
  return best;
}
function crossed(x0, y0, x1, y1, w, h) { // 손가락이 (x0, y0)에서 (x1, y1)로 가는 동안 지나간 줄들을 지나간 차례로
  const out = []; D.strings.forEach((st, n) => { const a = flat(st.x, st.y0, w, h), b = flat(st.x, st.y1, w, h), dx = b[0] - a[0], dy = b[1] - a[1], side = (x, y) => dx * (y - a[1]) - dy * (x - a[0]), p = side(x0, y0), q = side(x1, y1); if (p === q || p * q > 0 || q === 0) return; const k = p / (p - q), u = ((x0 + (x1 - x0) * k - a[0]) * dx + (y0 + (y1 - y0) * k - a[1]) * dy) / (dx * dx + dy * dy); if (u > -0.02 && u < 1.02) out.push({ n, k, at: clamp(u, 0.1, 0.9) }); });
  return out.sort((a, b) => a.k - b.k);
}
function pluck(n, at = 0.5, late = 0) { // 줄 n을 울린다. at: 뜯은 높이(0~1), late: 늦춰 울릴 시간(초)
  const st = D.strings[n]; if (!st || perf) return; snd.open(); const go = () => { if (!active || perf) return; snd.play(st.note, snd.now + late); free.set(st.note, { t: performance.now() / 1000 + late, at, hz: st.hz }); told(n); };
  if (snd.buf[st.note] instanceof AudioBuffer) go(); else snd.load([st.note]).then(go).catch(() => {});
}
function told(n) { // 방금 울린 음을 글로 보인다. 퀴즈에서는 답이 되므로 보이지 않는다
  if (s.tab === "quiz") return; const st = D.strings[n], b = el("b", "", st.sol), q = el("span", "", st.note); if (s.tab === "play") { q.append(el("i", "v3-keys", " · " + shortcut(st.note))); $("said").textContent = `${longName(st)} ${st.note}`; }
  $("now").replaceChildren(b, q); seen = ""; const c = $("pad").querySelector(`[data-n="${n}"]`); if (c && s.tab === "play") { c.classList.add("on"); clearTimeout(c.off); c.off = setTimeout(() => c.classList.remove("on"), 260); }
}
function point(n) { if (n === mark) return; lit(mark, 0); mark = n; lit(n, 1); } // 줄 하나를 금색으로 빛나게 한다(-1이면 끈다)
function lit(n, k) { const o = S?.of[D.strings[n]?.note]; if (!o) return; S.heat(o, k, GOLD); renderer.shadowMap.needsUpdate = true; dirty = true; }
function ringing() {
  const now = performance.now() / 1000, on = D.strings[mark]?.note, live = []; let over = false;
  for (const [note, o] of free) { const age = now - o.t, amp = age < 0 ? 0 : 2.3 * Math.exp(-age / 0.1) + 0.9 * Math.exp(-age / (0.62 * Math.sqrt(262 / o.hz))); if (age > 3 || (age > 0 && amp < 0.3)) { S.ring(note, 0, 0, o.at); S.heat(S.of[note], note === on ? 1 : 0, GOLD); free.delete(note); over = true; } else live.push([note, o, age, amp]); }
  if (over && s.tab === "learn" && !perf) paint(s.tau, 1); // 손이 붙든 줄의 색을 되돌린다
  for (const [note, o, age, amp] of live) if (age >= 0) { S.ring(note, amp, Math.exp(-age / 0.13), o.at); S.heat(S.of[note], note === on ? 1 : Math.exp(-age / 0.4), GOLD); }
  S.settle(); renderer.shadowMap.needsUpdate = true; dirty = true;
}

// ---------------------------------------------------------------- 단추
let cells = [];
const press = (id, v) => { for (const b of $(id).querySelectorAll("button[data-v]")) b.setAttribute("aria-pressed", b.dataset.v === v); };
function row(id, list, run) { for (const [v, name] of list) { const b = el("button", "", name); b.type = "button"; b.dataset.v = v; b.onclick = () => run(v); $(id).append(b); } }
function build() { // 한 번만 하는 일. 하프마다 달라지는 단추는 wear()에서 만든다
  row("tabs", Object.entries(TABS), tab); row("views", Object.entries(VIEWS).map(([k, v]) => [k, v.name]), (v) => look(v)); row("mode", Object.entries(MODES), (v) => mode(v)); row("way", Object.entries(WAYS), (v) => way(v)); row("tempo", Object.entries(TEMPO).map(([k, v]) => [k, v[0]]), (v) => { s.tempo = v; press("tempo", v); retime(); summary(); });
  press("tempo", s.tempo); press("mode", s.mode); press("way", s.way); press("views", s.view); $("play").onclick = play; $("scrub").oninput = (e) => seek(+e.target.value);
  const flip = (id, k, run) => { $(id).onclick = () => { s[k] = !s[k]; $(id).setAttribute("aria-pressed", s[k]); run?.(); dirty = true; }; }; flip("slow", "slow", () => { retime(); summary(); }); flip("names", "tags");
  for (const b of root.querySelectorAll("[data-stop]")) b.onclick = () => { sheet(""); stop(b.dataset.stop); };
  for (const b of root.querySelectorAll("[data-harp]")) b.onclick = () => setHarp(b.dataset.harp);
  for (const b of root.querySelectorAll("[data-flat]")) b.onclick = () => { sheet(""); host.flat(b.dataset.flat); }; $("flat").onclick = () => host.flat(s.harp);
  for (const b of root.querySelectorAll("[data-print]")) { b.disabled = true; b.onclick = () => { sheet(""); paper(b.dataset.print); }; } // 3D 손이 도착해야 찍을 수 있다
  addEventListener("keydown", keyed); document.addEventListener("visibilitychange", () => { if (active && document.hidden) halt(true); });
  for (const e of ["pointerup", "click"]) root.addEventListener(e, () => { if (snd && !snd.ctx) snd.open(); }); // 소리는 사람이 처음 누를 때 열린다
  for (const b of root.querySelectorAll("[data-sheet]")) b.onclick = () => sheet($("sheet-" + b.dataset.sheet).hidden ? b.dataset.sheet : "");
  for (const b of root.querySelectorAll(".v3-close")) b.onclick = () => sheet("");
  $("v3vol").oninput = (e) => { host.setVolume(+e.target.value); snd?.setVolume(+e.target.value); }; railEvents(); quiz = new Quiz($("quiz"), quizApi);
}
function keyed(e) { // 숫자키: 줄 뜯기 또는 퀴즈의 답. 스페이스: 배우기의 연주와 멈춤
  if (!active || document.getElementById("printSheet")) return; if (e.code === "Escape") { sheet(""); return; } if (!ready || e.repeat) return;
  if (e.code === "Space" && s.tab === "learn" && !/BUTTON|INPUT/.test(e.target.tagName)) { e.preventDefault(); play(); return; }
  const note = noteOfKey(e); if (!note) return; const plain = !e.shiftKey && !e.ctrlKey && !e.altKey, n = D.strings.findIndex((st) => st.note === note);
  if (s.tab === "quiz") { if (plain && quiz.key("CDEFGAB".indexOf(note[0]) + 1)) e.preventDefault(); else if (n >= 0 && !cast) { e.preventDefault(); quiz.tap(n); } return; }
  if (n >= 0) { e.preventDefault(); pluck(n); }
}
function tab(v) { // 배우기, 직접 연주, 퀴즈
  if (v === root.dataset.tab) return; sheet(""); if (ready) halt(true); free.clear(); if (root.dataset.tab === "quiz") { quiz.close(); release(); }
  s.tab = v; root.dataset.tab = v; press("tabs", v); for (const d of root.querySelectorAll("[data-dock]")) d.hidden = d.dataset.dock !== v; $("now").replaceChildren(); seen = ""; if (v === "quiz") quiz.open(); if (ready) pose();
}
function pad() { // 직접 연주의 계이름 단추: 옥타브마다 한 줄, 높은 줄이 위. 19음의 가장 높은 도(C6)는 윗줄 끝에 둔다
  const box = $("pad"), list = D.strings, wide = octave(list.at(-1).note) === 6; box.style.setProperty("--cols", wide ? 8 : 7); const top = Math.min(5, octave(list.at(-1).note));
  box.replaceChildren(...list.map((st, n) => {
    const b = el("button", st.color), o = octave(st.note); b.type = "button"; b.dataset.n = n; b.style.gridArea = `${top - Math.min(o, 5) + 1} / ${o === 6 ? 8 : "CDEFGAB".indexOf(st.note[0]) + 1}`; b.append(el("b", "", st.sol), el("span", "", st.note), el("kbd", "v3-keys", shortcut(st.note).replace("+", " "))); b.setAttribute("aria-label", `${longName(st)} ${st.note}, 단축키 ${shortcut(st.note)}`);
    b.onpointerdown = (e) => { if (!e.button) pluck(n); }; b.onclick = (e) => { if (!e.detail) pluck(n); }; return b; // 눌렀을 때 바로 울리고, 키보드로 누르면 click에서 울린다
  }));
}

// ---------------------------------------------------------------- 퀴즈가 화면과 소리를 건드리는 길(js/quiz.js)
let kept = null, asked = null; // kept: 퀴즈가 손을 쓰기 전의 배우기 상태, asked: 손이 도착하면 보여 줄 문제
const quizApi = {
  ready: () => ready, strings: () => D.strings, pluck: (n) => pluck(n), say: (text) => { $("said").textContent = text; }, mark: (n) => { if (ready) point(n); },
  hand(q, told_, still_) { // q의 손이 줄을 뜯는 것을 보인다. told_: 답을 알려 준 뒤(번호표를 보인다), still_: 다시 뜯지 않고 번호표만
    asked = q; if (!ready) return; if (!q) { if (cast) { halt(true); cast = false; bare(); s.view = "bench"; resize(); } return; } if (!hands.R) return; veil = !told_; dirty = true; if (still_) return;
    kept ??= { mode: s.mode, way: s.way, a: s.a, b: s.b, slow: s.slow, seat }; const same = cast && s.mode === q.hand && s.a === q.i; halt(true); free.clear(); mark = -1; cast = true; if (!same) { s.mode = q.hand; s.way = "up"; s.slow = false; s.a = q.i; s.b = q.i + 3; s.view = "front"; renew(true); aim(true); look("front", true); } shot(q.f);
  },
};
function release(range = true) { // 퀴즈가 바꿔 쓴 배우기 상태를 되돌린다. 하프를 바꿀 때는 계이름을 되돌리지 않는다(range)
  if (!kept) return; const k = kept; kept = null; Object.assign(s, { mode: k.mode, way: k.way, slow: k.slow }); seat = k.seat; press("mode", s.mode); press("way", s.way); if (range) choose(k.a, k.b);
}

// ---------------------------------------------------------------- 인쇄(js/print.js). 3D 그림은 화면 밖 크기로 한 번 그려서 뜬다
function picture({ w, h, eye, to, hands: on = false, wide = false }) { // eye, to: 보는 자리와 곳(m). 그림 주소와, 하프의 자리(mm)를 그림 안의 자리(%)로 바꾸는 함수를 준다
  const cam = new THREE.PerspectiveCamera(camera.fov, w / h, 0.05, 12); cam.position.copy(eye); cam.lookAt(to); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); const was = cast, was2 = focus.on; cast = on; focus.on = !wide; free.clear(); const lamp = mark; mark = -1;
  if (on) paint(s.tau, 1); else bare(); S.ink(true); shadow(); for (const x of Object.values(hands)) x.group.updateMatrixWorld(true); renderer.setPixelRatio(1); renderer.setSize(w, h, false); renderer.render(scene, cam); const src = renderer.domElement.toDataURL("image/png"), tips = {};
  if (on) for (const [id, H] of Object.entries(hands)) if (H.group.visible) { const back = behind(id, cam); tips[id] = { back, at: D.digits.map((d) => H.joint(knob(d, back), new THREE.Vector3()).multiplyScalar(1000).toArray()) }; }
  S.ink(false); cast = was; focus.on = was2; mark = lamp; if (was) paint(s.tau, 1); else { bare(); lit(mark, 1); } shadow(); const { clientWidth, clientHeight } = $("stage"); renderer.setPixelRatio(dpr); renderer.setSize(clientWidth, clientHeight, false); draw();
  const v = new THREE.Vector3(); return { src, tips, tall: h / w, at: (x, y, z = 0) => { v.set(x / 1000, y / 1000, z / 1000).project(cam); return [(v.x * 0.5 + 0.5) * 100, (-v.y * 0.5 + 0.5) * 100]; } };
}
function borrow(change, run) { // 배우기의 상태(손, 계이름)를 잠시 바꿔 쓰고, 보던 그대로 되돌린다
  const was = { mode: s.mode, way: s.way, a: s.a, b: s.b, view: s.view }, tau = s.tau, eye = camera.position.clone(), to = controls.target.clone(), f = { ...focus }; Object.assign(s, change); renew(true); const out = run();
  Object.assign(s, was); renew(true); fly = null; s.tau = tau; s.view = was.view; if (was.view) seat = was.view; press("views", was.view); Object.assign(focus, f); camera.position.copy(eye); controls.target.copy(to); controls.update(); paint(tau, 1); shadow(); seen = ""; read(tau); dirty = true; return out;
}
function paper(kind) { // kind: chart 전체 운지표, now 지금 음
  if (!ready || !hands.R) return; const from = s.tab; tab("learn"); halt(true); free.clear();
  const list = D.strings, both = (w) => makePlan(s.mode, s.a, s.b, list.length, w), info = { harp: s.harp, list, digits: D.digits, mode: s.mode, hand: MODES[s.mode], wayName: WAYS[s.way], span: ready4().find(([a, b]) => a === s.a && b === s.b)?.[2] ?? `${longName(list[s.a])}~${longName(list[s.b])}`, up: both("up"), down: both("down") }; let page;
  if (kind === "chart") { // 하프 전체를 앞에서 본 그림과, 도레미파에 네 손가락을 올려놓은 손 그림
    const [x0, y0, x1, y1] = D.box, tall = (y1 - y0) * 1.03, broad = (x1 - x0) * 1.04, mid = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, 0), all = picture({ w: Math.round((1500 * broad) / tall), h: 1500, eye: mid.clone().add(new THREE.Vector3(0, 0, tall / 2 / Math.tan((camera.fov * Math.PI) / 360))), to: mid, wide: true });
    const c = ready4()[0], long = info.up.notes.length > 14, left = s.mode === "left", hand = borrow({ mode: left ? "left" : "right", way: "up", a: c[0], b: c[1] }, () => { look("front", true); const to = controls.target.clone().add(new THREE.Vector3(-0.026, -0.008, 0)), eye = camera.position.clone().sub(controls.target); eye.normalize().multiplyScalar(0.47); return picture({ w: 900, h: long ? 720 : 940, eye: eye.add(to), to, hands: true }); });
    page = chartPage(info, all, hand, { side: left ? "L" : "R", from: c[0] });
  } else {
    const at = hands[lead].at, k = at.j >= 0 && BUSY.includes(at.act) ? plan.notes.findIndex((n) => n.g === at.q.g.k) + at.j : -1, say = $("now"), rows = Math.ceil((plan.notes.length * 10.3 + plan.groups.length * 2.4) / 188), pic = picture({ w: 1200, h: [1270, 1230, 1130][Math.min(rows, 3) - 1], eye: camera.position.clone(), to: controls.target.clone(), hands: true });
    page = nowPage(info, pic, { k, near: focus.on, note: plan.notes[k], text: [...say.children].map((e) => e.textContent).join(" · "), plan, shown: Object.fromEntries(Object.keys(plan.hands).map((h) => [h, { r: hands[h].at.q.g.r, i: hands[h].at.q.g.i, y: hands[h].off.y }])) });
  }
  tab(from); preview(page, () => root.querySelector("[data-sheet=print]").focus({ preventScroll: true }));
}
const find = (how) => { for (const h in plan.hands) for (let m = 1; m < plan.hands[h].length; m++) { const q = still.part(h, m); if (q.how === how) return q; } return null; };
function need(how, dir) { // 그 동작이 들어 있는 묶음을 찾는다. 지금 고른 계이름에 없으면 방향, 손, 계이름을 차례로 바꾼다
  if (!find(how) && s.way !== "round") { s.way = dir; press("way", dir); choose(s.a, s.b); } if (!find(how) && s.mode === "turn") { s.mode = "right"; press("mode", "right"); choose(s.a, s.b); } if (!find(how)) { const [a, b] = ready4()[2]; choose(a, b); } return find(how);
}
function stop(what) { // 멈춰서 볼 여섯 순간
  if (!ready) return; halt(true); const q0 = still.part(plan.groups[0].hand, 0), go = (v, view) => { seek(v); look(view); };
  if (what === "ready") go(q0.P, "front"); if (what === "pull") go(q0.go[0] - 0.006, "tip");
  if (what === "under") { const q = need("under", "up"); go(q.tc + q.lc, "tip"); } if (what === "rest") { const q = need("under", "up"); go(q.P, "front"); }
  if (what === "over") { const q = need("over", "down"); go(q.tc + q.lc, "tip"); } if (what === "top") { const q = need("again", "round"); go(q.ts + 0.74 * q.len, "front"); }
}
function rail() { // 그 하프의 줄을 모두 그린 막대. 두 손잡이로 첫 줄과 끝 줄을 고른다
  const n = D.strings.length, top = D.strings[0].y1 - D.strings[0].y0; $("rail").style.setProperty("--n", n); for (const id of ["lo", "hi"]) $(id).max = n - 1;
  $("strings").replaceChildren(...D.strings.map((st) => { const e = el("i", st.color); e.style.setProperty("--h", (0.18 + (0.82 * (st.y1 - st.y0)) / top).toFixed(3)); e.append(el("span", "", st.sol)); return e; }));
}
function railEvents() {
  const set = (id, i) => { let { a, b } = s; if (id === "lo") a = clamp(i, 0, b - 1); else b = clamp(i, a + 1, D.strings.length - 1); if (a !== s.a || b !== s.b) choose(a, b); }; for (const id of ["lo", "hi"]) $(id).oninput = () => set(id, +$(id).value);
  const at = (e) => { const r = $("rail").getBoundingClientRect(), n = D.strings.length; return clamp(Math.floor(((e.clientX - r.left) / r.width) * n), 0, n - 1); }; let held = "";
  $("rail").addEventListener("pointerdown", (e) => { const i = at(e); held = Math.abs(i - s.a) < Math.abs(i - s.b) || i <= s.a ? "lo" : "hi"; $("rail").setPointerCapture(e.pointerId); set(held, i); }); $("rail").addEventListener("pointermove", (e) => { if (held) set(held, at(e)); }); for (const k of ["pointerup", "pointercancel"]) $("rail").addEventListener(k, () => { held = ""; });
}
function choose(a, b, first) { // 첫 줄 a와 끝 줄 b
  const was = !!perf?.loop, n = D.strings.length, full = (i) => `${D.strings[i].sol}(${D.strings[i].note})`; if (!first) halt(true); s.a = a; s.b = b; $("lo").value = a; $("hi").value = b; $("lo").setAttribute("aria-valuetext", full(a)); $("hi").setAttribute("aria-valuetext", full(b)); press("ready", a + "-" + b);
  [...$("strings").children].forEach((e, i) => e.classList.toggle("in", i >= a && i <= b)); $("rail").style.setProperty("--a", a / n); $("rail").style.setProperty("--b", (b + 1) / n);
  const ok = canBoth(a, b, n) !== null, both = $("mode").querySelector("[data-v=both]"); both.disabled = !ok; $("no").hidden = ok; if (!ok && s.mode === "both") { s.mode = "right"; press("mode", "right"); } renew(first); if (was) play();
}
function way(v) { const was = !!perf?.loop; halt(true); s.way = v; press("way", v); renew(); if (was) play(); }
function mode(v) { if (v === "both" && canBoth(s.a, s.b, D.strings.length) === null) return; const was = !!perf?.loop; halt(true); s.mode = v; press("mode", v); renew(); if (was) play(); }
function renew(first) { // 계이름이나 손이 바뀌면 일정과 칸을 새로 만든다
  plan = makePlan(s.mode, s.a, s.b, D.strings.length, s.way); const full = (i) => `${D.strings[i].sol}(${D.strings[i].note})`, [x, y] = s.way === "down" ? [s.b, s.a] : [s.a, s.b], total = count(s.way === "round" ? 2 * (s.b - s.a) + 1 : s.b - s.a + 1) + " 음"; $("range").textContent = s.way === "round" ? `${full(x)}에서 ${full(y)}까지 오르내리기, ${total}` : `${full(x)}에서 ${full(y)}까지 ${total}`; summary();
  plan.line = plan.under ? Object.fromEntries(Object.entries(plan.hands).map(([h, l]) => [h, slope(D, l)])) : null; still = new Show(D, plan, STILL, false); const e = $("scrub"); e.min = still.start; e.max = still.end; e.step = 0.01; s.tau = Math.min(...Object.keys(plan.hands).map((h) => still.part(h, 0).P)); seen = ""; strip(); if (!first) voices();
  if (!renderer) return; for (const h of Object.values(hands)) h.from = null; paint(s.tau, 1); aim(true); read(s.tau); for (const o of Object.values(S.of)) o.heatNow = undefined; paint(s.tau, 1); if (s.view !== "bench") look(s.view || "front", false); dirty = true;
}
function strip() { // 음마다 한 칸. 손이 한자리에 머무는 묶음끼리 모으고, 그 사이에 묶음을 잇는 동작을 둔다
  const box = $("cells"), one = s.mode !== "turn"; box.replaceChildren(); cells = []; let k = 0; const add = (b, o) => { b.type = "button"; cells.push({ b, k: -9, go: -9, ...o }); return b; }, nth = (i) => (i ? count(i + 1) + " 번째 자리" : "첫 자리");
  plan.groups.forEach((g, i) => {
    if (g.link) { const [d, title, say] = LINK[g.link], b = add(el("button", "go"), { go: i }); b.setAttribute("aria-label", say); b.title = title; b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; b.onclick = () => shot(0, i); box.append(b); }
    const w = el("div", "hold"); w.style.flexGrow = g.notes.length; w.append(el("em", "", one ? nth(s.way === "down" ? i : g.spot) : HAND[g.hand])); const l = el("div"); g.notes.forEach((n, j) => { const c = k++, b = add(el("button"), { k: c }), d = D.digits[g.fs[j]]; b.append(el("b", "", D.strings[n].sol), el("span", "", d.n)); b.setAttribute("aria-label", `${D.strings[n].sol} ${d.n}번 ${d.name}, 이 음만 뜯기`); b.onclick = () => shot(c); l.append(b); }); w.append(l); box.append(w);
  });
}

function summary() { // 아래 단추에 지금 고른 것을 짧게 적는다
  const known = ready4().find(([a, b]) => a === s.a && b === s.b), [x, y] = s.way === "down" ? [s.b, s.a] : [s.a, s.b];
  $("v3sum").textContent = known ? known[2] : `${D.strings[x].sol}~${D.strings[y].sol}`; $("v3way").textContent = `계이름·${WAYS[s.way]} ▴`;
  $("v3tempo").textContent = TEMPO[s.tempo][0] + (s.slow ? " · 4배 느림" : "");
}
function sheet(name) { // 아래에서 올라오는 판: "harp" 하프, "vol" 음량, "print" 인쇄, "pick" 계이름, "set" 빠르기와 배우기, "" 닫기
  for (const b of root.querySelectorAll("[data-sheet]")) { const on = b.dataset.sheet === name; b.setAttribute("aria-expanded", on); $("sheet-" + b.dataset.sheet).hidden = !on; }
}
let mounted = false;
export function open(element, with_) { // element: 앱의 화면 칸. with_: { context, volume, setVolume, flat }. flat(id)는 15음, 21음의 2D 화면을 연다
  root = element; host = with_; active = true;
  if (!mounted) {
    mounted = true; root.innerHTML = MARKUP; try { const id = localStorage.getItem(KEEP); if (SIZE["harp" + id]) s.harp = id; } catch { /* 저장된 것을 읽을 수 없는 화면 */ }
    build(); tab("learn"); boot().catch((e) => { console.error(e); sorry(/[가-힣]/.test(e.message) ? e.message : "3D를 불러오지 못했습니다. 인터넷 연결을 확인하고 새로 고침해 주세요."); });
  } else if (ready) { resize(); dirty = true; raf = requestAnimationFrame(loop); }
  $("v3vol").value = host.volume(); snd?.setVolume(host.volume());
}
export function close() {
  if (!active) return; if (ready) halt(true); free.clear(); if (S) { for (const o of Object.values(S.of)) o.u.uRing.value.x = 0; S.settle(); } snd?.hush(0.06); sheet(""); active = false; cancelAnimationFrame(raf);
}
