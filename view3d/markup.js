// 3D 운지표 화면의 뼈대. 맨 위 막대(하프, 탭, 음량, 인쇄), 3D, 탭마다 다른 아래 칸, 아래에서 올라오는 판
const SIX = [
  ["ready", "먼저 모두 올려놓기", "네 손가락을 이웃한 네 줄에 놓고 시작합니다. 손가락은 아래로, 엄지는 위로 둡니다."],
  ["pull", "당겼다 놓고 접기", "손끝이 줄을 살짝 당겼다 놓습니다. 뜯은 손가락은 손바닥으로 접고, 남은 손가락은 줄에 그대로 둡니다."],
  ["under", "올라갈 때, 엄지 아래로 넘기기", "엄지를 뜯기 전에 4번이 엄지 아래로 지나가 다음 줄을 먼저 잡습니다."],
  ["rest", "나머지를 한꺼번에 놓기", "엄지를 뜯으면 4번은 줄에 둔 채 손이 옮겨 가고, 3·2·1번이 다음 세 줄에 함께 놓입니다."],
  ["top", "맨 위에서 다시 놓기", "엄지는 가장 높은 줄에 둔 채 방금 뜯은 세 손가락을 제 줄에 다시 놓습니다. 가장 높은 음은 한 번만 뜯습니다."],
  ["over", "내려갈 때, 엄지를 위로 넘기기", "1·2·3번을 뜯고 4번만 남으면 엄지가 4번 위로 넘어가 다음 아래 줄을 먼저 잡습니다."],
];
const HARPS = [["15", "G3~G5"], ["19", "F3~C6"], ["21", "C3~B5"]];
const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const SPEAKER = "M4 9.5v5h3.6L12 18.6V5.4L7.6 9.5zM15.4 8.7a4.6 4.6 0 0 1 0 6.6M18 6.2a8.2 8.2 0 0 1 0 11.6", PRINTER = "M7 8.5V4h10v4.5M7 17H4.5V8.5h15V17H17M7 13.6h10V20H7z";

