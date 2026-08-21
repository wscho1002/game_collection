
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
  let activeTab = "cards";
  let activeNpc = null;
  let filters = { ownership:"all", kind:"all", obtain:"all", search:"", sort:"number" };

  function normalizeState(raw) {
    const s = raw && typeof raw === "object" ? raw : {};
    if (!s.games) s.games = {};
    for (const [gid, gs0] of Object.entries(s.games)) {
      const gs = gs0 || {};
      if (!gs.quantities) {
        gs.quantities = {};
        if (Array.isArray(gs.collected)) {
          gs.collected.forEach(id => { gs.quantities[String(Number(id))] = 1; });
        }
      }
      if (!gs.npcWins) gs.npcWins = {};
      // Keep a compatibility collected list for older backups/sites.
      gs.collected = Object.entries(gs.quantities).filter(([,q])=>Number(q)>0).map(([id])=>Number(id)).sort((a,b)=>a-b);
      s.games[gid] = gs;
    }
    return s;
  }

  function loadState() {
    try { return normalizeState(JSON.parse(localStorage.getItem(STATE_KEY) || '{"games":{}}')); }
    catch { return normalizeState({games:{}}); }
  }
  let state = loadState();

  function gameState(gameId) {
    if (!state.games[gameId]) state.games[gameId] = {quantities:{}, npcWins:{}, collected:[]};
    const gs = state.games[gameId];
    if (!gs.quantities) gs.quantities = {};
    if (!gs.npcWins) gs.npcWins = {};
    return gs;
  }
  function saveState() {
    for (const [gid,gs] of Object.entries(state.games)) {
      gs.collected = Object.entries(gs.quantities||{}).filter(([,q])=>Number(q)>0).map(([id])=>Number(id)).sort((a,b)=>a-b);
    }
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  }
  function qty(gameId,id) { return Math.max(0, Number(gameState(gameId).quantities[String(Number(id))] || 0)); }
  function setQty(gameId,id,value) {
    const n = Math.max(0, Math.min(9999, Math.floor(Number(value)||0)));
    const key = String(Number(id));
    if (n === 0) delete gameState(gameId).quantities[key];
    else gameState(gameId).quantities[key] = n;
    saveState();
  }
  function ownedIds(gameId) { return new Set(Object.keys(gameState(gameId).quantities).filter(id=>qty(gameId,id)>0).map(Number)); }
  function uniqueOwnedCount(gameId){ return ownedIds(gameId).size; }
  function totalOwnedCount(gameId){ return Object.values(gameState(gameId).quantities).reduce((a,b)=>a+Math.max(0,Number(b)||0),0); }

  function npcWins(gameId,name){ return Math.max(0, Number(gameState(gameId).npcWins[name] || 0)); }
  function setNpcWins(gameId,name,value){
    const n = Math.max(0, Math.min(99999, Math.floor(Number(value)||0)));
    gameState(gameId).npcWins[name] = n; saveState();
  }

  function pct(done,total){ return total ? ((done/total)*100).toFixed(done===total?0:1) : "0"; }
  function esc(s){ return String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m])); }
  function game(){ return DATA.games.find(g=>g.id===GAME_ID); }
  function cards(){ return DATA.cardsByGame[GAME_ID] || []; }
  function npcs(){ return DATA.npcsByGame?.[GAME_ID] || []; }
  function cardById(id){ return cards().find(c=>c.id===Number(id)); }

  function renderHome(){
    currentView="home"; activeNpc=null;
    app.innerHTML=`
      <section class="hero"><div><h1>Game Collection Archive</h1><p>게임별 수집 요소를 체크하고 완성률을 기록하는 개인 도감.</p></div></section>
      <section class="game-grid">${DATA.games.map(g=>{
        const done=uniqueOwnedCount(g.id), p=pct(done,g.total);
        return `<article class="game-card" data-open-game="${esc(g.id)}">
          <div class="game-kicker">${esc(g.platform)} · ${esc(g.releaseYear)}</div><h2>${esc(g.titleKo)}</h2>
          <div class="game-ja">${esc(g.titleJa)}</div><div class="progress-row"><span>${done} / ${g.total}</span><span>${p}%</span></div>
          <div class="progress-track"><div class="progress-fill" style="width:${p}%"></div></div>
        </article>`}).join("")}</section>`;
    app.querySelectorAll("[data-open-game]").forEach(el=>el.onclick=()=>{activeTab="cards";renderGame();});
  }

  function gameHeader(){
    const g=game();
    return `<section class="page-head"><button class="back-btn" id="backHome">←</button><div class="page-title">
      <h1>${esc(g.titleKo)}</h1><div class="ja">${esc(g.titleJa)} · ${esc(g.platform)} · ${esc(g.releaseYear)}</div></div></section>
      <nav class="tabs">
        <button class="tab-btn ${activeTab==="cards"?"active":""}" data-tab="cards">카드 도감</button>
        <button class="tab-btn ${activeTab==="npcs"?"active":""}" data-tab="npcs">NPC / 승수</button>
      </nav>`;
  }

  function attachHeader(){
    document.getElementById("backHome").onclick=renderHome;
    app.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{
      activeTab=b.dataset.tab; activeNpc=null; renderGame();
    });
  }

  function renderGame(){
    currentView=GAME_ID;
    if(activeTab==="npcs") renderNpcIndex();
    else renderCards();
  }

  function obtainLabel(type){return ({
    random_drop:"랜덤 드롭",victory_reward:"누적 승리 보상",password:"패스워드",
    communication_battle:"통신대전",communication_fusion:"통신융합",tournament_legacy:"대회 한정"
  })[type]||type}
  function kindLabel(kind){return kind==="monster"?"몬스터":kind==="spell"?"마법":kind}
  function cardObtainTypes(card){return [...new Set((card.acquisition||[]).map(a=>a.type))]}
  function cardMatches(card){
    const owned=qty(GAME_ID,card.id)>0, q=filters.search.trim().toLowerCase();
    if(q && !`${card.number} ${card.nameJa} ${card.nameKo}`.toLowerCase().includes(q)) return false;
    if(filters.ownership==="owned"&&!owned)return false;if(filters.ownership==="missing"&&owned)return false;
    if(filters.kind!=="all"&&card.kind!==filters.kind)return false;
    if(filters.obtain!=="all"&&!cardObtainTypes(card).includes(filters.obtain))return false;
    return true;
  }
  function sortedCards(arr){
    const out=[...arr];
    if(filters.sort==="atk")out.sort((a,b)=>(b.attack??-1)-(a.attack??-1)||a.id-b.id);
    else if(filters.sort==="def")out.sort((a,b)=>(b.defense??-1)-(a.defense??-1)||a.id-b.id);
    else if(filters.sort==="name")out.sort((a,b)=>a.nameJa.localeCompare(b.nameJa,"ja"));
    else out.sort((a,b)=>a.id-b.id);
    return out;
  }
  function imageHTML(card,cls="card-image"){
    const src=card.image?.remoteUrl||card.image?.localPath||"";
    return `<img class="${cls}" loading="lazy" src="${esc(src)}" alt="${esc(card.number+" "+card.nameJa)}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="img-fallback">IMAGE<br>${esc(card.number)}</div>`;
  }
  function qtyControl(cardId){
    const q=qty(GAME_ID,cardId);
    return `<div class="qty-control">
      <button class="qty-btn" data-qty-minus="${cardId}" title="1장 감소">−</button>
      <div class="qty-value ${q>0?"has":""}">${q}장</div>
      <button class="qty-btn" data-qty-plus="${cardId}" title="1장 증가">＋</button>
    </div>`;
  }
  function renderCard(card){
    const q=qty(GAME_ID,card.id), types=cardObtainTypes(card), meta=[];
    meta.push(`<span class="chip">${kindLabel(card.kind)}</span>`);
    if(card.kind==="monster"&&card.attack!=null)meta.push(`<span class="chip">ATK ${card.attack}</span>`);
    if(card.kind==="monster"&&card.defense!=null)meta.push(`<span class="chip">DEF ${card.defense}</span>`);
    if(types.includes("password"))meta.push(`<span class="chip">패스워드</span>`);
    else if(types.includes("communication_fusion"))meta.push(`<span class="chip">통신융합</span>`);
    else if(types.includes("tournament_legacy"))meta.push(`<span class="chip">한정</span>`);
    return `<article class="card-item ${q>0?"collected":""}">
      <div class="card-image-wrap">${imageHTML(card)}</div><div class="card-body">
      <div class="card-top"><div class="card-num">${esc(card.number)}</div><div class="card-names">
      <div class="name-ja">${esc(card.nameJa)}</div><div class="name-ko">(${esc(card.nameKo)})</div></div></div>
      <div class="card-meta">${meta.join("")}</div>
      <div class="card-actions">${qtyControl(card.id)}<button class="detail-btn" data-detail="${card.id}">입수법</button></div>
      </div></article>`;
  }
  function attachQtyButtons(rerender){
    app.querySelectorAll("[data-qty-minus]").forEach(b=>b.onclick=()=>{const id=+b.dataset.qtyMinus;setQty(GAME_ID,id,qty(GAME_ID,id)-1);rerender();});
    app.querySelectorAll("[data-qty-plus]").forEach(b=>b.onclick=()=>{const id=+b.dataset.qtyPlus;setQty(GAME_ID,id,qty(GAME_ID,id)+1);rerender();});
    app.querySelectorAll("[data-detail]").forEach(b=>b.onclick=()=>openDetail(+b.dataset.detail));
  }

  function renderCards(){
    const g=game(), done=uniqueOwnedCount(GAME_ID), totalQty=totalOwnedCount(GAME_ID), p=pct(done,g.total);
    const filtered=sortedCards(cards().filter(cardMatches));
    app.innerHTML=gameHeader()+`
      <section class="stats-panel">
       <div class="stat"><div class="label">수집 종류</div><div class="value">${done}</div></div>
       <div class="stat"><div class="label">총 보유 장수</div><div class="value">${totalQty}</div></div>
       <div class="stat"><div class="label">미수집</div><div class="value">${g.total-done}</div></div>
       <div class="stat"><div class="label">완성률</div><div class="value">${p}%</div></div>
      </section>
      <div class="main-progress"><div class="progress-row"><span>${done} / ${g.total}</span><span>${p}%</span></div><div class="progress-track"><div class="progress-fill" style="width:${p}%"></div></div></div>
      <section class="controls">
       <input id="search" class="search-input" value="${esc(filters.search)}" placeholder="번호 · 일본어 이름 · 한국어 이름 검색">
       <select id="kindSelect" class="select"><option value="all">전체 종류</option><option value="monster">몬스터</option><option value="spell">마법</option></select>
       <select id="sortSelect" class="select"><option value="number">번호순</option><option value="atk">공격력순</option><option value="def">수비력순</option><option value="name">일본어 이름순</option></select>
      </section>
      <div class="filter-strip">${[["all","전체"],["owned","수집완료"],["missing","미수집"]].map(([v,l])=>`<button class="filter-btn ${filters.ownership===v?"active":""}" data-own="${v}">${l}</button>`).join("")}</div>
      <div class="filter-strip">${[["all","모든 입수법"],["random_drop","랜덤 드롭"],["victory_reward","승수 보상"],["password","패스워드"],["communication_battle","통신대전"],["communication_fusion","통신융합"],["tournament_legacy","대회 한정"]].map(([v,l])=>`<button class="filter-btn ${filters.obtain===v?"active":""}" data-obtain="${v}">${l}</button>`).join("")}</div>
      <div class="utility-row"><button class="btn" id="bulkToggle">번호 일괄 등록</button><button class="btn" id="exportBtn">백업 JSON 내보내기</button><button class="btn" id="importBtn">백업 불러오기</button><button class="btn danger" id="resetBtn">DM1 기록 초기화</button></div>
      <section id="bulkBox" class="bulk-box"><textarea id="bulkText" placeholder="예: 214 214 75 144 271 160 ..."></textarea>
       <div class="bulk-actions"><button class="btn primary" id="bulkAdd">각 번호 +1장</button><button class="btn" id="bulkSetOne">각 번호를 1장으로</button><button class="btn" id="bulkRemove">각 번호 -1장</button></div>
      </section>
      <div class="card-grid">${filtered.length?filtered.map(renderCard).join(""):`<div class="empty">조건에 맞는 카드가 없다.</div>`}</div>
      <div class="source-note">보유 장수와 NPC 승수는 이 브라우저에 자동 저장된다. v0.2 백업의 수집 체크는 불러올 때 자동으로 1장 보유로 변환된다.</div>`;
    attachHeader();
    document.getElementById("kindSelect").value=filters.kind;document.getElementById("sortSelect").value=filters.sort;
    document.getElementById("search").oninput=e=>{filters.search=e.target.value;debouncedCards()};
    document.getElementById("kindSelect").onchange=e=>{filters.kind=e.target.value;renderCards()};
    document.getElementById("sortSelect").onchange=e=>{filters.sort=e.target.value;renderCards()};
    app.querySelectorAll("[data-own]").forEach(b=>b.onclick=()=>{filters.ownership=b.dataset.own;renderCards()});
    app.querySelectorAll("[data-obtain]").forEach(b=>b.onclick=()=>{filters.obtain=b.dataset.obtain;renderCards()});
    attachQtyButtons(renderCards);
    document.getElementById("bulkToggle").onclick=()=>document.getElementById("bulkBox").classList.toggle("open");
    document.getElementById("bulkAdd").onclick=()=>bulkChange("add");
    document.getElementById("bulkSetOne").onclick=()=>bulkChange("one");
    document.getElementById("bulkRemove").onclick=()=>bulkChange("remove");
    document.getElementById("exportBtn").onclick=exportBackup;
    document.getElementById("importBtn").onclick=()=>importFile.click();
    document.getElementById("resetBtn").onclick=()=>{if(confirm("DM1의 카드 보유 장수와 NPC 승수를 전부 초기화할까?")){state.games[GAME_ID]={quantities:{},npcWins:{},collected:[]};saveState();renderCards();}};
  }
  let st=null;function debouncedCards(){clearTimeout(st);st=setTimeout(()=>{const pos=document.getElementById("search")?.selectionStart??filters.search.length;renderCards();const el=document.getElementById("search");el?.focus();el?.setSelectionRange(pos,pos)},80)}
  function parseNumbers(text,max=365){return (text.match(/\d+/g)||[]).map(Number).filter(n=>n>=1&&n<=max)}
  function bulkChange(mode){
    const nums=parseNumbers(document.getElementById("bulkText").value);
    nums.forEach(id=>{const q=qty(GAME_ID,id);setQty(GAME_ID,id,mode==="add"?q+1:mode==="remove"?Math.max(0,q-1):1)});
    alert(`${nums.length}개 입력을 처리했다. 중복 번호도 장수에 반영된다.`);renderCards();document.getElementById("bulkBox")?.classList.add("open");
  }

  function npcCardQtyChange(npcName, cardId, delta){
    const card = cardById(cardId);
    if(!card) return;

    const before = qty(GAME_ID, cardId);
    const after = Math.max(0, before + delta);

    if(after === before) return;

    setQty(GAME_ID, cardId, after);

    const acqs = (card.acquisition || []).filter(a => a.opponentKo === npcName);
    const hasRandomDrop = acqs.some(a => a.type === "random_drop");
    const rewardWins = acqs
      .filter(a => a.type === "victory_reward" && Number(a.wins) > 0)
      .map(a => Number(a.wins))
      .sort((a,b)=>a-b);

    const currentWins = npcWins(GAME_ID, npcName);

    if(delta > 0){
      if(hasRandomDrop){
        setNpcWins(GAME_ID, npcName, currentWins + 1);
      } else if(rewardWins.length){
        const threshold = rewardWins[rewardWins.length - 1];
        setNpcWins(GAME_ID, npcName, Math.max(currentWins + 1, threshold));
      } else {
        setNpcWins(GAME_ID, npcName, currentWins + 1);
      }
    } else {
      setNpcWins(GAME_ID, npcName, Math.max(0, currentWins - 1));
    }
  }

  function npcOwnedStats(npc){
    const owned=ownedIds(GAME_ID);
    const count=npc.obtainableCardIds.filter(id=>owned.has(id)).length;
    return {count,total:npc.totalObtainable};
  }
  function renderNpcIndex(){
    app.innerHTML=gameHeader()+`
      <section class="stats-panel">
       <div class="stat"><div class="label">NPC</div><div class="value">${npcs().length}</div></div>
       <div class="stat"><div class="label">100승 완료</div><div class="value">${npcs().filter(n=>npcWins(GAME_ID,n.nameKo)>=100).length}</div></div>
       <div class="stat"><div class="label">총 기록 승수</div><div class="value">${npcs().reduce((s,n)=>s+npcWins(GAME_ID,n.nameKo),0)}</div></div>
       <div class="stat"><div class="label">승수 보상 달성</div><div class="value">${npcs().reduce((s,n)=>s+n.rewardCards.filter(r=>npcWins(GAME_ID,n.nameKo)>=r.wins).length,0)} / 160</div></div>
      </section>
      <div class="npc-grid">${npcs().map(n=>{
        const w=npcWins(GAME_ID,n.nameKo), st=npcOwnedStats(n), wpct=Math.min(100,w);
        return `<article class="npc-card" data-npc="${esc(n.nameKo)}">
          <div class="npc-stage">STAGE ${n.stage}</div><h3>${esc(n.nameKo)}</h3><div class="npc-ja">${esc(n.nameJa)}</div>
          <div class="npc-numbers"><div class="npc-mini"><span>승수</span><strong>${w} / 100</strong></div><div class="npc-mini"><span>관련 카드 수집</span><strong>${st.count} / ${st.total}</strong></div></div>
          <div class="progress-track"><div class="progress-fill" style="width:${wpct}%"></div></div>
        </article>`}).join("")}</div>
      <div class="source-note">관련 카드 수집 수는 해당 NPC의 랜덤 드롭 및 누적 승리 보상으로 얻을 수 있는 고유 카드 기준이다.</div>`;
    attachHeader();
    app.querySelectorAll("[data-npc]").forEach(el=>el.onclick=()=>{activeNpc=el.dataset.npc;renderNpcDetail(activeNpc)});
  }

  function renderNpcDetail(name){
    activeNpc=name;
    const npc=npcs().find(n=>n.nameKo===name); if(!npc){renderNpcIndex();return}
    const w=npcWins(GAME_ID,name), st=npcOwnedStats(npc), next=npc.rewardCards.find(r=>r.wins>w);
    const randomIds=new Set(npc.randomDropCards.map(x=>x.cardId));
    const npcCards=cards().filter(c=>npc.obtainableCardIds.includes(c.id)).sort((a,b)=>a.id-b.id);
    app.innerHTML=gameHeader()+`
      <button class="back-btn" id="backNpc" style="margin-bottom:12px">← NPC 목록</button>
      <section class="npc-detail-head">
       <div class="npc-summary"><div class="npc-stage">STAGE ${npc.stage}</div><h2>${esc(npc.nameKo)}</h2><div class="npc-ja">${esc(npc.nameJa)}</div>
        <div class="npc-numbers"><div class="npc-mini"><span>관련 카드 수집</span><strong>${st.count} / ${st.total}</strong></div><div class="npc-mini"><span>확정 보상</span><strong>${npc.rewardCards.filter(r=>w>=r.wins).length} / ${npc.rewardCards.length}</strong></div></div>
       </div>
       <div class="win-panel"><div class="game-kicker">승수 기록</div><div class="win-big">${w}승</div>
        <div class="progress-track"><div class="progress-fill" style="width:${Math.min(100,w)}%"></div></div>
        <div class="reward-status ${w>=100?"ok":""}">${w>=100?"100승 완료":next?`다음 확정 보상까지 ${next.wins-w}승`:""}</div>
        <div class="win-actions"><button class="win-btn" data-win-add="1">+1</button><button class="win-btn" data-win-add="5">+5</button><button class="win-btn" data-win-add="10">+10</button><button class="win-btn" data-win-add="-1">−1</button></div>
        <div class="win-input-row"><input id="winInput" class="number-input" type="number" min="0" value="${w}"><button class="btn primary" id="winSet">적용</button></div>
       </div>
      </section>
      <div class="section-title"><h2>10승 단위 확정 보상</h2><small>현재 승수 기준으로 달성 여부 표시</small></div>
      <div class="reward-ladder">${npc.rewardCards.map(r=>`<div class="reward-node ${w>=r.wins?"reached":""}">
       <div class="reward-win">${r.wins}승 ${w>=r.wins?"✓":""}</div><div class="reward-card">${esc(r.number)}<br><b>${esc(r.nameJa)}</b><br>(${esc(r.nameKo)})</div></div>`).join("")}</div>
      <div class="section-title"><h2>${esc(npc.nameKo)}에게서 얻는 카드</h2><small>랜덤 드롭 + 승수 보상 · ${st.count}/${st.total}</small></div>
      <div class="obtain-item" style="margin-bottom:12px">
        <div class="obtain-type">승수 자동 연동</div>
        이 페이지에서 카드의 ＋를 누르면 ${esc(npc.nameKo)} 승수도 자동으로 올라간다. −는 방금 입력한 획득 기록을 되돌리는 용도로 승수도 1 내려간다. 확정 승수 보상 카드는 필요한 최소 승수까지 자동 보정된다.
      </div>
      <div class="card-grid">${npcCards.map(c=>{
        const q=qty(GAME_ID,c.id);
        const acqs=(c.acquisition||[]).filter(a=>a.opponentKo===name);
        const labels=acqs.map(a=>a.type==="victory_reward"?`${a.wins}승 보상`:a.rarityKo||"랜덤 드롭");
        return `<article class="card-item ${q>0?"collected":""}">
          <div class="card-image-wrap">${imageHTML(c)}</div><div class="card-body">
          <div class="card-top"><div class="card-num">${esc(c.number)}</div><div class="card-names"><div class="name-ja">${esc(c.nameJa)}</div><div class="name-ko">(${esc(c.nameKo)})</div></div></div>
          <div class="card-meta">${labels.map(l=>`<span class="chip">${esc(l)}</span>`).join("")}</div>
          <div class="card-actions">${qtyControl(c.id)}<button class="detail-btn" data-detail="${c.id}">입수법</button></div>
          </div></article>`}).join("")}</div>`;
    attachHeader();
    document.getElementById("backNpc").onclick=()=>{activeNpc=null;renderNpcIndex()};
    app.querySelectorAll("[data-win-add]").forEach(b=>b.onclick=()=>{setNpcWins(GAME_ID,name,w+Number(b.dataset.winAdd));renderNpcDetail(name)});
    document.getElementById("winSet").onclick=()=>{setNpcWins(GAME_ID,name,document.getElementById("winInput").value);renderNpcDetail(name)};
    app.querySelectorAll("[data-qty-minus]").forEach(b=>b.onclick=()=>{
      npcCardQtyChange(name, +b.dataset.qtyMinus, -1);
      renderNpcDetail(name);
    });
    app.querySelectorAll("[data-qty-plus]").forEach(b=>b.onclick=()=>{
      npcCardQtyChange(name, +b.dataset.qtyPlus, 1);
      renderNpcDetail(name);
    });
    app.querySelectorAll("[data-detail]").forEach(b=>b.onclick=()=>openDetail(+b.dataset.detail, name));
  }

  function openDetail(id, npcContext=null){
    const card=cardById(id);if(!card)return;
    const acquisitions=(card.acquisition||[]).map(a=>{
      let extra="";
      if(a.type==="victory_reward"&&a.opponentKo){
        const w=npcWins(GAME_ID,a.opponentKo), remain=Math.max(0,(a.wins||0)-w);
        extra=`<div class="reward-status ${remain===0?"ok":""}">${remain===0?`승수 조건 달성 (${w}승 기록)`:`현재 ${w}승 · 앞으로 ${remain}승`}</div>`;
      }
      return `<div class="obtain-item"><div class="obtain-type">${esc(obtainLabel(a.type))}</div><div>${esc(a.labelKo||"입수 정보 없음")}</div>${extra}</div>`;
    }).join("");
    const q=qty(GAME_ID,id);
    dialogContent.innerHTML=`<div class="detail-layout">
      <div class="card-image-wrap" style="aspect-ratio:auto;border:0;border-radius:12px">${imageHTML(card)}</div>
      <div><div class="card-num">NO. ${esc(card.number)}</div><h2>${esc(card.nameJa)}</h2><div class="detail-ko">(${esc(card.nameKo)})</div>
      <div class="card-meta"><span class="chip">${esc(kindLabel(card.kind))}</span>${card.raceKo?`<span class="chip">${esc(card.raceKo)}</span>`:""}${card.attack!=null?`<span class="chip">ATK ${card.attack}</span>`:""}${card.defense!=null?`<span class="chip">DEF ${card.defense}</span>`:""}</div>
      <div class="detail-qty"><b>보유 장수</b><div class="qty-control"><button class="qty-btn" id="dlgMinus">−</button><div class="qty-value ${q>0?"has":""}" id="dlgQty">${q}장</div><button class="qty-btn" id="dlgPlus">＋</button></div></div>
      ${card.effectKo?`<div class="obtain-item"><div class="obtain-type">효과</div>${esc(card.effectKo)}</div>`:""}
      <h3 style="margin:20px 0 6px">입수 방법</h3><div class="obtain-list">${acquisitions||`<div class="obtain-item">확인된 입수법 데이터 없음</div>`}</div></div></div>`;
    dialog.showModal();
    document.getElementById("dlgMinus").onclick=()=>{
      if(npcContext) npcCardQtyChange(npcContext,id,-1);
      else setQty(GAME_ID,id,qty(GAME_ID,id)-1);
      document.getElementById("dlgQty").textContent=`${qty(GAME_ID,id)}장`;
    };
    document.getElementById("dlgPlus").onclick=()=>{
      if(npcContext) npcCardQtyChange(npcContext,id,1);
      else setQty(GAME_ID,id,qty(GAME_ID,id)+1);
      document.getElementById("dlgQty").textContent=`${qty(GAME_ID,id)}장`;
    };
  }

  function exportBackup(){
    const payload={schema:"game-collection-archive-backup",version:3,exportedAt:new Date().toISOString(),state};
    const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});const a=document.createElement("a");
    a.href=URL.createObjectURL(blob);a.download=`game-collection-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();URL.revokeObjectURL(a.href);
  }
  importFile.addEventListener("change",async e=>{
    const file=e.target.files?.[0];if(!file)return;
    try{const parsed=JSON.parse(await file.text());state=normalizeState(parsed.state||parsed);saveState();alert("백업을 불러왔다. 이전 버전의 체크 데이터도 변환했다.");currentView==="home"?renderHome():renderGame()}
    catch{alert("올바른 백업 JSON이 아니다.")}finally{e.target.value=""}
  });

  document.getElementById("homeBtn").onclick=renderHome;
  document.getElementById("dialogClose").onclick=()=>{dialog.close(); if(currentView===GAME_ID){activeTab==="npcs"&&activeNpc?renderNpcDetail(activeNpc):renderGame();}};
  dialog.addEventListener("click",e=>{const r=dialog.getBoundingClientRect();if(!(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom)){dialog.close();if(currentView===GAME_ID){activeTab==="npcs"&&activeNpc?renderNpcDetail(activeNpc):renderGame();}}});

  const savedTheme=localStorage.getItem(THEME_KEY);document.documentElement.dataset.theme=savedTheme||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");
  document.getElementById("themeBtn").onclick=()=>{const next=document.documentElement.dataset.theme==="dark"?"light":"dark";document.documentElement.dataset.theme=next;localStorage.setItem(THEME_KEY,next)};
  renderHome();
})();
