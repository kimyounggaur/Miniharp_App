// 장면 GLB 속의 손 하나: 자세 넣기, 그늘 계산. 왼손은 오른손을 z 방향으로 뒤집은 것이다. 길이는 미터.
import * as THREE from "../vendor/three.module.min.js";
import { MasterHandRig } from "./master-hand-three.js";
import { CAPSULES, capsules, skinMaterial, uniforms } from "./skin.js";
import { poseMaker } from "./motion.js";

const DEG = Math.PI / 180;

export function twin(src) { // 뼈대가 있는 묶음을 한 벌 더 만든다(정점 자료는 함께 쓴다)
  const c = src.clone(true), at = {}; let from, to; src.traverse((o) => { if (o.isSkinnedMesh) from = o; }); c.traverse((o) => { at[o.name] = o; if (o.isSkinnedMesh) to = o; });
  to.bind(new THREE.Skeleton(from.skeleton.bones.map((b) => at[b.name]), from.skeleton.boneInverses), from.bindMatrix); return c;
}

export class PlayHand {
  constructor(holder, spec, side, limb) { // limb: 손목 자리, 팔 축, 팔꿈치 규칙(mm)
    this.side = side; const V = (a) => new THREE.Vector3(...a); this.limb = { ...limb, w0: V(limb.w0), a0: V(limb.a0), p0: V(limb.p0), e0: V(limb.e0) }; this.t = { R: new THREE.Quaternion(), S: new THREE.Quaternion(), p: V([0, 0, 0]), e: V([0, 0, 0]), d: V([0, 0, 0]), a: V([0, 0, 0]), w: V([0, 0, 0]) }; this.group = new THREE.Group(); this.group.scale.z = side === "L" ? -1 : 1; this.holder = holder; this.group.add(holder);
    let mesh; holder.traverse((o) => { if (o.isSkinnedMesh) mesh = o; }); this.mesh = mesh; this.rig = new MasterHandRig(mesh, spec); this.pose = poseMaker();
    const m = mesh.material; if (m.roughnessMap) uniforms.uOrt.value = m.roughnessMap; for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = 8;
    this.caps = capsules(); mesh.material = skinMaterial(m.map, m.normalMap, this.caps); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
    this.of = Object.fromEntries(mesh.skeleton.bones.map((b, i) => [b.name, i])); this.W = mesh.skeleton.bones.map(() => new THREE.Matrix4()); this.inv = new THREE.Matrix4(); this.q = new THREE.Vector3();
    this.solve(); this.wrist0 = this.W[this.of.wrist].clone().invert(); this.wristM = new THREE.Matrix4();
    const ref = (s) => { const [name, at] = s.split("@"); if (!at) return { j: this.of[name] }; const v = at.split(",").map(Number); return { on: name, p: new THREE.Vector3(v[0], v[2], -v[1]).divideScalar(1000) }; };
    this.list = CAPSULES.map(([a, b, ra, rb]) => [ref(a), ref(b), ra / 1000, rb / 1000]); if (!mesh.geometry.attributes.aOwn) this.shade();
  }
  put(v, dx = 0, dy = 0, dz = 0) { // v: 숫자 39개, dx·dy·dz: 손자리를 옮긴 거리(mm). 손은 그대로 옮기고, 팔뚝은 손목에서 팔꿈치 쪽을 보게 한다(손목만 꺾인다)
    const { w0, a0, p0, e0, reach, follow, kx, ky } = this.limb, { R, S, p, e, d, a, w } = this.t, n = Math.hypot(v[0], v[1], v[2]);
    R.setFromAxisAngle(a.set(v[0], v[1], v[2]).divideScalar(n || 1), n * DEG); p.copy(w0).applyQuaternion(R); p.x += v[3]; p.y += v[4]; p.z += v[5];      // 옮기기 전의 손목
    const ex = e0.x + kx * dx, ey = e0.y + ky * dy, bx = p0.x + dx, by = p0.y + dy; e.set(ex, ey, p0.z - Math.sqrt(Math.max(reach * reach - (ex - bx) ** 2 - (ey - by) ** 2, 1600))).addScaledVector(d.copy(p).sub(p0), follow);      // 팔꿈치
    p.x += dx; p.y += dy; p.z += dz; d.copy(e).sub(p).normalize(); S.setFromUnitVectors(a.copy(a0).applyQuaternion(R), d);
    const q = this.holder.quaternion.copy(S).multiply(R); this.holder.position.copy(p).sub(a.copy(w0).applyQuaternion(q)).divideScalar(1000);
    const W = R.clone().invert().multiply(S.invert()).multiply(R); if (W.w < 0) W.set(-W.x, -W.y, -W.z, -W.w); const m = Math.hypot(W.x, W.y, W.z); w.set(W.x, W.y, W.z).multiplyScalar(m > 1e-9 ? (2 * Math.atan2(m, W.w)) / m / DEG : 0);
    this.rig.setPose(this.pose(v, w)); this.refresh();
  }
  solve() { // 관절의 자리(손 묶음에서 본 값)
    this.holder.updateWorldMatrix(true, true); this.inv.copy(this.holder.matrixWorld).invert(); this.mesh.skeleton.bones.forEach((b, i) => this.W[i].multiplyMatrices(this.inv, b.matrixWorld));
  }
  spot(r, out) { return r.on ? (r.on === "wrist" ? out.copy(r.p).applyMatrix4(this.wristM) : out.copy(r.p)) : out.setFromMatrixPosition(this.W[r.j]); }
  shade() { // 정점마다 자기를 감싼 캡슐을 적어 둔다. 그늘을 셀 때 뺀다
    this.wristM.identity(); const caps = this.list.map(([a, b, ra, rb]) => [this.spot(a, new THREE.Vector3()), this.spot(b, new THREE.Vector3()), ra, rb]), g = this.mesh.geometry, pos = g.attributes.position;
    const open = this.W[0].clone().multiply(this.mesh.skeleton.boneInverses[0]), n = pos.count, own = new Float32Array(n), along = new Float32Array(n), p = new THREE.Vector3(), c = new THREE.Vector3(), seg = new THREE.Line3();
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(open); let bits = 0; along[i] = p.z;
      caps.forEach(([a, b, ra, rb], k) => { const t = seg.set(a, b).closestPointToPointParameter(p, true); if (seg.at(t, c).distanceTo(p) < 1.45 * (ra + (rb - ra) * t)) bits |= 1 << k; }); own[i] = bits;
    }
    g.setAttribute("aOwn", new THREE.BufferAttribute(own, 1)); g.setAttribute("aAlong", new THREE.BufferAttribute(along, 1));
  }
  refresh() { // 그리기 전: 캡슐을 지금 자세로
    this.solve(); this.wristM.multiplyMatrices(this.W[this.of.wrist], this.wrist0); const { uCapA, uCapB } = this.caps;
    this.list.forEach(([a, b, ra, rb], i) => { let x = this.spot(a, this.q); uCapA.value[i].set(x.x, x.y, x.z, ra); x = this.spot(b, this.q); uCapB.value[i].set(x.x, x.y, x.z, rb); });
  }
  joint(name, out) { return out.setFromMatrixPosition(this.mesh.skeleton.bones[this.of[name]].matrixWorld); }
}
