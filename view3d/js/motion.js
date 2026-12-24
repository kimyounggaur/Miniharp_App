// 움직임 자료(data/motion.json) 읽기. 구간: place4~1(올려놓기), shift4~1(옮기기), pull1~4, close1~4, raise4~1(떼기), 올라갈 때 넘기기 cross·pullx·turn4~2,
// 내려가기 dplace3~2, dpull1~4, dclose1~3, dend4~2(마지막 접기), 넘기기 over·dpullx4~2, back44~24, 돌아설 때 again4~2. 끝의 숫자는 묶음의 음 수 또는 뜯는 차례다(back은 앞 묶음과 다음 묶음).
// 한 장면은 숫자 39개: 손 방향 3(도), 손 자리 3(mm), 손가락 21(도), 줄 밀림 4×(x, z), 줄에 닿은 높이 4.
export const CH = 39, PUSH = 27, TOUCH = 35;
const F = ["index-finger", "middle-finger", "ring-finger", "pinky-finger"];

export class Motion {
  constructor(d) {
    this.d = d; this.seg = {};
    for (const [name, s] of Object.entries(d.segs)) {
      const q = new Uint16Array(Uint8Array.from(atob(s.q), (c) => c.charCodeAt(0)).buffer), v = new Float32Array(q.length);
      for (let i = 0; i < q.length; i++) v[i] = q[i] * s.st[i % CH] + s.lo[i % CH];
      this.seg[name] = { hz: s.hz, n: s.n, dur: s.dur, v };
    }
  }
  at(name, t, out = new Float32Array(CH)) {
    const s = this.seg[name], f = Math.min(Math.max(t * s.hz, 0), s.n - 1), i = Math.min(Math.floor(f), s.n - 2), a = f - i, p = i * CH;
    for (let c = 0; c < CH; c++) out[c] = s.v[p + c] + (s.v[p + CH + c] - s.v[p + c]) * a;
    return out;
  }
  pose(at, out) { const x = this.at(at.seg, at.x, out); if (at.fix) for (const [c, v] of this.d.down.fold[at.fix]) x[c] = v; return x; } // 손의 일(score.js의 hand) 하나의 숫자. 세 음, 두 음 묶음에서 쓰지 않는 손가락은 접어 둔 값이다
}

// 숫자 39개 → 손 도우미(MasterHandRig)의 자세 형식. 손목은 팔뚝을 정한 뒤에 따로 넣는다. 배열을 다시 쓴다
export function poseMaker() {
  const pose = { wrist: [0, 0, 0], "thumb-metacarpal": [0, 0, 0], "thumb-phalanx-proximal": [0, 0, 0], "thumb-phalanx-distal": [0, 0, 0] };
  for (const f of F) for (const k of ["proximal", "intermediate", "distal"]) pose[`${f}-phalanx-${k}`] = [0, 0, 0];
  return (v, w) => {
    const t = pose["thumb-metacarpal"]; pose.wrist[0] = w.x; pose.wrist[1] = w.y; pose.wrist[2] = w.z;
    F.forEach((f, i) => { const o = 6 + i * 4, p = pose[`${f}-phalanx-proximal`]; p[0] = v[o]; p[1] = v[o + 1]; pose[`${f}-phalanx-intermediate`][0] = v[o + 2]; pose[`${f}-phalanx-distal`][0] = v[o + 3]; });
    t[0] = v[22]; t[1] = v[23]; t[2] = v[24]; pose["thumb-phalanx-proximal"][0] = v[25]; pose["thumb-phalanx-distal"][0] = v[26]; return pose;
  };
}
