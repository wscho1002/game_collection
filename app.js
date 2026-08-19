
(() => {
  const DATA = window.COLLECTION_DATA;
  const GAME_ID = "yugioh-dm1";
  const STATE_KEY = "game-collection-archive:v1";
  const THEME_KEY = "game-collection-theme";
  const app = document.getElementById("app");
  const dialog = document.getElementById("detailDialog");
  const dialogContent = document.getElementById("dialogContent");
  const importFile = document.getElementById("importFile");

  let currentView = "home";
  let filters = { ownership: "all", kind: "all", obtain: "all", search: "", sort: "number" };

  function loadState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return { games: {} };
      const parsed = JSON.parse(raw);
      if (!parsed.games) parsed.games = {};
      return parsed;
    } catch {
      return { games: {} };
    }
  }
  let state = loadState();

  function saveState() {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  }

  function gameState(gameId) {
    if (!state.games[gameId]) state.games[gameId] = { collected: [] };
    if (!Array.isArray(state.games[gameId].collected)) state.games[gameId].collected = [];
    return state.games[gameId];
  }

  function collectedSet(gameId) {
    return new Set(gameState(gameId).collected.map(Number));
  }

  function setCollected(gameId, id, yes) {
    const set = collectedSet(gameId);
    if (yes) set.add(Number(id)); else set.delete(Number(id));
    gameState(gameId).collected = [...set].sort((a,b)=>a-b);
    saveState();
  }

  function pct(done, total) {
    return total ? ((done / total) * 100).toFixed(done === total ? 0 : 1) : "0";
  }

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, m => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"
    }[m]));
  }

  function renderHome() {
    currentView = "home";
    const cards = DATA.games.map(g => {
      const done = collectedSet(g.id).size;
      const p = pct(done, g.total);
      return `
        <article class="game-card" data-open-game="${esc(g.id)}">
          <div class="game-kicker">${esc(g.platform)} · ${esc(g.releaseYear)}</div>
          <h2>${esc(g.titleKo)}</h2>
          <div class="game-ja">${esc(g.titleJa)}</div>
          <div class="progress-row"><span>${done} / ${g.total}</span><span>${p}%</span></div>
          <div class="progress-track"><div class="progress-fill" style="width:${p}%"></div></div>
        </article>`;
    }).join("");

    app.innerHTML = `
      <section class="hero">
        <div>
          <h1>Game Collection Archive</h1>
          <p>게임별 수집 요소를 체크하고 완성률을 기록하는 개인 도감.</p>
        </div>
      </section>
      <section class="game-grid">${cards}</section>
    `;

    app.querySelectorAll("[data-open-game]").forEach(el => {
      el.addEventListener("click", () => renderGame(el.dataset.openGame));
    });
  }

  function obtainLabel(type) {
    return ({
      random_drop:"랜덤 드롭",
      victory_reward:"누적 승리 보상",
      password:"패스워드",
      communication_battle:"통신대전",
      communication_fusion:"통신융합",
      tournament_legacy:"대회 한정"
    })[type] || type;
  }

  function kindLabel(kind) {
    return kind === "monster" ? "몬스터" : kind === "spell" ? "마법" : kind;
  }

  function cardObtainTypes(card) {
    return [...new Set((card.acquisition || []).map(a => a.type))];
  }

  function cardMatches(card, owned) {
    const q = filters.search.trim().toLowerCase();
    if (q) {
      const hay = `${card.number} ${card.nameJa} ${card.nameKo}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (filters.ownership === "owned" && !owned) return false;
    if (filters.ownership === "missing" && owned) return false;
    if (filters.kind !== "all" && card.kind !== filters.kind) return false;
    if (filters.obtain !== "all" && !cardObtainTypes(card).includes(filters.obtain)) return false;
    return true;
  }

  function sortedCards(cards) {
    const out = [...cards];
    if (filters.sort === "atk") out.sort((a,b)=>(b.attack ?? -1)-(a.attack ?? -1) || a.id-b.id);
    else if (filters.sort === "def") out.sort((a,b)=>(b.defense ?? -1)-(a.defense ?? -1) || a.id-b.id);
    else if (filters.sort === "name") out.sort((a,b)=>a.nameJa.localeCompare(b.nameJa,"ja"));
    else out.sort((a,b)=>a.id-b.id);
    return out;
  }

  function imageHTML(card, cls="card-image") {
    const src = card.image?.remoteUrl || card.image?.localPath || "";
    return `<img class="${cls}" loading="lazy" src="${esc(src)}" alt="${esc(card.number+" "+card.nameJa)}"
      onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">
      <div class="img-fallback">IMAGE<br>${esc(card.number)}</div>`;
  }

  function renderCard(card, owned) {
    const types = cardObtainTypes(card);
    const meta = [];
    meta.push(`<span class="chip">${kindLabel(card.kind)}</span>`);
    if (card.kind === "monster" && card.attack != null) meta.push(`<span class="chip">ATK ${card.attack}</span>`);
    if (card.kind === "monster" && card.defense != null) meta.push(`<span class="chip">DEF ${card.defense}</span>`);
    if (types.includes("password")) meta.push(`<span class="chip">패스워드</span>`);
    else if (types.includes("communication_fusion")) meta.push(`<span class="chip">통신융합</span>`);
    else if (types.includes("tournament_legacy")) meta.push(`<span class="chip">한정</span>`);

    return `
      <article class="card-item ${owned ? "collected":""}" data-card-id="${card.id}">
        <div class="card-image-wrap">${imageHTML(card)}</div>
        <div class="card-body">
          <div class="card-top">
            <div class="card-num">${esc(card.number)}</div>
            <div class="card-names">
              <div class="name-ja">${esc(card.nameJa)}</div>
              <div class="name-ko">(${esc(card.nameKo)})</div>
            </div>
          </div>
          <div class="card-meta">${meta.join("")}</div>
          <div class="card-actions">
            <button class="collect-btn ${owned?"on":""}" data-collect="${card.id}">${owned ? "✓ 수집완료" : "+ 수집"}</button>
            <button class="detail-btn" data-detail="${card.id}">입수법</button>
          </div>
        </div>
      </article>`;
  }

  function renderGame(gameId=GAME_ID) {
    currentView = gameId;
    const game = DATA.games.find(g => g.id === gameId);
    const cards = DATA.cardsByGame[gameId] || [];
    const owned = collectedSet(gameId);
    const filtered = sortedCards(cards.filter(c => cardMatches(c, owned.has(c.id))));
    const done = owned.size;
    const p = pct(done, game.total);
    const missing = Math.max(0, game.total - done);
    const specialDone = cards.filter(c => owned.has(c.id) && cardObtainTypes(c).some(t => ["password","communication_battle","communication_fusion","tournament_legacy"].includes(t))).length;

    app.innerHTML = `
      <section class="page-head">
        <button class="back-btn" id="backHome">←</button>
        <div class="page-title">
          <h1>${esc(game.titleKo)}</h1>
          <div class="ja">${esc(game.titleJa)} · ${esc(game.platform)} · ${esc(game.releaseYear)}</div>
        </div>
      </section>

      <section class="stats-panel">
        <div class="stat"><div class="label">수집</div><div class="value">${done}</div></div>
        <div class="stat"><div class="label">미수집</div><div class="value">${missing}</div></div>
        <div class="stat"><div class="label">완성률</div><div class="value">${p}%</div></div>
        <div class="stat"><div class="label">특수 입수 카드</div><div class="value">${specialDone}</div></div>
      </section>

      <div class="main-progress">
        <div class="progress-row"><span>${done} / ${game.total}</span><span>${p}%</span></div>
        <div class="progress-track"><div class="progress-fill" style="width:${p}%"></div></div>
      </div>

      <section class="controls">
        <input id="search" class="search-input" value="${esc(filters.search)}" placeholder="번호 · 일본어 이름 · 한국어 이름 검색" />
        <select id="kindSelect" class="select">
          <option value="all" ${filters.kind==="all"?"selected":""}>전체 종류</option>
          <option value="monster" ${filters.kind==="monster"?"selected":""}>몬스터</option>
          <option value="spell" ${filters.kind==="spell"?"selected":""}>마법</option>
        </select>
        <select id="sortSelect" class="select">
          <option value="number" ${filters.sort==="number"?"selected":""}>번호순</option>
          <option value="atk" ${filters.sort==="atk"?"selected":""}>공격력순</option>
          <option value="def" ${filters.sort==="def"?"selected":""}>수비력순</option>
          <option value="name" ${filters.sort==="name"?"selected":""}>일본어 이름순</option>
        </select>
      </section>

      <div class="filter-strip">
        ${["all","owned","missing"].map(x=>`<button class="filter-btn ${filters.ownership===x?"active":""}" data-own="${x}">${x==="all"?"전체":x==="owned"?"수집완료":"미수집"}</button>`).join("")}
      </div>

      <div class="filter-strip">
        ${[
          ["all","모든 입수법"],["random_drop","랜덤 드롭"],["victory_reward","승수 보상"],
          ["password","패스워드"],["communication_battle","통신대전"],
          ["communication_fusion","통신융합"],["tournament_legacy","대회 한정"]
        ].map(([v,l])=>`<button class="filter-btn ${filters.obtain===v?"active":""}" data-obtain="${v}">${l}</button>`).join("")}
      </div>

      <div class="utility-row">
        <button class="btn" id="bulkToggle">번호 일괄 등록</button>
        <button class="btn" id="exportBtn">백업 JSON 내보내기</button>
        <button class="btn" id="importBtn">백업 불러오기</button>
        <button class="btn danger" id="resetBtn">이 게임 체크 초기화</button>
      </div>

      <section id="bulkBox" class="bulk-box">
        <textarea id="bulkText" placeholder="예: 214 214 75 144 271 160 ..."></textarea>
        <div class="bulk-actions">
          <button class="btn primary" id="bulkAdd">보유로 등록</button>
          <button class="btn" id="bulkRemove">보유에서 해제</button>
        </div>
      </section>

      <div class="card-grid" id="cardGrid">
        ${filtered.length ? filtered.map(c=>renderCard(c,owned.has(c.id))).join("") : `<div class="empty">조건에 맞는 카드가 없다.</div>`}
      </div>

      <div class="source-note">
        카드 이미지는 현재 외부 이미지 소스를 이용한 시각 참고용이다. 일본어 카드명·한국어 보조명·DM1 입수법은 사이트의 자체 DB를 사용한다.
        체크 기록은 이 브라우저의 localStorage에 저장된다.
      </div>
    `;

    document.getElementById("backHome").onclick = renderHome;
    const search = document.getElementById("search");
    search.addEventListener("input", e => { filters.search = e.target.value; rerenderKeepFocus(gameId); });
    document.getElementById("kindSelect").onchange = e => { filters.kind=e.target.value; renderGame(gameId); };
    document.getElementById("sortSelect").onchange = e => { filters.sort=e.target.value; renderGame(gameId); };

    app.querySelectorAll("[data-own]").forEach(b=>b.onclick=()=>{filters.ownership=b.dataset.own;renderGame(gameId)});
    app.querySelectorAll("[data-obtain]").forEach(b=>b.onclick=()=>{filters.obtain=b.dataset.obtain;renderGame(gameId)});

    app.querySelectorAll("[data-collect]").forEach(b => b.onclick = () => {
      const id = Number(b.dataset.collect);
      const yes = !collectedSet(gameId).has(id);
      setCollected(gameId,id,yes);
      renderGame(gameId);
    });
    app.querySelectorAll("[data-detail]").forEach(b => b.onclick = () => openDetail(gameId,Number(b.dataset.detail)));

    document.getElementById("bulkToggle").onclick = () => document.getElementById("bulkBox").classList.toggle("open");
    document.getElementById("bulkAdd").onclick = () => bulkChange(gameId,true);
    document.getElementById("bulkRemove").onclick = () => bulkChange(gameId,false);
    document.getElementById("exportBtn").onclick = exportBackup;
    document.getElementById("importBtn").onclick = () => importFile.click();
    document.getElementById("resetBtn").onclick = () => {
      if (confirm("DM1의 수집 체크를 전부 초기화할까?")) {
        gameState(gameId).collected = [];
        saveState();
        renderGame(gameId);
      }
    };
  }

  let focusTimer = null;
  function rerenderKeepFocus(gameId){
    clearTimeout(focusTimer);
    focusTimer = setTimeout(()=>{
      const pos = document.getElementById("search")?.selectionStart ?? filters.search.length;
      renderGame(gameId);
      const el = document.getElementById("search");
      el?.focus(); el?.setSelectionRange(pos,pos);
    },80);
  }

  function parseNumbers(text, max=365) {
    return [...new Set((text.match(/\d+/g)||[]).map(Number).filter(n=>n>=1&&n<=max))].sort((a,b)=>a-b);
  }

  function bulkChange(gameId, add) {
    const nums = parseNumbers(document.getElementById("bulkText").value, 365);
    const set = collectedSet(gameId);
    nums.forEach(n => add ? set.add(n) : set.delete(n));
    gameState(gameId).collected = [...set].sort((a,b)=>a-b);
    saveState();
    alert(`${nums.length}개 번호를 ${add ? "수집완료로 등록" : "보유 목록에서 해제"}했다.`);
    renderGame(gameId);
    document.getElementById("bulkBox")?.classList.add("open");
  }

  function openDetail(gameId,id) {
    const card = (DATA.cardsByGame[gameId]||[]).find(c=>c.id===id);
    if(!card) return;
    const acquisitions = (card.acquisition||[]).map(a => `
      <div class="obtain-item">
        <div class="obtain-type">${esc(obtainLabel(a.type))}</div>
        <div>${esc(a.labelKo || "입수 정보 없음")}</div>
      </div>`).join("");
    dialogContent.innerHTML = `
      <div class="detail-layout">
        <div class="card-image-wrap" style="aspect-ratio:auto;border:0;border-radius:12px">${imageHTML(card,"card-image")}</div>
        <div>
          <div class="card-num">NO. ${esc(card.number)}</div>
          <h2>${esc(card.nameJa)}</h2>
          <div class="detail-ko">(${esc(card.nameKo)})</div>
          <div class="card-meta">
            <span class="chip">${esc(kindLabel(card.kind))}</span>
            ${card.raceKo ? `<span class="chip">${esc(card.raceKo)}</span>`:""}
            ${card.attack != null ? `<span class="chip">ATK ${card.attack}</span>`:""}
            ${card.defense != null ? `<span class="chip">DEF ${card.defense}</span>`:""}
          </div>
          ${card.effectKo ? `<div class="obtain-item" style="margin-top:12px"><div class="obtain-type">효과</div>${esc(card.effectKo)}</div>`:""}
          <h3 style="margin:20px 0 6px">입수 방법</h3>
          <div class="obtain-list">${acquisitions || `<div class="obtain-item">확인된 입수법 데이터 없음</div>`}</div>
        </div>
      </div>`;
    dialog.showModal();
  }

  function exportBackup() {
    const payload = {
      schema: "game-collection-archive-backup",
      version: 1,
      exportedAt: new Date().toISOString(),
      state
    };
    const blob = new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `game-collection-backup-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  importFile.addEventListener("change", async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const next = parsed.state || parsed;
      if (!next || typeof next !== "object" || !next.games) throw new Error("형식 오류");
      state = next;
      saveState();
      alert("백업을 불러왔다.");
      currentView === "home" ? renderHome() : renderGame(currentView);
    } catch {
      alert("올바른 백업 JSON이 아니다.");
    } finally {
      e.target.value = "";
    }
  });

  document.getElementById("homeBtn").onclick = renderHome;
  document.getElementById("dialogClose").onclick = () => dialog.close();
  dialog.addEventListener("click", e => {
    const r = dialog.getBoundingClientRect();
    const inDialog = e.clientX>=r.left && e.clientX<=r.right && e.clientY>=r.top && e.clientY<=r.bottom;
    if (!inDialog) dialog.close();
  });

  const savedTheme = localStorage.getItem(THEME_KEY);
  const initialTheme = savedTheme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  document.documentElement.dataset.theme = initialTheme;
  document.getElementById("themeBtn").onclick = () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem(THEME_KEY,next);
  };

  renderHome();
})();
