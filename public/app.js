const state = { user:null, socket:null, room:null, currentQuestion:null, sound:true, reduced:false, solo:{ pool:[], idx:0, score:0, streak:0, mode:'Classic', modifiers:['Torchlight'] } };
const screens = { landing: q('#landing'), hub: q('#hub'), content: q('#content') };
const MODIFIERS = ['Torchlight','Dust Storm','Double XP','No Skip','Hidden Score','Sacred Rush','Quiet Hall','Crowns of Fire','Sudden Death','Blessed Streak'];
const CORE_MODES = ['Classic','Professor Mode','Survival','Daily Challenge','Weekly Boss','Prophets Rush','Passage Hunt','Wisdom Gauntlet','Kings Clash'];

window.addEventListener('load', async () => {
  const hideVeil = () => q('#veil')?.classList.remove('show');
  hideVeil();
  q('#showLogin').onclick = ()=> q('#authPanel').classList.toggle('hidden');
  q('#showTutorial').onclick = showTutorial;
  q('#loginBtn').onclick = login;
  q('#registerBtn').onclick = register;
  q('#guestBtn').onclick = guest;
  q('#quickGuestBtn') && (q('#quickGuestBtn').onclick = guest);
  q('#soundBtn').onclick = ()=>{ state.sound=!state.sound; toast(`Sound ${state.sound?'enabled':'muted'}`); };
  q('#motionBtn').onclick = ()=>{ state.reduced=!state.reduced; document.body.classList.toggle('reduced', state.reduced); localStorage.setItem('qa-reduced', state.reduced?'1':'0'); };
  q('#logoutBtn').onclick = logout;
  if(localStorage.getItem('qa-reduced')==='1'){ state.reduced=true; document.body.classList.add('reduced'); }
  q('#authPanel')?.classList.remove('hidden');
  try {
    const boot = await api('/api/bootstrap');
    if (boot.user) {
      state.user = boot.user;
      afterAuth();
    }
  } catch {
    toast('Startup recovered. Sign in or enter as guest.');
  }
});

document.addEventListener('click', e => {
  const btn = e.target.closest('.menu-btn'); if(!btn) return;
  document.querySelectorAll('.menu-btn').forEach(b=>b.classList.remove('active')); btn.classList.add('active');
  renderView(btn.dataset.view);
});

function q(s){ return document.querySelector(s); }
function html(strings,...vals){ return strings.map((s,i)=>s+(vals[i]??'')).join(''); }
function toast(text){ const el=document.createElement('div'); el.className='toast'; el.textContent=text; document.body.appendChild(el); setTimeout(()=>el.remove(),2400); }
async function api(url, opts={}){ const res = await fetch(url,{ headers:{'Content-Type':'application/json'}, credentials:'same-origin', ...opts }); const data = await res.json().catch(()=>({})); if(!res.ok){ const err = new Error(data.error||'Request failed'); err.status = res.status; throw err; } return data; }

async function login(){ try{ const data=await api('/api/login',{method:'POST', body:JSON.stringify({email:q('#loginEmail').value,password:q('#loginPassword').value})}); state.user=data.user; afterAuth(); }catch(err){ toast(err.message);} }
async function register(){ try{ const data=await api('/api/register',{method:'POST', body:JSON.stringify({name:q('#registerName').value,email:q('#registerEmail').value,password:q('#registerPassword').value})}); state.user=data.user; afterAuth(); }catch(err){ toast(err.message);} }
async function guest(){ try{ const data=await api('/api/guest',{method:'POST', body:JSON.stringify({name:q('#guestName').value})}); state.user=data.user; afterAuth(); }catch(err){ toast(err.message);} }
async function logout(){ await api('/api/logout',{method:'POST'}); location.reload(); }

