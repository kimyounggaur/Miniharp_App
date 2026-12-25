// 하프 줄: 손가락이 당기면 닿은 자리에서 꺾이고, 놓이면 떨린다. 하프 모델에는 줄이 없고 여기서 자료(data/harps.json)대로 그린다.
// 줄은 1초에 130번 넘게 떨려서 눈에는 번진 띠로 보인다. 그래서 떨림을 흔들리는 선이 아니라, 줄이 머문 시간만큼 짙은 띠로 그린다.
import * as THREE from "../vendor/three.module.min.js";
import { softShadows } from "./skin.js";

const ROWS = 72, SEG = 8;
export const RED = new THREE.Color(0xff2a22), GOLD = new THREE.Color(0xffc93c); // 손이 뜯는 줄, 사람이 누른 줄
const GLOW = new Map([[RED, new THREE.Color(0xc80f0f)], [GOLD, new THREE.Color(0xd68a00)]]);
const linear = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
const COLOR = { plain: linear(0.9, 0.88, 0.82), red: linear(0.7, 0.045, 0.035), blue: linear(0.05, 0.19, 0.7) }, INK = linear(0.13, 0.12, 0.11); // INK: 흰 종이에 찍을 때 보통 줄의 색
const SHAPE = /* glsl */ `
  uniform vec3 uPull; uniform vec3 uRing; uniform float uThick, uLen, uR;
  // uPull: 당긴 자리(0~1)와 밀린 거리(x, z). uRing: 떨리는 폭, 처음의 꺾인 모양이 남은 정도, 뜯은 자리
  float bend(float v, float c) { return v < c ? v / c : (1.0 - v) / (1.0 - c); }
  float swing(float v) { return mix(sin(3.14159265 * v), max(bend(v, uRing.z), bend(1.0 - v, uRing.z)), uRing.y); }`;