export const MARKUP = `
<header class="v3-top">
  <h1 class="sr-only">미니하프 3D 운지표</h1>
  <button type="button" id="harp" class="v3-harp" data-sheet="harp" aria-expanded="false"><b></b><i aria-hidden="true">▾</i></button>
  <div class="v3-seg v3-wide" id="tabs" role="group" aria-label="화면 고르기"></div>
  <button type="button" class="v3-icon" data-sheet="vol" aria-expanded="false" aria-label="음량" title="음량">${icon(SPEAKER)}</button>
  <button type="button" class="v3-icon" data-sheet="print" aria-expanded="false" aria-label="운지표 인쇄" title="운지표 인쇄">${icon(PRINTER)}</button>
</header>
<div id="stage" class="v3-stage">
  <canvas id="view" role="img" aria-label="3D 하프와 손"></canvas><div id="tags"></div><div id="now" aria-live="off"></div>
  <button type="button" id="names" aria-pressed="true">이름표</button>
  <div class="v3-seg" id="views" role="group" aria-label="보는 쪽"></div>
  <div id="late" role="status" hidden></div>
  <div id="wait"><span>3D 하프를 불러오는 중입니다</span><div><i></i></div></div>
</div>
<div class="v3-dock" data-dock="learn">
  <div id="cells" role="group" aria-label="계이름과 손가락 번호"></div>
  <input type="range" id="scrub" min="0" max="1" step="0.01" value="0" aria-label="움직임을 끌어서 넘겨 보기">
  <div class="v3-seg v3-wide" id="mode" role="group" aria-label="손"></div>
  <div class="v3-row">
    <button type="button" id="play" aria-pressed="false">${icon("M7 4.5v15l12-7.5z")}<span>연주</span></button>
    <button type="button" class="v3-open" data-sheet="pick" aria-expanded="false"><small id="v3way">계이름 ▴</small><b id="v3sum">한 옥타브</b></button>
    <button type="button" class="v3-open" data-sheet="set" aria-expanded="false"><small>빠르기·배우기 ▴</small><b id="v3tempo">보통</b></button>
  </div>
</div>
<div class="v3-dock" data-dock="play" hidden>
  <div id="pad" role="group" aria-label="계이름으로 줄 뜯기"></div>
  <div class="v3-hint">
    <p><span>3D 줄을 누르거나 옆으로 문질러 보세요.</span><span class="v3-keys">숫자키로도 됩니다. Shift는 높은음, Ctrl이나 Alt는 낮은음입니다.</span></p>
    <button type="button" id="flat" class="v3-pill" hidden>2D 화면</button>
  </div>
</div>
<div class="v3-dock v3-quiz" data-dock="quiz" id="quiz" hidden></div>
<section id="sheet-harp" class="v3-sheet" aria-label="하프 고르기" hidden>
  <div class="v3-head"><h2>하프 고르기</h2><button type="button" class="v3-close">닫기</button></div>
  <div class="v3-harps">${HARPS.map(([id, range]) => `<button type="button" data-harp="${id}"><i><img src="assets/harp-${id}.jpg" alt="" loading="lazy" draggable="false"></i><b>${id}음</b><span>${range}</span></button>`).join("")}</div>
  <div class="v3-flat"><p>15음과 21음은 사진으로 연주하던 2D 화면도 쓸 수 있습니다.</p><div class="v3-seg v3-wide"><button type="button" data-flat="15">15음 2D</button><button type="button" data-flat="21">21음 2D</button></div></div>
</section>
<section id="sheet-vol" class="v3-sheet" aria-label="음량" hidden>
  <div class="v3-head"><h2>음량</h2><button type="button" class="v3-close">닫기</button></div>
  <input id="v3vol" type="range" min="0" max="1" step="0.01" aria-label="음량">
</section>
<section id="sheet-print" class="v3-sheet" aria-label="운지표 인쇄" hidden>
  <div class="v3-head"><h2>운지표 인쇄</h2><button type="button" class="v3-close">닫기</button></div>
  <button type="button" class="v3-choice" data-print="chart"><b id="p-chart"></b><span>줄마다 계이름, 손가락 번호, 지금 고른 계이름의 순서를 A4 한 장에 담습니다.</span></button>
  <button type="button" class="v3-choice" data-print="now"><b id="p-now"></b><span>배우기에서 보고 있는 손 모양을 크게 담습니다.</span></button>
</section>
<section id="sheet-pick" class="v3-sheet" aria-label="계이름 고르기" hidden>
  <div class="v3-head"><h2>어디서 어디까지</h2><button type="button" class="v3-close">닫기</button></div>
  <p id="range" aria-live="polite"></p>
  <div class="v3-seg v3-wide" id="way" role="group" aria-label="방향"></div>
  <div class="v3-seg v3-wide" id="ready" role="group" aria-label="자주 쓰는 계이름"></div>
  <div id="rail"><div id="strings" aria-hidden="true"></div><input type="range" id="lo" min="0" step="1" aria-label="첫 줄"><input type="range" id="hi" min="0" step="1" aria-label="끝 줄"></div>
  <p id="no" hidden>양손 함께는 한 옥타브 떨어진 줄이 모두 있을 때 고를 수 있습니다.</p>
</section>
<section id="sheet-set" class="v3-sheet" aria-label="빠르기와 배우기" hidden>
  <div class="v3-head"><h2>빠르기</h2><button type="button" class="v3-close">닫기</button></div>
  <div class="v3-seg v3-wide" id="tempo" role="group" aria-label="빠르기"></div>
  <button type="button" class="v3-flip" id="slow" aria-pressed="false">4배 느린 동작</button>
  <h2>멈춰서 볼 여섯 순간</h2>
  <ol class="v3-six">${SIX.map(([k, title, text]) => `<li><button type="button" data-stop="${k}"><b>${title}</b><span>${text}</span></button></li>`).join("")}</ol>
  <p class="v3-credit">3D에서 줄을 톡 누르면 그 줄이 울립니다. 끌면 보는 쪽이 돌아갑니다.</p>
  <p class="v3-credit">손가락 번호는 네 음씩 4·3·2·1로 묶고 엄지가 묶음의 가장 높은 음을 맡도록 정한 것으로, 강사 확인 전입니다. 하프는 일반 규격(줄 간격 14mm)으로 새로 만든 모델입니다. 손 모양은 Meta MHR(Apache License 2.0)을 고쳤고, 피부 사진은 Microsoft Rocketbox(MIT)입니다. 3D는 three.js(MIT)로 그립니다. <a href="view3d/LICENSES.txt" target="_blank" rel="noopener">라이선스 전문</a></p>
</section>
<div id="said" class="sr-only" aria-live="polite"></div>`;