function afterAuth(){
  q('#landing').classList.add('hidden'); q('#hub').classList.remove('hidden'); q('#logoutBtn').hidden=false;
  q('#profileName').textContent = state.user.name; q('#profileMeta').textContent = `${state.user.rank} · ${state.user.xp} XP`; q('#avatarBadge').textContent = rankGlyph(state.user.rank);
  connectSocket(); renderView('single');
}
function rankGlyph(rank){ return ({Pilgrim:'✢',Scribe:'✠',Elder:'✧',Prophet:'☩',Chronicler:'✥',King:'♛'})[rank] || '✠'; }

function connectSocket(){
  state.socket = io();
  state.socket.on('battle:started', ({room})=>{ state.room=room; renderMultiplayer(); toast(`Entered chamber ${room.id}`); });
  state.socket.on('room:update', room=>{ state.room=room; renderMultiplayer(); });
  state.socket.on('chat:update', msgs=>{ if(state.room) state.room.chat=msgs; renderMultiplayer(); });
  state.socket.on('battle:question', payload=>{ state.currentQuestion=payload; renderBattle(); });
  state.socket.on('battle:answerResult', payload=>{ markBattleAnswer(payload); });
  state.socket.on('battle:finished', payload=>{ renderResults(payload); });
  state.socket.on('queue:status', data=> toast(data.status==='waiting' ? 'Waiting in ranked queue…' : data.status));
}

function renderView(view){
  if(view==='single') renderSingle();
  if(view==='multi') renderMultiplayer();
  if(view==='friends') renderFriends();
  if(view==='progress') renderProgress();
  if(view==='settings') renderSettings();
}

function renderSingle(){
  screens.content.innerHTML = html`
  <div class="grid-2">
    <div class="hero-card">
      <div class="lobby-header"><div><div class="eyebrow">Singleplayer</div><h2>Choose your manuscript trial</h2></div><span class="pill">Solo Progression</span></div>
      <div class="grid-3">
        ${CORE_MODES.map(mode=>`<button class="ghost mode-btn" data-mode="${mode}">${mode}</button>`).join('')}
      </div>
      <div class="row" style="margin-top:14px">${MODIFIERS.map(m=>`<button class="ghost mod-btn" data-mod="${m}">${m}</button>`).join('')}</div>
      <div class="row" style="margin-top:18px"><button class="gold" id="startSolo">Begin Solo Run</button><button class="ghost" id="startDaily">Daily Challenge</button><button class="ghost" id="startBoss">Weekly Boss</button><button class="ghost" id="startProfessor">Professor Mode Exam</button></div>
      <div id="soloStage" style="margin-top:18px"></div>
    </div>
    <div class="quest-card">
      <div class="eyebrow">Atmosphere</div><h3>V13 Premium additions</h3>
      <ul>
        <li>Scroll cards, stained-glass loading, torch glow, dust particles</li>
        <li>Professor Mode now simulates the review sheet with dates, Joshua/Judges, kingship, prophecy, wisdom, psalms, and passage ID questions</li>
        <li>Cinematic battle and result screens</li>
        <li>Room chat, reactions, ready checks, and host settings</li>
      </ul>
    </div>
  </div>`;
  document.querySelectorAll('.mode-btn').forEach(b=> b.onclick=()=>{ state.solo.mode=b.dataset.mode; document.querySelectorAll('.mode-btn').forEach(x=>x.classList.remove('active')); b.classList.add('active'); toast(`Mode set: ${state.solo.mode}`); });
  document.querySelectorAll('.mod-btn').forEach(b=> b.onclick=()=>{ const m=b.dataset.mod; const i=state.solo.modifiers.indexOf(m); if(i>=0) state.solo.modifiers.splice(i,1), b.classList.remove('active'); else state.solo.modifiers.push(m), b.classList.add('active'); });
  q('#startSolo').onclick = ()=> startSolo(10);
  q('#startDaily').onclick = ()=> { state.solo.mode='Daily Challenge'; startSolo(6); };
  q('#startBoss').onclick = ()=> { state.solo.mode='Weekly Boss'; startSolo(12); };
  q('#startProfessor').onclick = ()=> { state.solo.mode='Professor Mode'; startSolo(16); };
}

