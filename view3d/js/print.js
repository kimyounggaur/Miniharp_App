// 운지표 인쇄. A4 세로 한 장을 만들어 화면에 미리 보이고, 단추를 누르면 브라우저의 인쇄 창을 연다(거기서 PDF로 저장할 수도 있다).
// 3D 그림은 main.js의 picture()가 떠 준다. 이름표는 그림 위에 글자로 얹어서 또렷하게 찍힌다. 모양은 view3d.css의 .pr- 규칙에 있다
import { figure, longName } from "./keys.js";

const make = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const mark = (cls, text, [x, y]) => { const e = make("span", cls, text); e.style.left = x.toFixed(2) + "%"; e.style.top = y.toFixed(2) + "%"; return e; };
const inside = ([x, y], edge = 2) => x > edge && x < 100 - edge && y > edge && y < 100 - edge;
const photo = (src, alt) => { const e = make("img"); e.src = src; e.alt = alt; return e; };
const NAMES = [[1, "엄지"], [2, "검지"], [3, "중지"], [4, "약지"]];

function head(title, note) { return make("header", "pr-head", make("h2", "", title), make("p", "", note)); }
function legend() { return make("ul", "pr-legend", ...NAMES.map(([n, name]) => make("li", "", make("b", "", String(n)), name))); }
function number(note) { const f = figure(note), e = make("span", "pr-fig", String(f.digit)); if (f.dots) e.classList.add(f.dots > 0 ? "up" : "down"); if (f.dots > 1) e.classList.add("two"); return e; } // 숫자보 한 글자

function strip(info, plan, on = -1) { // 계이름과 손가락 번호를 묶음마다 이어 적는다. on: 진하게 할 음의 차례
  const box = make("div", "pr-strip"); let k = 0;
  for (const g of plan.groups) { const cells = g.notes.map((n) => { const c = k++, st = info.list[n]; return make("span", st.color + (c === on ? " on" : ""), make("b", "", st.sol), make("i", "", String(info.digits[plan.notes[c].f].n))); }), w = make("div", "pr-hold", make("div", "", ...cells)); if (info.mode === "turn") w.append(make("em", "", g.hand === "L" ? "왼손" : "오른손")); box.append(w); }
  return box;
}
function table(info) { // 줄마다 계이름, 음이름, 숫자보
  const row = (title, fill) => { const tr = make("tr", "", make("th", "", title)); info.list.forEach((st, n) => { const td = make("td", st.color); td.append(fill(st, n)); tr.append(td); }); return tr; };
  return make("table", "pr-notes", row("줄", (_, n) => String(n + 1)), row("계이름", (st) => st.sol), row("음이름", (st) => st.note), row("숫자보", (st) => number(st.note)));
}
const both = (info) => (info.mode === "both" ? " (오른손은 왼손보다 한 옥타브 위)" : "");

export function chartPage(info, harp, hand, low) { // harp: 하프 전체 그림, hand: 손을 올려놓은 그림, low: 그 손이 놓인 자리 { side, from }
  const big = make("figure", "pr-harp", photo(harp.src, `${info.harp}음 미니하프`)), small = make("figure", "pr-hand", photo(hand.src, "네 손가락을 줄에 올려놓은 손"));
  info.list.forEach((st, n) => big.append(mark("pr-name " + st.color, st.sol, harp.at(st.x, st.y1 + 40 + (n % 2) * 16, -9)))); // 이웃한 이름이 겹치지 않게 위아래로 엇갈려 적는다
  hand.tips[low.side]?.at.forEach((p, f) => small.append(mark("pr-num", String(info.digits[f].n), hand.at(p[0] + (low.side === "L" ? -9 : 9), p[1], p[2]))));
  for (let n = low.from; n < low.from + 4; n++) { const st = info.list[n], at = hand.at(st.x, Math.min(st.y1 - 20, 470)); at[1] = Math.max(at[1], 5); small.append(mark("pr-name big " + st.color, st.sol, at)); }
  const side = make("div", "pr-side", make("h3", "", "손가락 번호"), small, legend(), make("h3", "", `${info.hand} · ${info.span}`), make("h4", "", "올라가기"), strip(info, info.up), make("h4", "", "내려가기"), strip(info, info.down));
  const first = info.list[0], last = info.list.at(-1), page = make("article", "pr-page", head(`미니하프 ${info.harp}음 운지표`, `${first.note}~${last.note} · 다장조 · 빨간 줄은 도, 파란 줄은 파`), make("div", "pr-body", big, side), table(info), make("footer", "", `손가락 번호는 네 음씩 4·3·2·1로 묶은 배정입니다.${both(info)}`)); page.dataset.name = `미니하프 ${info.harp}음 운지표`; return page;
}

