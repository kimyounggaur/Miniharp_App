// 음 이름과 숫자키. 숫자 1~7은 도~시, Shift는 높은음(5옥타브), Ctrl은 낮은음(3옥타브)이다. 19음 하프의 가장 높은 도(C6)는 Shift+8이다.
// 윈도우 크롬은 Ctrl+숫자를 탭 바꾸기로 먼저 가져가므로 Alt+숫자도 낮은음으로 받는다
const DEGREE = { C: 1, D: 2, E: 3, F: 4, G: 5, A: 6, B: 7 }, WHERE = { 3: "낮은 ", 4: "", 5: "높은 ", 6: "가장 높은 " };

export const octave = (note) => +note.slice(1);
export const degree = (note) => DEGREE[note[0]];
export const longName = (st) => WHERE[octave(st.note)] + st.sol; // 낮은 솔, 도, 높은 레
export function shortcut(note) {
  const o = octave(note), d = degree(note);
  return o === 6 ? "Shift+8" : (o === 3 ? "Ctrl+" : o === 5 ? "Shift+" : "") + d;
}
export function noteOfKey(e) { // 누른 숫자키가 가리키는 음. 숫자키가 아니거나 뜻이 없으면 null
  const low = e.ctrlKey || e.altKey; if (e.metaKey || (e.shiftKey && low) || (e.ctrlKey && e.altKey)) return null;
  const m = /^(?:Digit|Numpad)([1-8])$/.exec(e.code); if (!m) return null;
  if (m[1] === "8") return e.shiftKey ? "C6" : null;
  return "CDEFGAB"[m[1] - 1] + (e.shiftKey ? 5 : low ? 3 : 4);
}
// 숫자보: 낮은음은 아래에, 높은음은 위에 점을 찍는다
export const figure = (note) => ({ digit: degree(note), dots: octave(note) - 4 });