async function startSolo(count){
  if(!state.user){ toast('Tip: create an account or enter as guest to save your progress. Starting a preview solo run now.'); }
  const data = await api('/api/questions');
  const all = data.questions || [];
  if (state.solo.mode === 'Professor Mode') {
    state.solo.pool = buildProfessorModePool(all, count);
  } else if (state.solo.mode === 'Passage Hunt') {
    state.solo.pool = shuffle(all.filter(q => q.category === 'Passages')).slice(0, count);
  } else if (state.solo.mode === 'Wisdom Gauntlet') {
    state.solo.pool = shuffle(all.filter(q => q.category === 'Wisdom' || q.category === 'Psalms')).slice(0, count);
  } else if (state.solo.mode === 'Kings Clash') {
    state.solo.pool = shuffle(all.filter(q => q.category === 'Monarchy' || q.category === 'Davidic Covenant' || q.category === 'Dates')).slice(0, count);
  } else if (state.solo.mode === 'Prophets Rush') {
    state.solo.pool = shuffle(all.filter(q => q.category === 'Prophecy' || q.category === 'Isaiah' || q.category === 'Jeremiah')).slice(0, count);
  } else if (state.solo.mode === 'Survival') {
    state.solo.pool = shuffle(all).slice(0, Math.max(count, 14));
  } else {
    state.solo.pool = shuffle(all).slice(0, count);
  }
  state.solo.idx = 0; state.solo.score = 0; state.solo.streak = 0;
  drawSoloQuestion();
}

function buildProfessorModePool(all, count){
  const plan = [
    ['Dates', 2],
    ['Joshua', 2],
    ['Judges', 2],
    ['Monarchy', 2],
    ['Davidic Covenant', 1],
    ['Prophecy', 1],
    ['Isaiah', 1],
    ['Jeremiah', 1],
    ['Wisdom', 2],
    ['Psalms', 1],
    ['Passages', 1]
  ];
  const selected = [];
  plan.forEach(([category, n]) => {
    const bucket = shuffle(all.filter(q => q.category === category)).slice(0, n);
    selected.push(...bucket);
  });
  if (selected.length < count) {
    const extra = shuffle(all.filter(q => !selected.find(s => s.id === q.id))).slice(0, count - selected.length);
    selected.push(...extra);
  }
  return shuffle(selected).slice(0, count);
}

function drawSoloQuestion(){
  const holder = q('#soloStage');
  const current = state.solo.pool[state.solo.idx];
  if(!current){ holder.innerHTML = `<div class="results-card"><div class="eyebrow">Run Complete</div><h3>${state.solo.mode} complete</h3><p class="rank-banner">Score: ${state.solo.score} · Streak bonus preserved</p><button class="gold" id="soloReplay">Play Again</button></div>`; q('#soloReplay').onclick=()=>startSolo(state.solo.pool.length||10); return; }
  holder.innerHTML = `
    <div class="question-card">
      <div class="battle-header"><span class="pill">${current.category}</span><span class="pill">${state.solo.mode}</span><span class="pill">Q ${state.solo.idx+1}/${state.solo.pool.length}</span></div>
      <h3>${current.prompt}</h3>
      <p class="small">Modifiers: ${state.solo.modifiers.join(', ') || 'None'} · Streak: ${state.solo.streak} · Format: ${current.options.length === 2 && current.options.includes('True') && current.options.includes('False') ? 'True / False' : 'Multiple Choice'}</p>
      <div class="options">${current.options.map((opt,i)=>`<button class="option" data-i="${i}">${opt}</button>`).join('')}</div>
      <div id="soloFeedback" class="small" style="margin-top:12px"></div>
    </div>`;
  holder.querySelectorAll('.option').forEach(btn => btn.onclick = () => {
    const idx = Number(btn.dataset.i); const correct = idx === current.answerIndex;
    holder.querySelectorAll('.option').forEach((b,i)=>{ b.disabled=true; if(i===current.answerIndex) b.classList.add('correct'); else if(i===idx) b.classList.add('wrong'); });
    if(correct){ state.solo.score += 10 + state.solo.streak*2; state.solo.streak += 1; } else { state.solo.streak = 0; }
    q('#soloFeedback').textContent = `${correct ? 'Correct' : 'Incorrect'} — ${current.explanation}`;
    setTimeout(()=>{ state.solo.idx += 1; drawSoloQuestion(); }, 1200);
  });
}

