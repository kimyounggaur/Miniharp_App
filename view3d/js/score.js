// 계이름 하나의 일정: 손가락 배정, 두 손이 맡는 묶음, 시간마다의 동작과 손자리. 시간은 초이고 첫 음이 0초다.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (t) => { t = clamp(t, 0, 1); return t * t * t * (10 - 15 * t + 6 * t * t); };
const EASY = 2.42, WAIT = 0.12, EARLY = 0.22, SHORT = 0.16; // 여유 있게 옮기는 데 드는 시간, 접은 채 머무는 시간, 미리 놓아 두는 시간, 옮긴 직후 당기는 최소 시간(초)
const UNDER = 0.75, TURN = 0.9; // 넘기는 동작, 넘긴 뒤 나머지를 놓는 동작의 가장 긴 시간(초). 빠른 곡에서는 줄어든다

// 묶음 나누기. 엄지가 묶음에서 가장 높은 음을 맡고, 끝은 4-3-2-1로 맺는다. 네 음으로 나누어떨어지지 않으면 짧은 묶음(2~3음)을 마지막 묶음 앞에 둔다.
// 내려갈 때는 올라갈 때의 묶음을 거꾸로 밟는다. 교재의 규칙을 받으면 이 함수만 바꾼다
export function sizes(n) {
  if (n <= 4) return [n]; const q = Math.floor(n / 4), m = n % 4, four = (k) => Array(k).fill(4);
  return m === 0 ? four(q) : m > 1 ? [...four(q - 1), m, 4] : q === 1 ? [2, 3] : [...four(q - 2), 2, 3, 4];
}

export const OCT = 7;
export function canBoth(a, b, count) { return b + OCT < count ? 0 : a - OCT >= 0 ? -OCT : null; } // 왼손이 맡을 자리(그대로 또는 한 옥타브 아래)

// 묶음 하나: r 손가락 수, s 가장 낮은 줄, i 손자리(4번이 놓일 줄), dir 1 올라가기 · -1 내려가기, notes·fs 뜯는 차례대로의 줄과 손가락(0 = 4번 … 3 = 1번), link 같은 손의 앞 묶음에서 이어지는 방법
export function makePlan(mode, a, b, count, way = "up") { // a, b: 가장 낮은 줄과 가장 높은 줄(0 = 그 하프의 첫 줄). way: up 올라가기, down 내려가기, round 오르내리기(가장 높은 음은 한 번)
  const n = b - a + 1, alone = mode === "turn" && n <= 4, near = canBoth(a, b, count) ?? 0;
  const lay = (from, hand) => { let s = from; return sizes(n).map((r, k) => { const g = { r, s, i: s + r - 4, spot: k, hand }; s += r; return g; }); };
  const run = (low) => { // low: 낮은 묶음부터 늘어놓은 자리. 올라갔다가 내려오는 차례로 편다
    const out = [], up = (g, top) => ({ ...g, dir: 1, notes: Array.from({ length: top ? g.r - 1 : g.r }, (_, k) => g.s + k) }), down = (g) => ({ ...g, dir: -1, notes: Array.from({ length: g.r }, (_, k) => g.s + g.r - 1 - k) });
    if (way !== "down") low.forEach((g, k) => out.push(up(g, way === "round" && k === low.length - 1))); if (way !== "up") [...low].reverse().forEach((g) => out.push(down(g)));
    let beat = 0; const past = {}; out.forEach((g, k) => {
      g.k = k; g.beat = beat; beat += g.notes.length; g.fs = g.notes.map((s) => s - g.i); const p = past[g.hand]; past[g.hand] = g; if (!p) return;
      if (p.dir > 0 && g.dir < 0 && p.i === g.i && k && out[k - 1] === p) g.link = "again"; else if (mode !== "turn" && p.dir === g.dir) g.link = g.dir > 0 ? "under" : "over";
    }); return out;
  };
  const hands = {}; let groups; // 양손 번갈아: 묶음마다 손을 바꾼다. 네 음까지는 왼손이 뜯고 오른손이 한 옥타브 위를 뜯는다
  if (mode === "both") { hands.L = run(lay(a + near, "L")); hands.R = run(lay(a + near + OCT, "R")); groups = hands.L; }
  else { groups = run(alone ? [...lay(a + near, "L"), ...lay(a + near + OCT, "R").map((g) => ({ ...g, spot: 1 }))] : lay(a, mode === "left" ? "L" : "R").map((g, k) => (mode === "turn" ? { ...g, hand: k % 2 ? "R" : "L" } : g))); for (const g of groups) (hands[g.hand] ??= []).push(g); }
  const notes = groups.flatMap((g) => g.notes.map((s, j) => ({ s, beat: g.beat + j, f: g.fs[j], g: g.k, hand: g.hand })));
  return { mode, way, a, b, hands, groups, notes, under: mode !== "turn", cycle: 4 * Math.ceil((notes.length + 3) / 4) }; // under: 이웃한 묶음을 넘겨 잇는다. 양손을 번갈아 쓰면 손을 떼어 옮길 시간이 있다
}

