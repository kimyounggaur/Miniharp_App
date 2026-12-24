// 3D 손 시범 화면의 뼈대. 위 막대의 모양은 앱의 .topbar, .back-btn, .volume-control을 그대로 쓴다
const SIX = [
  ["ready", "먼저 모두 올려놓기", "네 손가락을 이웃한 네 줄에 놓고 시작합니다. 손가락은 아래로, 엄지는 위로 둡니다."],
  ["pull", "당겼다 놓고 접기", "손끝이 줄을 살짝 당겼다 놓습니다. 뜯은 손가락은 손바닥으로 접고, 남은 손가락은 줄에 그대로 둡니다."],
  ["under", "올라갈 때, 엄지 아래로 넘기기", "엄지를 뜯기 전에 4번이 엄지 아래로 지나가 다음 줄을 먼저 잡습니다."],
  ["rest", "나머지를 한꺼번에 놓기", "엄지를 뜯으면 4번은 줄에 둔 채 손이 옮겨 가고, 3·2·1번이 다음 세 줄에 함께 놓입니다."],
  ["top", "맨 위에서 다시 놓기", "엄지는 가장 높은 줄에 둔 채 방금 뜯은 세 손가락을 제 줄에 다시 놓습니다. 가장 높은 음은 한 번만 뜯습니다."],
  ["over", "내려갈 때, 엄지를 위로 넘기기", "1·2·3번을 뜯고 4번만 남으면 엄지가 4번 위로 넘어가 다음 아래 줄을 먼저 잡습니다."],
];

export const MARKUP = `
<header class="topbar">
  <button id="v3back" class="back-btn" type="button" aria-label="앞 화면으로">← 뒤로</button>
  <div class="title-wrap"><h2 id="v3title">3D 손 시범</h2><p>19음 · F3~C6</p></div>
  <label class="volume-control" for="v3vol"><span aria-hidden="true">음량</span><input id="v3vol" type="range" min="0" max="1" step="0.01" aria-label="음량"></label>
</header>
<div id="stage" class="v3-stage" aria-label="3D 하프와 손">
  <canvas id="view"></canvas><div id="tags"></div><div id="now" aria-live="off"></div>
  <button type="button" id="names" aria-pressed="true">이름표</button>
  <div class="v3-seg" id="views" role="group" aria-label="보는 쪽"></div>
  <div id="wait"><span>3D 손과 하프를 불러오는 중입니다</span><div><i></i></div></div>
</div>
<div class="v3-dock">
  <div id="cells" role="group" aria-label="계이름과 손가락 번호"></div>
  <input type="range" id="scrub" min="0" max="1" step="0.01" value="0" aria-label="움직임을 끌어서 넘겨 보기">
  <div class="v3-seg v3-wide" id="mode" role="group" aria-label="손"></div>
  <div class="v3-row">
    <button type="button" id="play" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg><span>연주</span></button>
    <button type="button" class="v3-open" data-sheet="pick" aria-expanded="false"><small id="v3way">계이름 ▴</small><b id="v3sum">한 옥타브</b></button>
    <button type="button" class="v3-open" data-sheet="set" aria-expanded="false"><small>빠르기·배우기 ▴</small><b id="v3tempo">보통</b></button>
  </div>
</div>
<section id="sheet-pick" class="v3-sheet" aria-label="계이름 고르기" hidden>
  <div class="v3-head"><h3>어디서 어디까지</h3><button type="button" class="v3-close">닫기</button></div>
  <p id="range" aria-live="polite"></p>
  <div class="v3-seg v3-wide" id="way" role="group" aria-label="방향"></div>
  <div class="v3-seg v3-wide" id="ready" role="group" aria-label="자주 쓰는 계이름"></div>
  <div id="rail"><div id="strings" aria-hidden="true"></div><input type="range" id="lo" min="0" step="1" aria-label="첫 줄"><input type="range" id="hi" min="0" step="1" aria-label="끝 줄"></div>
  <p id="no" hidden>양손 함께는 한 옥타브 떨어진 줄이 모두 있을 때 고를 수 있습니다.</p>
</section>
<section id="sheet-set" class="v3-sheet" aria-label="빠르기와 배우기" hidden>
  <div class="v3-head"><h3>빠르기</h3><button type="button" class="v3-close">닫기</button></div>
  <div class="v3-seg v3-wide" id="tempo" role="group" aria-label="빠르기"></div>
  <button type="button" class="v3-flip" id="slow" aria-pressed="false">4배 느린 동작</button>
  <h3>멈춰서 볼 여섯 순간</h3>
  <ol class="v3-six">${SIX.map(([k, title, text]) => `<li><button type="button" data-stop="${k}"><b>${title}</b><span>${text}</span></button></li>`).join("")}</ol>
  <p class="v3-credit">3D에서 줄을 톡 누르면 그 줄이 울립니다. 끌면 보는 쪽이 돌아갑니다.</p>
  <p class="v3-credit">손가락 번호는 네 음씩 4·3·2·1로 묶고 엄지가 묶음의 가장 높은 음을 맡도록 정한 것으로, 강사 확인 전입니다. 하프는 일반 규격(19현, 줄 간격 14mm)으로 새로 만든 모델입니다. 손 모양은 Meta MHR(Apache License 2.0)을 고쳤고, 피부 사진은 Microsoft Rocketbox(MIT)입니다. 3D는 three.js(MIT)로 그립니다. <a href="view3d/LICENSES.txt" target="_blank" rel="noopener">라이선스 전문</a></p>
</section>`;