function renderMultiplayer(){
  const room = state.room;
  screens.content.innerHTML = !room ? html`
    <div class="grid-2">
      <div class="hero-card">
        <div class="lobby-header"><div><div class="eyebrow">Multiplayer</div><h2>Gather your chamber</h2></div><span class="pill">Live Chat & Ready Checks</span></div>
        <div class="row"><button class="gold" id="joinQueue">Join Ranked Queue</button><button class="ghost" id="createRoom">Create Private Room</button></div>
        <div class="card parchment" style="margin-top:16px">
          <h3>Join by room code</h3>
          <div class="row"><input id="joinCode" placeholder="Room code" style="flex:1" /><button class="gold" id="joinRoomBtn">Join Room</button></div>
        </div>
      </div>
      <div class="quest-card"><h3>Premium room upgrades</h3><p>Host controls, spectator join, ready checks, easier room codes, chat reactions, reconnect support.</p></div>
    </div>` : room.state === 'battle' ? battleShell() : room.state === 'results' ? `<div class="results-card"><h2>Match complete</h2><button class="gold" id="backRoom">Back to Room</button></div>` : lobbyShell(room);

  q('#joinQueue') && (q('#joinQueue').onclick = ()=> state.socket.emit('queue:join'));
  q('#createRoom') && (q('#createRoom').onclick = ()=> state.socket.emit('room:create',{ mode:'Custom Lobby', questionCount:8, timer:20, modifiers:['Torchlight'] }, ({room})=>{ state.room=room; renderMultiplayer(); }));
  q('#joinRoomBtn') && (q('#joinRoomBtn').onclick = ()=> state.socket.emit('room:join', q('#joinCode').value, resp=>{ if(!resp.ok) toast(resp.error); else { state.room=resp.room; renderMultiplayer(); } }));
  bindLobbyActions();
}
function lobbyShell(room){
  return `
  <div class="grid-2">
    <div>
      <div class="quest-card">
        <div class="lobby-header"><div><div class="eyebrow">Prematch Lobby</div><h2>Chamber ${room.id}</h2></div><button class="ghost" id="copyCode">Copy Code</button></div>
        <p class="small">Host can set parameters before the trial begins.</p>
        <div class="grid-3">
          <label>Mode<select id="setMode">${CORE_MODES.map(m=>`<option ${room.settings.mode===m?'selected':''}>${m}</option>`).join('')}</select></label>
          <label>Questions<select id="setCount">${[5,8,10,12,15].map(n=>`<option ${room.settings.questionCount===n?'selected':''}>${n}</option>`).join('')}</select></label>
          <label>Timer<select id="setTimer">${[10,15,20,30].map(n=>`<option ${room.settings.timer===n?'selected':''}>${n}</option>`).join('')}</select></label>
        </div>
        <div class="row" style="margin-top:12px">${MODIFIERS.map(m=>`<button class="ghost lobby-mod ${room.settings.modifiers.includes(m)?'active':''}" data-mod="${m}">${m}</button>`).join('')}</div>
        <div class="row" style="margin-top:18px"><button class="gold" id="readyBtn">${room.players.find(p=>p.id===state.user.id)?.ready ? 'Unready' : 'Ready Up'}</button>${room.hostId===state.user.id?'<button class="gold" id="startRoom">Start Match</button>':''}<button class="ghost" id="spectateBtn">Invite Spectators</button></div>
      </div>
      <div class="quest-card" style="margin-top:16px">
        <h3>Players</h3>
        ${room.players.map(p=>`<div class="battle-header"><span>${p.name}</span><span class="pill">${p.connected?'Connected':'Reconnecting…'} · ${p.ready?'Ready':'Not Ready'}</span></div>`).join('')}
      </div>
    </div>
    <div class="chat-box">
      <div class="chat-head"><h3>Chamber Chat</h3><span class="pill">${room.settings.chatEnabled?'Enabled':'Muted'}</span></div>
      <div class="chat-log">${(room.chat||[]).map(m=>`<div class="chat-msg"><strong>${m.user}:</strong> ${m.reaction?m.reaction+' ':''}${m.text}</div>`).join('')}</div>
      <div class="row"><input id="chatInput" placeholder="Send a message" style="flex:1" /><button class="gold" id="sendChat">Send</button><button class="ghost react-btn" data-react="⚔️">⚔️</button><button class="ghost react-btn" data-react="🔥">🔥</button><button class="ghost react-btn" data-react="📜">📜</button></div>
    </div>
  </div>`;
}
function bindLobbyActions(){
  if(!state.room) return;
  q('#copyCode') && (q('#copyCode').onclick = ()=> navigator.clipboard.writeText(state.room.id).then(()=>toast('Room code copied')));
  q('#readyBtn') && (q('#readyBtn').onclick = ()=> { const me=state.room.players.find(p=>p.id===state.user.id); state.socket.emit('room:ready', state.room.id, !me.ready); });
  q('#startRoom') && (q('#startRoom').onclick = ()=> state.socket.emit('room:start', state.room.id));
  q('#setMode') && ['#setMode','#setCount','#setTimer'].forEach(()=>{});
  ['#setMode','#setCount','#setTimer'].forEach(sel => q(sel) && q(sel).addEventListener('change', ()=> state.socket.emit('room:updateSettings', state.room.id, { mode:q('#setMode').value, questionCount:Number(q('#setCount').value), timer:Number(q('#setTimer').value) })));
  document.querySelectorAll('.lobby-mod').forEach(btn=> btn.onclick = ()=> { const mods=[...state.room.settings.modifiers]; const m=btn.dataset.mod; const i=mods.indexOf(m); if(i>=0) mods.splice(i,1); else mods.push(m); state.socket.emit('room:updateSettings', state.room.id, { modifiers:mods }); });
  q('#sendChat') && (q('#sendChat').onclick = ()=> { state.socket.emit('chat:send',{ roomId: state.room.id, text:q('#chatInput').value }); q('#chatInput').value=''; });
  document.querySelectorAll('.react-btn').forEach(btn=> btn.onclick = ()=> state.socket.emit('chat:send',{ roomId:state.room.id, text:'', reaction:btn.dataset.react }));
  q('#spectateBtn') && (q('#spectateBtn').onclick = ()=> toast(`Share room code ${state.room.id} for spectators.`));
}
function battleShell(){
  const qn = state.currentQuestion;
  if(!qn) return `<div class="quest-card"><h2>Preparing battle…</h2></div>`;
  return `
  <div class="question-card">
    <div class="battle-header"><div><div class="eyebrow">Live Trial</div><h2>${qn.question.prompt}</h2></div><div><span class="pill">${qn.question.category}</span> <span class="pill">${qn.questionNumber}/${qn.totalQuestions}</span></div></div>
    <p class="small">Difficulty: ${qn.question.difficulty} · Room ${state.room.id}</p>
    <div class="options">${qn.question.options.map((o,i)=>`<button class="option battle-option" data-i="${i}">${o}</button>`).join('')}</div>
    <div class="grid-3" style="margin-top:18px">${state.room.players.map(p=>`<div class="stat-card"><strong>${p.name}</strong><div class="progressbar"><span style="width:${Math.min(100,p.score)}%"></span></div><p>${p.score} points</p></div>`).join('')}</div>
  </div>`;
}
function renderBattle(){ renderMultiplayer(); document.querySelectorAll('.battle-option').forEach(btn=> btn.onclick = ()=> { document.querySelectorAll('.battle-option').forEach(b=>b.disabled=true); state.socket.emit('battle:answer',{ roomId: state.room.id, answerIndex:Number(btn.dataset.i) }); }); }
function markBattleAnswer(payload){ document.querySelectorAll('.battle-option').forEach((b,i)=>{ if(i===payload.correctAnswer) b.classList.add('correct'); }); if(!payload.correct){ toast('A scholar missed the mark.'); } }
function renderResults(payload){
  screens.content.innerHTML = `
    <div class="results-card">
      <div class="eyebrow">Victory Screen</div>
      <h2>${payload.winner.name} claims the manuscript laurels</h2>
      <p class="rank-banner">Mode: ${payload.settings.mode} · Modifiers: ${payload.settings.modifiers.join(', ')}</p>
      <div class="grid-3">${payload.players.map(p=>`<div class="stat-card"><h3>${p.name}</h3><p>${p.score} points</p></div>`).join('')}</div>
      <div class="row" style="margin-top:16px"><button class="gold" id="rematchBtn">Rematch</button><button class="ghost" id="leaveBtn">Back to Menu</button></div>
    </div>`;
  q('#rematchBtn').onclick = ()=> state.socket.emit('battle:rematch', payload.roomId);
  q('#leaveBtn').onclick = ()=> { state.room = null; renderMultiplayer(); };
}

