// 3D 퀴즈. 계이름 맞히기: 빛나는 줄의 계이름 고르기. 줄 찾기: 계이름을 보고 3D에서 줄 뜯기. 손가락 번호: 3D 손이 뜯는 모습을 보고 번호 고르기.
// 문제를 고르는 부분(pool, deal, makeRound)은 화면을 쓰지 않으므로 따로 시험할 수 있다. 화면과 소리는 api로만 건드린다(main.js의 quizApi)
import { longName } from "./keys.js";

export const COUNT = 10;
export const KINDS = {
  name: ["계이름 맞히기", "3D에서 빛나는 줄을 보고 계이름을 고릅니다."],
  find: ["줄 찾기", "계이름을 보고 3D에서 그 줄을 눌러 뜯습니다."],
  finger: ["손가락 번호", "3D 손이 줄을 뜯는 모습을 보고 몇 번 손가락인지 고릅니다."],
};
const RANGES = { octave: "한 옥타브", all: "줄 전체" }, SOL = ["도", "레", "미", "파", "솔", "라", "시"], FINGERS = [[1, "엄지"], [2, "검지"], [3, "중지"], [4, "약지"]];
const josa = (word, a, b) => word + ((word.charCodeAt(word.length - 1) - 0xac00) % 28 ? a : b); // 받침이 있으면 a, 없으면 b

export function pool(strings, range) { // 문제로 낼 줄의 번호. 한 옥타브는 도(C4)부터 도(C5)까지
  const all = strings.map((_, n) => n), c = strings.findIndex((st) => st.note === "C4"); return range === "all" ? all : all.filter((n) => n >= c && n <= c + 7);
}
export function deal(list, count, random = Math.random) { // 고루 섞어 count개를 뽑는다. 다 쓰면 다시 섞고, 같은 것이 이어 나오지 않게 한다
  const out = [];
  while (out.length < count) {
    const bag = [...list]; for (let k = bag.length - 1; k > 0; k--) { const j = Math.floor(random() * (k + 1)); [bag[k], bag[j]] = [bag[j], bag[k]]; }
    if (bag.length > 1 && bag[0] === out.at(-1)) bag.push(bag.shift()); out.push(...bag);
  }
  return out.slice(0, count);
}
export function makeRound(kind, strings, range, count = COUNT, random = Math.random) { // 문제마다 n: 줄 번호. 손가락 번호 문제는 i: 네 손가락을 놓는 가장 낮은 줄, f: 뜯는 손가락(0 = 4번 … 3 = 1번), hand: 어느 손
  const all = pool(strings, range); if (kind !== "finger") return deal(all, count, random).map((n) => ({ n }));
  const at = deal(all.slice(0, -3), count, random); return deal([0, 1, 2, 3], count, random).map((f, k) => ({ i: at[k], f, n: at[k] + f, hand: random() < 0.5 ? "right" : "left" }));
}

const make = (tag, cls, text, run) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; if (tag === "button") e.type = "button"; if (run) e.onclick = run; return e; };
const row = (cls, ...kids) => { const e = make("div", cls); e.append(...kids); return e; };

export class Quiz {
  constructor(box, api) { this.box = box; this.api = api; this.kind = "name"; this.range = "octave"; this.state = ""; this.timer = 0; }
  open() { this.menu(); }
  close() { clearTimeout(this.timer); this.state = ""; this.api.mark(-1); this.api.hand(null); }

  choice(list, now, label, run) { const e = row("v3-seg v3-wide", ...list.map(([v, name]) => { const b = make("button", "", name, () => run(v)); b.setAttribute("aria-pressed", v === now); return b; })); e.setAttribute("role", "group"); e.setAttribute("aria-label", label); return e; }
  menu() {
    this.close(); this.state = "menu"; const pick = (key) => (v) => { this[key] = v; this.menu(); };
    this.box.replaceChildren(this.choice(Object.entries(KINDS).map(([k, v]) => [k, v[0]]), this.kind, "퀴즈 고르기", pick("kind")), make("p", "q-note", KINDS[this.kind][1]),
      this.choice(Object.entries(RANGES), this.range, "문제로 낼 줄", pick("range")), make("button", "q-go", `${COUNT}문제 시작`, () => this.start()));
  }
  start(items) { if (!this.api.ready()) return; this.items = items ?? makeRound(this.kind, this.api.strings(), this.range); this.k = 0; this.right = 0; this.missed = []; this.ask(); }