export function nowPage(info, pic, { k, note, near, text, plan, shown }) { // 지금 보고 있는 손 모양. k, note: 붉게 표시된 음(손을 옮기는 중이면 없다), near: 손을 가까이 보는가(하프 전체를 볼 때는 번호를 적지 않는다), text: 그때 화면에 적힌 말
  const st = note && info.list[note.s], d = note && info.digits[note.f], pair = info.mode === "both", title = note ? `${longName(st)} (${st.note}) · ${d.n}번 ${d.name}` : text, box = make("figure", "pr-now", photo(pic.src, title)), top = Math.max(...Object.values(shown).map((q) => q.y)) + 452;
  const W = 1.9, H = 1.9 * pic.tall, put = [], hot = (n) => Boolean(note) && (n === note.s || (pair && n === note.s + 7)); // 그림 안의 자리(%)를 종이의 mm로 바꾸는 배수(그림 너비 190mm), 이미 놓은 것들
  const nums = near ? Object.entries(pic.tips).flatMap(([side, t]) => t.at.map((p, f) => { const at = pic.at(...p); return { f, side, x: (at[0] + (t.back ? 0 : 3.4)) * W, y: at[1] * H }; }).filter((e) => e.f >= 4 - (shown[side]?.r ?? 4))) : [];
  for (let k = 0; k < 12; k++) nums.forEach((a, i) => nums.slice(0, i).forEach((b) => { let dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy); if (d >= 6.2) return; if (d < 0.1) { dx = 0; dy = d = 1; } const m = Math.max(0, 6.2 - d) / 2 / d; a.x += dx * m; a.y += dy * m; b.x -= dx * m; b.y -= dy * m; })); // 겹친 번호를 서로 밀어낸다
  for (const { f, side, x, y } of nums) if (inside([x / W, y / H])) { put.push([x, y, 5.6, 5.6]); box.append(mark("pr-num" + (note && f === note.f && (pair || side === note.hand) ? " on" : ""), String(info.digits[f].n), [x / W, y / H])); }
  const line = (q) => { const y = Math.min(q.y1 - 20, top), a = pic.at(q.x, y), b = pic.at(q.x, y - 100); return (down) => [a[0] + ((b[0] - a[0]) * down) / (b[1] - a[1]), Math.max(a[1], 4) + down]; }; // 줄을 따라 종이에서 down(%)만큼 내려온 자리
  const names = info.list.map((q, n) => ({ q, n, at: line(q) })).filter((e) => inside(e.at(0))), tight = names.some((e, m) => m && Math.abs(e.at(0)[0] - names[m - 1].at(0)[0]) * W < 6.5), held = Object.values(shown).flatMap((h) => [0, 1, 2, 3].filter((f) => f >= 4 - h.r).map((f) => h.i + f));
  // 비스듬히 봐서 이웃한 이름이 겹치는 쪽에서는 손가락이 놓인 줄만 적고, 겹치면 줄을 따라 내려 적는다
  for (const e of tight ? names.filter((e) => held.includes(e.n)).sort((a, b) => hot(b.n) - hot(a.n) || (a.n % 2) - (b.n % 2) || a.n - b.n) : names) {
    let down = 0, at = e.at(0); for (let k = 0; k < 24; k++) { const o = put.find((o) => Math.abs(o[0] - at[0] * W) < (o[2] + 6.4) / 2 && Math.abs(o[1] - at[1] * H) < (o[3] + 5.2) / 2); if (!o) break; down += (o[1] + (o[3] + 5.3) / 2) / H - at[1]; at = e.at(down); }
    put.push([at[0] * W, at[1] * H, 6.4, 5.2]); box.append(mark("pr-name big " + e.q.color + (hot(e.n) ? " on" : ""), e.q.sol, at));
  }
  const page = make("article", "pr-page", head(title, `미니하프 ${info.harp}음 · ${info.hand} · ${info.span} ${info.wayName}`), box, strip(info, plan, k), legend(), make("footer", "", `손가락 번호는 네 음씩 4·3·2·1로 묶은 배정입니다.${both(info)}`)); page.classList.add("one"); page.dataset.name = `미니하프 ${info.harp}음 ${title}`; return page;
}

export function preview(page, done) { // 미리보기를 띄운다. 인쇄할 때는 이 종이만 찍힌다
  document.getElementById("printSheet")?.remove(); const title = document.title, go = make("button", "pr-go", "인쇄 · PDF 저장"), no = make("button", "pr-no", "닫기"), wrap = make("div", "pr-wrap", page), box = make("div", "", make("div", "pr-bar", no, go), wrap); box.id = "printSheet"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "인쇄 미리보기"); go.type = no.type = "button";
  const fit = () => { const k = Math.min(1, (box.clientWidth - 20) / page.offsetWidth); page.style.transform = `scale(${k})`; wrap.style.width = page.offsetWidth * k + "px"; wrap.style.height = page.offsetHeight * k + "px"; };
  const shut = () => { removeEventListener("resize", fit); removeEventListener("keydown", keys, true); document.title = title; box.remove(); done?.(); }, keys = (e) => { if (e.code === "Escape") { e.stopPropagation(); shut(); } if (e.code === "Tab") { const on = document.activeElement === go ? no : go; e.preventDefault(); on.focus(); } };
  no.onclick = shut; go.onclick = () => { document.title = page.dataset.name; window.print(); }; // 문서 제목이 PDF 파일의 이름이 된다
  go.disabled = true; Promise.all([...page.querySelectorAll("img")].map((i) => i.decode().catch(() => {}))).then(() => { go.disabled = false; go.focus({ preventScroll: true }); }); // 그림이 다 풀린 뒤에 누를 수 있다
  addEventListener("afterprint", () => { document.title = title; }, { once: true }); document.body.append(box); fit(); addEventListener("resize", fit); addEventListener("keydown", keys, true); no.focus({ preventScroll: true });
}