function renderFriends(){ screens.content.innerHTML = `<div class="grid-2"><div class="quest-card"><div class="eyebrow">Friends</div><h2>Companions & Invites</h2><p>Guest-to-account upgrades, richer social UI, and shared room codes are ready for testing.</p><div class="row"><input id="friendEmail" placeholder="Friend email" style="flex:1" /><button class="gold" id="friendBtn">Send Request</button></div></div><div class="quest-card"><h3>Suggested upgrades</h3><p>Profile banners, emblems, and richer friend states can expand from this base.</p></div></div>`; q('#friendBtn').onclick = ()=> toast(`Invitation drafted for ${q('#friendEmail').value || 'your friend'}`); }
async function renderProgress(){ const board = await api('/api/leaderboard'); const m = await api('/api/matches'); screens.content.innerHTML = `<div class="grid-2"><div class="quest-card"><div class="eyebrow">Progress</div><h2>${state.user.rank} Path</h2><div class="progressbar"><span style="width:${Math.min(100,(state.user.xp/500)*100)}%"></span></div><p>${state.user.xp} XP · ${state.user.stats.wins} wins · ${state.user.stats.matches} matches</p><h3>Leaderboard</h3>${board.users.map((u,i)=>`<div class="battle-header"><span>#${i+1} ${u.name}</span><span class="pill">${u.rank} · ${u.xp}</span></div>`).join('')}</div><div class="quest-card"><h3>Recent Match History</h3>${m.matches.map(x=>`<div class="stat-card"><strong>${new Date(x.playedAt).toLocaleString()}</strong><p>${x.settings.mode} · Winner ${x.players.find(p=>p.id===x.winnerId)?.name || 'Unknown'}</p></div>`).join('') || '<p class="small">No matches recorded yet.</p>'}</div></div>`; }
function renderSettings(){ screens.content.innerHTML = `<div class="grid-2"><div class="quest-card"><div class="eyebrow">Settings</div><h2>Accessibility & Atmosphere</h2><div class="row"><button class="ghost" id="toggleMotion">${state.reduced?'Disable':'Enable'} Reduced Motion</button><button class="ghost" id="toggleSound">${state.sound?'Mute':'Enable'} Sound</button></div><p class="small">Large text, color contrast, and saved preferences can be expanded from this system.</p></div><div class="quest-card"><h3>First-Time Tutorial</h3><div class="tutorial">Singleplayer opens your study trials. Multiplayer lets you queue, create a room, set prematch parameters, chat, ready up, and battle. Guests can play instantly and later upgrade into full accounts.</div></div></div>`; q('#toggleMotion').onclick=()=>q('#motionBtn').click(); q('#toggleSound').onclick=()=>q('#soundBtn').click(); }
function showTutorial(){ q('#authPanel').classList.remove('hidden'); toast('Choose an account or guest entry, then open Singleplayer or Multiplayer from the scriptorium menu.'); }
function shuffle(a){ return [...a].sort(()=>Math.random()-0.5); }