// 한 손이 계이름을 넘기며 오르내리는 동안의 손 높이. 줄을 붙든 손끝이 미끄러지지 않으려면 줄 하나마다 똑같이 올라가야 한다. 자리마다 정한 높이(rise)에 가장 가까운 곧은 선을 고른다
export function slope(D, list) { // low·high·first: 자리마다 하프 몸통에 닿지 않는 높이의 범위(자리 -2부터). first는 첫 묶음처럼 넘어오지 않고 바로 놓는 자리의 위쪽 끝이다
  const { step, low, high, first } = D.under, is = [...new Set(list.map((g) => g.i))].sort((x, y) => x - y), lo = Math.max(...is.map((i) => low[i + 2] - step * i)), hi = Math.min(...is.map((i, n) => (n ? high : first)[i + 2] - step * i));
  return Math.min(hi, Math.max(lo, is.reduce((a, i) => a + D.rise[i + 3] - step * i, 0) / is.length));
}

export class Show {
  constructor(D, plan, bpm, loop) {
    this.D = D; this.plan = plan; this.bpm = bpm; this.loop = loop; this.sec = 60 / bpm; this.tp = clamp(0.36 * this.sec, 0.2, 0.42); this.memo = {};
    const hs = Object.keys(plan.hands); this.start = Math.min(...hs.map((h) => this.part(h, 0).P)) - D.place - EARLY; this.end = Math.max(...hs.map((h) => this.part(h, plan.hands[h].length - 1).go.at(-1))) + D.close + WAIT + D.lift;
  }
  // ---- 손 h의 m번째 묶음이 소리 나는 때 hit, 손가락이 접히기 시작하는 때 go(줄은 그 직후에 놓인다)
  beats(h, m) {
    const G = this.plan.hands[h], N = G.length, c = Math.floor(m / N), k = m - c * N, g = G[k], n = G[k + 1], t0 = (c * this.plan.cycle + g.beat) * this.sec, hit = g.notes.map((_, j) => t0 + j * this.sec), D = this.D, V = D.down;
    const go = hit.map((t, j) => t - (g.dir > 0 ? D.release[g.fs[j]] : V.release[j + 1] ?? 0)), last = g.notes.length - 1;
    if (n?.link === "under") go[last] = hit[last] - D.under.release[n.r]; else if (g.dir < 0) go[last] = hit[last] - (n?.link === "over" ? V.cross[`${g.r}${n.r}`] : V.end[g.r]); // 다음 묶음으로 넘길 때는 줄을 놓는 때가 조금 다르다
    return { g, hit, go };
  }
  // ---- 손 h의 m번째 묶음: hit, go, 당기기가 시작하는 때 P, 앞 묶음에서 옮겨 오는 방법 how
  part(h, m) {
    const G = this.plan.hands[h], N = G.length; if (m < 0 || (m >= N && !this.loop)) return null; const key = h + m; if (this.memo[key]) return this.memo[key];
    const { g, hit, go } = this.beats(h, m), D = this.D, r = g.r, V = D.down; let tp = this.tp, how = "place", ts = 0, len = 0, i0 = g.i, tc = 0, lc = 0, pace = 1, from = null; const seg = (name) => D.segs[name].dur;
    if (m > 0) {
      const p = this.beats(h, m - 1), b = (from = p.g), link = m % N ? g.link : ""; i0 = b.i; ts = p.go.at(-1);
      if (link) { how = link; tp = Math.max(SHORT, 0.7 * tp); len = Math.min(go[0] - tp - ts, TURN); if (link !== "again") { tc = p.go.at(-2); lc = Math.min(ts - this.tp - tc, UNDER); } }      // tc: 앞 묶음의 끝에서 두 번째 손가락이 줄을 놓는 때. 그때부터 lc초 동안 넘긴다
      else if (go[0] - tp - ts >= EASY) how = "easy";
      else if (b.dir > 0 && g.dir > 0) { how = "quick"; tp = Math.max(SHORT, 0.7 * tp); len = Math.min(go[0] - tp - ts, 1); }
      else { how = "easy"; tp = Math.max(SHORT, 0.7 * tp); pace = clamp((go[0] - tp - ts - D.close) / (EASY - D.close), 0.25, 1); }      // 시간이 모자라면 접은 뒤의 동작을 그만큼 빠르게 한다
    }
    const P = go[0] - tp, all = [0, 1, 2, 3].map((f) => (f < 4 - r ? Infinity : how === "quick" ? ts + len - 0.07 * (len / D.shift.dur) : P - 0.36 * pace));      // 손끝이 줄에 닿아 울림이 멎는 때(손가락마다)
    if (how === "under") { all.fill(this.when(D.under.touch.turn, len, seg("turn" + r)) + ts, 5 - r); all[4 - r] = tc + this.when(D.under.touch.cross, lc, seg("cross" + r)); }
    if (how === "over") { all.fill(this.when(V.touch.back, len, seg(`back${from.r}${r}`)) + ts, 4 - r, 3); all[3] = tc + this.when(V.touch.over, lc, seg("over" + from.r)); }
    if (how === "again") { all.fill(this.when(V.touch.again, len, seg("again" + r)) + ts, 4 - r, 3); all[3] = ts; }
    return (this.memo[key] = { h, m, g, from, hit, go, tp, how, ts, len, tc, lc, pace, i0, i1: g.i, P, touch: Math.min(...all), all });
  }
  when(y, len, dur) { let a = 0, b = len; for (let k = 0; k < 24; k++) { const u = (a + b) / 2; if (this.warp(u, len, dur, this.D.under.head) < y) a = u; else b = u; } return b; } // 자료의 시각 y가 실제로 오는 때
  // 넘겨서 이어지는 다음 묶음(없으면 null). 한 음만 뜯어 볼 때는 넘기지 않는다
  next(q) { if (this.solo?.m === q.m) return null; const n = this.part(q.h, q.m + 1); return n && (n.how === "under" || n.how === "over") ? n : null; }
  ride(seg, x) { const kind = seg.replace(/\d+$/, ""), r = seg[kind.length], k = (kind === "over" || kind === "dpullx" || kind === "back" ? this.D.down : this.D.under).ride[r], dur = this.D.segs[seg].dur; return kind === "cross" || kind === "over" ? k * smooth(x / dur) : kind === "turn" || kind === "back" ? k + (1 - k) * smooth(x / dur) : k; } // 넘기는 구간에서 손자리가 옮겨 간 정도
  fold(q) { return q.g.dir > 0 ? "close" + (q.g.fs.at(-1) + 1) : "dend" + q.g.r; } // 묶음의 마지막 손가락을 접는 구간
  // ---- 시간 t에 손 h가 하는 일. seg·x: 움직임 자료의 구간과 시간, i0 → i1로 a만큼 옮겨 온 손자리, i: 지금 줄에 닿는 묶음의 자리, fix: 쓰지 않는 손가락을 접어 둔 값으로 바꿀 묶음의 크기(Motion.pose)
  hand(h, t) {
    const N = this.plan.hands[h].length; let m = this.loop ? Math.max(0, (Math.floor(t / this.sec / this.plan.cycle) - 1) * N) : 0;
    for (; ; m++) {
      const q = this.part(h, m); if (!q) break; if (t < q.go.at(-1)) return this.inside(q, t);
      if (this.solo?.m === m) return { q, i0: q.i1, i1: q.i1, a: 0, i: q.i1, j: q.g.notes.length - 1, seg: this.fold(q), x: Math.min(t - q.go.at(-1), this.D.close), act: "close" };      // 한 음만 뜯을 때: 마지막 손가락을 접고 그대로 있는다
    }
    const D = this.D, q = this.part(h, N - 1), x = t - q.go.at(-1), one = { q, i0: q.i1, i1: q.i1, a: 0, i: q.i1, j: q.g.notes.length - 1 };
    return x < D.close + WAIT ? { ...one, seg: this.fold(q), x: Math.min(x, D.close), act: "close" } : { ...one, seg: "raise4", x: Math.min(x - D.close - WAIT, D.lift), act: "raise", over: true };
  }
  inside(q, t) {
    const D = this.D, g = q.g, r = g.r, K = g.notes.length, up = g.dir > 0, here = { q, i0: q.i1, i1: q.i1, a: 0, i: q.i1 }, fix = !up && r < 4 ? r : 0, name = (kind, j) => (up ? kind + (g.fs[j] + 1) : "d" + kind + (j + 1)), put = up || r === 4 ? "place" + r : "dplace" + r;
    if (t >= q.P) {
      const n = K > 1 && t >= q.go[K - 2] ? this.next(q) : null;
      if (n) { // 끝에서 두 번째 손가락을 뜯은 뒤. 올라갈 때는 다음 묶음의 첫 손가락을 엄지 아래로, 내려갈 때는 엄지를 남은 손가락 위로 넘겨 줄에 놓고, 그대로 둔 채 남은 손가락으로 당긴다
        const a = up ? "cross" + n.g.r : "over" + r, b = up ? "pullx" + n.g.r : "dpullx" + r, two = { q, n, i0: q.i1, i1: n.i1, i: q.i1 }, p = q.go[K - 1] - this.tp;
        if (t < p) { const x = this.warp(t - n.tc, n.lc, D.segs[a].dur, D.under.head); return { ...two, a: this.ride(a, x), seg: a, x, act: up ? "cross" : "over", j: K - 2 }; }
        return { ...two, a: this.ride(b, 0), seg: b, x: clamp((t - p) / this.tp, 0, 1) * D.pull, act: "pull", j: K - 1 };
      }
      for (let j = 0; j < K; j++) {
        const tp = j ? this.tp : q.tp; if (t < q.go[j]) return { ...here, fix, seg: name("pull", j), x: clamp((t - q.go[j] + tp) / tp, 0, 1) * D.pull, act: "pull", j };
        if (t < q.go[j] + D.close) return { ...here, fix, seg: name("close", j), x: t - q.go[j], act: "close", j };
        if (j < K - 1 && t < q.go[j + 1] - this.tp) return { ...here, fix, seg: name("pull", j + 1), x: 0, act: "hold", j: j + 1 };
      }
    }
    const u = t - q.ts, seg = { under: "turn" + r, over: `back${q.from?.r}${r}`, again: "again" + r }[q.how];
    if (seg) { const x = this.warp(u, q.len, D.segs[seg].dur, D.under.head); return { q, i0: q.i0, i1: q.i1, a: q.how === "again" ? 0 : this.ride(seg, x), seg, x, act: u >= q.len ? "hold" : { under: "turn", over: "back", again: "again" }[q.how], i: q.i1, j: -1 }; }
    const k = q.pace, x = (t - q.P) / k + D.place + EARLY; if (q.how === "place") return { ...here, seg: put, x: clamp(x, 0, D.place), act: "place", j: -1 };
    const go = { q, i0: q.i0, i1: q.i1, j: -1 };
    if (q.how === "quick") {
      const y = this.warp(u, q.len), [m0, m1] = D.shift.move; return { ...go, seg: "shift" + r, x: y, a: smooth((y - m0) / (m1 - m0)), i: y < D.shift.head ? q.i0 : q.i1, act: u >= q.len ? "hold" : "shift", old: y < D.shift.head };
    }
    const w = u < D.close ? u : D.close + (u - D.close) / k, w0 = D.close + WAIT + 0.2, w1 = Math.min(w0 + 0.7 + (Math.abs(q.i1 - q.i0) * D.spacing) / 260, D.close + (q.P - q.ts - D.close) / k - D.place - EARLY + 0.42), a = smooth((w - w0) / (w1 - w0)), end = q.from.dir > 0 ? "close4" : "dend" + q.from.r;
    if (w < D.close + WAIT) return { ...go, a: 0, seg: end, x: Math.min(w, D.close), act: "shift", i: q.i0, old: true };
    if (w < D.close + WAIT + D.lift) return { ...go, a, seg: "raise" + r, x: w - D.close - WAIT, act: "shift", i: q.i1 };
    return { ...go, a, seg: put, x: clamp(x, 0, D.place), act: x > D.place ? "hold" : "shift", i: q.i1 };
  }
  warp(u, len, dur = this.D.shift.dur, head = this.D.shift.head) { // 빠르기에 맞춰 옮기는 시간을 늘이고 줄인다. 손가락이 줄에서 빠져나오는 처음은 그대로 둔다
    if (u <= head) return Math.max(0, u); const U = len - head, V = dur - head, s = clamp((u - head) / U, 0, 1), v0 = U, v1 = 0.9 * V;
    return head + (s ** 3 - 2 * s * s + s) * v0 + (3 * s * s - 2 * s ** 3) * V + (s ** 3 - s * s) * v1;
  }
  // ---- 손의 일(at)에서 줄에 닿아 있는 손가락들: [손가락(0 = 4번 … 3 = 1번), 줄 번호, 자세를 풀 때 쓴 줄 번호]. 줄을 놓은 손가락은 빠진다
  touching(at) {
    const { seg, x, i0, i1, i } = at, kind = seg.replace(/\d+$/, ""), n = +seg[kind.length], n2 = +seg[kind.length + 1], D = this.D, R = D.release, U = D.under, V = D.down, B = D.base, out = [], put = (from, to) => { for (let f = from; f <= to; f++) out.push([f, i + f, B + f]); };
    switch (kind) {
      case "raise": return out;
      // 넘기기(올라갈 때): 엄지는 제 줄에 있고, 넘긴 손가락은 다음 자리의 가장 낮은 줄에 있다
      case "cross": case "pullx": out.push([3, i0 + 3, B + 3]); if (kind === "cross" && x < R[2]) out.push([2, i0 + 2, B + 2]); else if (kind === "pullx" || x > U.enter.cross) out.push([4 - n, i1 + 4 - n, B + 4]); return out;
      case "turn": out.push([4 - n, i1 + 4 - n, B + 4 - n]); if (x < U.release[n]) out.push([3, i0 + 3, B + 3 - n]); else if (x > U.enter.turn) for (let f = 5 - n; f < 4; f++) out.push([f, i1 + f, B + f]); return out;
      // 넘기기(내려갈 때): 남은 손가락은 앞 자리의 가장 낮은 줄에 있고, 넘긴 엄지는 그 바로 아래 줄에 있다
      case "over": case "dpullx": out.push([4 - n, i1 + 4, B + 4]); if (kind === "over" && x < V.release[n - 1]) out.push([5 - n, i1 + 5, B + 5]); else if (kind === "dpullx" || x > V.enter.over) out.push([3, i1 + 3, B + 3]); return out;
      case "back": out.push([3, i1 + 3, B + 3]); if (x < V.cross[`${n}${n2}`]) out.push([4 - n, i1 + 4, B + 4]); else if (x > V.enter.back) for (let f = 4 - n2; f < 3; f++) out.push([f, i1 + f, B + f]); return out;
      case "again": put(3, 3); if (x < R[2]) put(2, 2); else if (x > V.enter.again) put(4 - n, 2); return out;
      case "shift": if (at.old) { if (x < R[3]) put(3, 3); return out; } break;
      case "close": put(x < R[n - 1] ? n - 1 : n, 3); return out;
      case "pull": put(n - 1, 3); return out;
      case "dpull": put(4 - at.q.g.r, 4 - n); return out;
      case "dclose": put(4 - at.q.g.r, x < V.release[n] ? 4 - n : 3 - n); return out;
      case "dend": if (x < V.end[n]) put(4 - n, 4 - n); return out;
    }
    put(4 - n, 3); return out; // place, dplace, shift
  }
  // ---- 줄: 시간 t에 떨리는 줄. 놓인 뒤 지난 시간 age, 다시 손끝이 닿아 멎은 뒤 지난 시간 damp(없으면 -1)
  *near(t, before, after) { for (const h in this.plan.hands) { const N = this.plan.hands[h].length; for (let m = this.loop ? Math.max(0, (Math.floor((t - before) / this.sec / this.plan.cycle) - 1) * N) : 0; ; m++) { const q = this.part(h, m); if (!q || Math.min(q.touch, q.hit[0]) > t + after) break; yield q; } } }
  stop(s, w) { let b = Infinity; for (const q of this.near(w, 0, 6)) { const e = q.all[s - q.g.i]; if (e > w + 0.02 && e < b) b = e; } return b; }
  rings(t) {
    const out = {}; for (const q of this.near(t, 6, 0)) q.hit.forEach((w, j) => { const s = q.g.notes[j]; if (w <= t && (!out[s] || w > out[s].w)) out[s] = { w, f: q.g.fs[j], q }; });
    for (const s in out) { const o = out[s], e = (o.stop ??= this.stop(+s, o.w)); o.age = t - o.w; o.damp = t > e ? t - e : -1; }
    return out;
  }
  // ---- 지금 어느 음인지: -1 시작 전, 음의 차례, 끝나면 음의 수
  now(t) {
    const P = this.plan, c = this.loop ? Math.floor((t / this.sec + 2.2) / P.cycle) : 0, beat = t / this.sec - Math.max(0, c) * P.cycle, n = P.notes.length; let k = -1; for (let j = 0; j < n; j++) if (beat * this.sec >= P.notes[j].beat * this.sec - this.tp - 0.02) k = j;
    return k === n - 1 && beat * this.sec > P.notes[k].beat * this.sec + this.D.close + WAIT ? n : k;
  }
}