function rod() { // 둥근 줄. v: 아래 끝 0, 위 끝 1
  const p = [], n = [], v = [], f = [];
  for (let i = 0; i <= ROWS; i++) for (let k = 0; k <= SEG; k++) { const a = (k / SEG) * Math.PI * 2; p.push(Math.cos(a), i / ROWS, Math.sin(a)); n.push(Math.cos(a), 0, Math.sin(a)); v.push(i / ROWS); if (i < ROWS && k < SEG) { const q = i * (SEG + 1) + k; f.push(q, q + SEG + 1, q + 1, q + 1, q + SEG + 1, q + SEG + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); g.setAttribute("aV", new THREE.Float32BufferAttribute(v, 1)); g.setIndex(f); return g;
}
function band() { // 떨림 띠
  const p = [], v = [], f = [];
  for (let i = 0; i <= ROWS; i++) for (const s of [-1, 1]) { p.push(s, i / ROWS, 0); v.push(i / ROWS); }
  for (let i = 0; i < ROWS; i++) { const q = i * 2; f.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("aV", new THREE.Float32BufferAttribute(v, 1)); g.setIndex(f); return g;
}
let G, B; // 모든 하프가 함께 쓰는 모양

export class Strings {
  constructor(list) {
    this.group = new THREE.Group(); this.of = {}; G ??= rod(); B ??= band();
    for (const s of list) {
      const color = COLOR[s.color], u = { uPull: { value: new THREE.Vector3(0.4, 0, 0) }, uRing: { value: new THREE.Vector3(0, 0, 0.4) }, uThick: { value: 1 }, uLen: { value: (s.y1 - s.y0) / 1000 }, uR: { value: s.r / 1000 }, uTint: { value: color.clone() } };
      const m = softShadows(new THREE.MeshStandardMaterial({ color, roughness: 0.3 })), shadow = m.onBeforeCompile;
      m.onBeforeCompile = (sh) => {
        shadow(sh); Object.assign(sh.uniforms, u);
        sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>\n attribute float aV; ${SHAPE}`)
          .replace("#include <begin_vertex>", "vec3 transformed = vec3(position.x * uR * uThick, position.y * uLen, position.z * uR * uThick); float bv = bend(aV, uPull.x); transformed.x += uPull.y * bv; transformed.z += uPull.z * bv;");
      };
      m.customProgramCacheKey = () => "harp-string";
      const rodMesh = new THREE.Mesh(G, m); rodMesh.position.set(s.x / 1000, s.y0 / 1000, 0); rodMesh.frustumCulled = false; rodMesh.castShadow = rodMesh.receiveShadow = true;
      // 그림자도 줄 굵기에 맞는다
      const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); dm.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>\n attribute float aV; ${SHAPE}`).replace("#include <begin_vertex>", "vec3 transformed = vec3(position.x * uR, position.y * uLen, position.z * uR); float bv = bend(aV, uPull.x); transformed.x += uPull.y * bv; transformed.z += uPull.z * bv;"); }; dm.customProgramCacheKey = () => "harp-string-depth"; rodMesh.customDepthMaterial = dm;
      const blur = new THREE.Mesh(B, new THREE.ShaderMaterial({
        uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: true,
        vertexShader: `attribute float aV; varying float vX, vA; ${SHAPE}
          void main() { float a = uRing.x * swing(aV); vA = a; float w = a + uR * 1.6; vX = position.x * w; vec3 p = vec3(vX * 0.97, position.y * uLen, -vX * 0.22); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
        // 폭 a로 흔들리는 굵기 2r의 줄이 그 자리를 덮는 시간의 비율
        fragmentShader: `uniform vec3 uTint; uniform float uR; varying float vX, vA;
          float share(float x) { return asin(clamp(x / max(vA, 1e-6), -1.0, 1.0)); }
          void main() { float k = (share(vX + uR) - share(vX - uR)) / 3.14159265; if (k <= 0.002) discard; gl_FragColor = vec4(uTint, clamp(k * 2.6, 0.0, 1.0));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }` }));
      blur.position.copy(rodMesh.position); blur.frustumCulled = false; blur.visible = false; blur.renderOrder = 2;
      this.group.add(rodMesh, blur); this.of[s.note] = { s, u, m, rod: rodMesh, blur, base: color.clone(), heat: 0 };
    }
  }
  rest() { for (const o of Object.values(this.of)) { o.u.uPull.value.set(0.4, 0, 0); o.u.uRing.value.x = 0; this.heat(o, 0); } }
  pull(note, y, dx, dz) { const o = this.of[note], c = Math.min(0.92, Math.max(0.08, (y - o.s.y0) / (o.s.y1 - o.s.y0))); o.u.uPull.value.set(c, dx / 1000, dz / 1000); o.at = c; }
  ring(note, amp, corner, at) { this.of[note].u.uRing.value.set(amp / 1000, corner, at ?? this.of[note].at ?? 0.4); }
  heat(o, k, hue = RED) { // k: 0 제 색, 1 강조한 색
    o.heat = k; o.m.color.copy(o.base).lerp(hue, k); o.m.emissive.copy(GLOW.get(hue)).multiplyScalar(k * 0.55); o.u.uThick.value = 1 + (hue === GOLD ? 1.5 : 0.6) * k; o.u.uTint.value.copy(o.base).lerp(hue, k);
  }
  settle() { for (const o of Object.values(this.of)) { const on = o.u.uRing.value.x > 0.00028; o.blur.visible = on; o.rod.visible = !on; } }
  ink(on) { for (const o of Object.values(this.of)) if (o.s.color === "plain") { o.base.copy(on ? INK : COLOR.plain); this.heat(o, o.heat); } } // 흰 종이에 찍는 동안만 보통 줄을 짙게
  dispose() { for (const o of Object.values(this.of)) { o.m.dispose(); o.rod.customDepthMaterial.dispose(); o.blur.material.dispose(); } }
}