  ask() {
    clearTimeout(this.timer); this.state = "ask"; const q = this.items[this.k], st = this.api.strings()[q.n]; this.q = q; this.st = st; this.tried = false; this.buttons = new Map();
    const again = make("button", "v3-pill", this.kind === "finger" ? "다시 보기" : "다시 듣기", () => this.show()), head = row("q-head", make("span", "", `${this.k + 1} / ${this.items.length}`), make("span", "", `맞은 문제 ${this.right}`), make("button", "v3-pill", "그만두기", () => this.menu()));
    const text = make("p", "q-text", this.kind === "name" ? "빛나는 줄의 계이름은 무엇일까요?" : this.kind === "find" ? `${josa(longName(st), "을", "를")} 찾아 눌러 보세요.` : "몇 번 손가락으로 뜯었을까요?");
    const list = this.kind === "name" ? SOL.map((v) => [v, v]) : this.kind === "finger" ? FINGERS.map(([n, name]) => [n, `${n}번 ${name}`]) : []; const answers = row("q-answers " + this.kind, ...list.map(([v, name]) => { const b = make("button", "", name, () => this.answer(v)); this.buttons.set(v, b); return b; }));
    this.told = make("p", "q-told"); this.next = make("button", "q-next", this.k + 1 < this.items.length ? "다음 문제" : "결과 보기", () => this.forward()); this.next.hidden = true;
    this.box.replaceChildren(head, text, list.length ? answers : make("p", "q-note", "줄을 누른 채 옮기면 다른 줄로 바뀌고, 떼면 답이 됩니다."), row("q-foot", this.told, ...(this.kind === "find" ? [] : [again]), this.next)); this.api.mark(-1); this.api.hand(null); this.api.say(text.textContent); this.show();
  }
  show() { if (this.kind === "name") { this.api.mark(this.q.n); this.api.pluck(this.q.n); } if (this.kind === "finger") this.api.hand(this.q, this.state === "told"); } // 문제를 보여 준다(다시 보기)

  answer(v) { // 고른 답: 계이름 또는 손가락 번호
    if (this.state !== "ask") return; const want = this.kind === "name" ? this.st.sol : 4 - this.q.f, ok = v === want;
    for (const [k, b] of this.buttons) { b.disabled = true; if (k === want) b.classList.add("right"); else if (k === v) b.classList.add("wrong"); }
    const full = this.kind === "name" ? `${longName(this.st)}(${this.st.note})` : `${want}번 ${FINGERS[want - 1][1]}`; this.tell(ok, ok ? `맞았습니다. ${full}입니다.` : `아닙니다. ${full}입니다.`);
  }
  tap(n) { // 3D에서 줄을 눌렀다. 줄 찾기 문제의 답이 되고, 그 밖에는 소리만 난다
    this.api.pluck(n); if (this.kind !== "find" || this.state !== "ask") return; const got = this.api.strings()[n];
    if (n !== this.q.n && got.sol === this.st.sol) { this.told.textContent = `${josa(got.sol, "은", "는")} 맞지만 ${longName(got) === got.sol ? "가운데 " + got.sol : longName(got)}입니다. 다른 옥타브에서 찾아보세요.`; return; } // 옥타브만 다르면 한 번 더 찾게 한다
    const ok = n === this.q.n; if (!ok) this.api.mark(this.q.n); this.tell(ok, ok ? `맞았습니다. ${longName(this.st)}(${this.st.note})입니다.` : `누른 줄은 ${longName(got)}입니다. ${josa(longName(this.st), "은", "는")} 빛나는 줄입니다.`);
  }
  tell(ok, text) {
    this.state = "told"; if (ok) this.right++; else this.missed.push(this.q); this.told.textContent = (ok ? "✓ " : "✕ ") + text; this.told.classList.add(ok ? "right" : "wrong"); this.api.say(text); this.next.hidden = false; this.next.focus({ preventScroll: true });
    if (this.kind === "finger") this.api.hand(this.q, true, true); if (ok) this.timer = setTimeout(() => this.forward(), 1700); // 맞으면 저절로 넘어간다
  }
  forward() { if (this.state !== "told") return; clearTimeout(this.timer); this.k++; if (this.k < this.items.length) this.ask(); else this.done(); }
  done() {
    this.close(); this.state = "done"; const n = this.items.length, miss = this.missed, list = this.api.strings(), names = [...new Set(miss.map((q) => (this.kind === "finger" ? `${4 - q.f}번 ${FINGERS[3 - q.f][1]}` : longName(list[q.n]))))];
    const text = make("p", "q-text", `${n}문제 가운데 ${this.right}문제를 맞혔습니다.`), buttons = [make("button", "q-go", `새로 ${COUNT}문제`, () => this.start())]; if (miss.length) buttons.unshift(make("button", "q-go q-soft", "틀린 문제 다시", () => this.start(miss)));
    this.box.replaceChildren(text, make("p", "q-note", miss.length ? "틀린 문제: " + names.join(", ") : "모두 맞혔습니다."), row("q-pair", ...buttons), make("button", "v3-pill", "다른 퀴즈 고르기", () => this.menu())); this.api.say(text.textContent); buttons.at(-1).focus({ preventScroll: true });
  }
  key(digit) { // 숫자키로 답하기: 계이름은 1~7, 손가락은 1~4. 답으로 썼으면 true
    if (this.state !== "ask" || this.kind === "find") return false; const v = this.kind === "name" ? SOL[digit - 1] : digit; if (!this.buttons.has(v)) return false; this.answer(v); return true;
  }
}
