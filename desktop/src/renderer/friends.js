// 친구 탭: 친구 · 쪽지 · 채팅 · 함께 보기(메모·일정) — 모바일 웹앱
// 내용은 social-core.js가 친구끼리만 열리게 잠가서 주고받음
(function () {
  'use strict';
  const SC = window.MallangSocial;
  const $ = (id) => document.getElementById(id);
  let X = null;          // app.js가 넘겨주는 도구 (setup)
  let E = null;          // 친구 엔진
  let on = false, sub = 'friends', noteBox = 'in', room = null, noteOpen = null, timer = 0, started = 0;
  const popped = new Set();     // 이미 띄운 '바뀌었어요' (id:ver)
  const toasted = new Set();
  const esc = (s) => X.esc(s == null ? '' : String(s));
  const svg = (p, s = 18, w = 2) => '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  const IC = {
    chat: svg('<path d="M4 5.5h16v10H9l-4 3.5v-3.5H4z"/>'),
    note: svg('<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="M4 7l8 6 8-6"/>'),
    memo: svg('<rect x="4" y="3.5" width="16" height="17" rx="4"/><path d="M8 9h8M8 13h8M8 17h5"/>', 16, 2.1),
    cal: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="4"/><path d="M3.5 10h17M8 3v4M16 3v4"/>', 16, 2.1),
    sync: svg('<path d="M20 12a8 8 0 0 1-14.3 4.9M4 12A8 8 0 0 1 18.3 7.1"/><path d="M18.5 3v4.3h-4.3M5.5 21v-4.3h4.3"/>', 14, 2.2),
    more: svg('<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>'),
    back: svg('<path d="M15 5l-7 7 7 7"/>', 22, 2.2),
    plus: svg('<path d="M12 5v14M5 12h14"/>', 20, 2.4),
    send: svg('<path d="M4 12l16-8-6 16-2.5-6.5z"/>', 19, 2),
    pen: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/>', 17, 2),
    check: svg('<path d="M5 12l4 4 10-10"/>', 14, 3.4),
    unfriend: svg('<circle cx="9.5" cy="8" r="3.5"/><path d="M3 20a6.5 6.5 0 0 1 13 0M16 11h6"/>', 19, 2),
    block: svg('<circle cx="12" cy="12" r="8"/><path d="M6.5 6.5l11 11"/>', 19, 2),
    pop: svg('<path d="M14 4h6v6M20 4l-8 8"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>', 18, 2),
    x: svg('<path d="M6 6l12 12M18 6L6 18"/>', 20, 2.2),
    search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>'),
    share: svg('<circle cx="8" cy="9" r="3"/><circle cx="16.5" cy="9.5" r="2.5"/><path d="M3 19a5 5 0 0 1 10 0M13.5 18.5a4 4 0 0 1 7 0"/>', 17, 2),
  };
  const layer = () => (X && X.layer && X.layer()) || document.body;   // PC: 목록바 판 안에 띄워야 눌림
  const chip = (k, cls) => '<span class="ich' + (cls ? ' ' + cls : '') + '">' + IC[k] + '</span>';
  const AVC = ['#F25F5C', '#FF8C69', '#FFA62B', '#3DBE7A', '#2EC4B6', '#3FA7F0', '#4A6CF7', '#7C5CFF', '#B15EFF', '#F368E0', '#FF6B9D', '#A47551'];
  const avColor = (u) => { let h = 0; for (const ch of String(u)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return AVC[h % AVC.length]; };
  const fr = (uid) => (E && E.S.friends.get(uid)) || null;
  const nameOf = (f) => (!f ? '알 수 없음' : f.bot ? '말랑봇' : f.username);
  // 프로필 사진: 말랑이(m:이름) · 이모지(e:😊) · 없으면 아이디 첫 글자
  const MALLANG = [['peach', 'bunny-3d-peach.png', '피치'], ['sky', 'bunny-3d-sky.png', '하늘'], ['lemon', 'bunny-3d-lemon.png', '레몬'], ['forest', 'bunny-3d-forest.png', '숲'], ['aurora', 'bunny-3d-aurora.png', '오로라'], ['xmas', 'bunny-3d-xmas.png', '크리스마스'], ['halloween', 'bunny-3d-halloween.png', '할로윈'], ['basic', 'bunny.png', '기본'], ['draw', 'bunny-draw.svg', '드로잉']];
  const EMOJI = ['🐰', '🐻', '🐱', '🐶', '🦊', '🐼', '🐨', '🐯', '🐷', '🐸', '🐥', '🐧', '🦄', '🐹', '🐳', '🐙', '🌸', '🌷', '🌻', '🍑', '🍓', '🍀', '⭐', '🌙', '☁️', '🌈', '🎀', '💜', '☕', '🍰'];
  const avFace = (avatar, fallback, bot) => {
    const a = String(avatar || '');
    if (a.startsWith('m:')) { const m = MALLANG.find((x) => x[0] === a.slice(2)); if (m) return '<img src="' + m[1] + '" alt="" draggable="false">'; }
    if (a.startsWith('e:')) return '<i class="em">' + esc(a.slice(2)) + '</i>';
    return esc(bot ? '봇' : String(fallback || '?').slice(0, 1).toUpperCase());
  };
  const av = (f, cls) => { const a = (f && f.avatar) || (f && f.bot ? 'm:peach' : ''); return '<span class="fAv' + (cls ? ' ' + cls : '') + (a ? ' pic' : '') + '" style="--c:' + avColor(f ? f.username : '?') + '">' + avFace(a, f && f.username, f && f.bot) + '</span>'; };
  const meF = () => ({ username: (E && E.S.username) || (X && X.username && X.username()) || '나', avatar: E && E.S.avatar, bot: false });
  const who = (f) => '<b>' + esc(nameOf(f)) + '</b>' + (f && f.bot ? '<i class="tTag">테스트</i>' : '');
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  function when(iso) {
    const d = new Date(iso), n = new Date();
    const hm = (d.getHours() < 12 ? '오전 ' : '오후 ') + (((d.getHours() + 11) % 12) + 1) + ':' + String(d.getMinutes()).padStart(2, '0');
    if (d.toDateString() === n.toDateString()) return hm;
    const y = new Date(n); y.setDate(n.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return '어제';
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
  }
  const dayLabel = (iso) => { const d = new Date(iso); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + WD[d.getDay()] + '요일'; };
  const kdate = (k) => { const p = String(k || '').split('-').map(Number); if (p.length < 3) return k || ''; const d = new Date(p[0], p[1] - 1, p[2]); return p[1] + '월 ' + p[2] + '일(' + WD[d.getDay()] + ')'; };
  const ktime = (t) => (/^\d{2}:\d{2}$/.test(t || '') ? +t.slice(0, 2) + '시' + (+t.slice(3) ? +t.slice(3) + '분' : '') : '종일');

  // ───────── 켜기·끄기 ─────────
  async function setup(x) {
    X = x;
    stop();
    E = null; on = false; started = Date.now();
    showTab();
    if (!X.engine && (!SC || !X.holder.session || !X.getKey())) return;
    const eng = X.engine ? X.engine(onChange) : SC.Engine({ holder: X.holder, key: X.getKey(), me: X.holder.session.userId, onChange });
    try { await eng.init(); } catch (e) { return; }
    if (!eng.S.ok || !eng.S.ready) { showTab(); return; }
    E = eng; on = true;
    showTab();
    if (X.standalone) { await E.poll().catch(() => {}); if (X.standalone.kind === 'chat') openRoom(X.standalone.id, true); else openNote(+X.standalone.id, true); }
    tick(true);
  }
  function stop() { clearTimeout(timer); timer = 0; on = false; closeAll(); showTab(); }
  function showTab() {
    if (X && X.showTab) { X.showTab(on); if (!on && X.view() === 'friends') X.setView(X.homeView || 'memos'); return; }
    const t = document.querySelector('.tab[data-view="friends"]');
    if (t) t.hidden = !on;
    const s = $('edShare'); if (s) s.hidden = !on;
    if (!on && X && X.view() === 'friends') X.setView('memos');
  }
  async function tick(first) {
    clearTimeout(timer);
    if (!on) return;
    const passive = X.passivePoll && !room && X.view() !== 'friends';   // PC: 안 보고 있을 땐 메인 프로세스가 알아서 받음
    if (document.visibilityState === 'visible' && !passive) { try { await E.poll(); } catch (e) { /* 다음에 */ } }
    if (first) { badge(); if (X.view() === 'friends') render(); }
    const ms = document.visibilityState !== 'visible' ? 60000 : room ? 2500 : X.view() === 'friends' ? 5000 : 15000;
    timer = setTimeout(() => tick(false), ms);
  }
  document.addEventListener('visibilitychange', () => { if (on && document.visibilityState === 'visible') tick(false); });
  const kick = () => { if (on) setTimeout(() => tick(false), 300); };
  const callBot = (body) => {
    if (X && X.callBot) return X.callBot(body || { action: 'tick' }).then((r) => { kick(); setTimeout(kick, 1500); return r; });
    if (!E || !X.holder.session) return Promise.resolve(null);
    return fetch(window.MallangCloud.CONFIG.url + '/functions/v1/mallang-bot', {
      method: 'POST', headers: { apikey: window.MallangCloud.CONFIG.key, Authorization: 'Bearer ' + X.holder.session.access, 'Content-Type': 'application/json' }, body: JSON.stringify(body || { action: 'tick' })
    }).then((r) => r.json()).catch(() => null).then((r) => { kick(); setTimeout(kick, 1500); return r; });
  };
  const botTouch = (uid) => { const f = fr(uid); if (f && f.bot) callBot({ action: 'tick' }); };

  function onChange(ch) {
    for (const m of ch.msgs) {
      if (m.out || m.read_at || m.hidden || Date.parse(m.created_at) < started - 5000 || toasted.has(m.id)) continue;
      toasted.add(m.id);
      if (X.standalone || (room === m.other && m.kind === 'chat' && document.visibilityState === 'visible')) continue;
      const f = fr(m.other);
      X.toast(nameOf(f) + (m.kind === 'note' ? '님이 쪽지를 보냈어요' : ': ' + String((m.data && (m.data.card ? '함께 보기를 보냈어요' : m.data.x)) || '').slice(0, 40)));
    }
    for (const s of ch.shares) if (!X.standalone && !s.out && s.status === 'pending' && Date.parse(s.created_at) > started - 5000 && !toasted.has('s' + s.id)) { toasted.add('s' + s.id); X.toast(nameOf(fr(s.other)) + '님이 ' + (s.kind === 'memo' ? '메모' : '일정') + '를 함께 보자고 해요'); }
    badge();
    if (room) renderRoom(true);
    else if (noteOpen == null && X.view() === 'friends' && !typingIn($('vFriends'))) render();
    if (X.view() === 'memos' && ch.shares.length) X.render();
    maybePop();
  }
  const typingIn = (el) => { const a = document.activeElement; return !!(el && a && el.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)); };

  // ───────── 개수 ─────────
  const pendingIn = () => [...E.S.friends.values()].filter((f) => f.status === 'pending' && !f.mine);
  const sharesIn = () => [...E.S.shares.values()].filter((s) => !s.out && s.data && s.status === 'pending');
  const changes = () => [...E.S.shares.values()].filter((s) => !s.out && s.data && s.status === 'accepted' && s.ver > s.seen_ver);
  const unread = (kind) => [...E.S.msgs.values()].filter((m) => !m.out && !m.read_at && !m.hidden && m.kind === kind);
  function counts() {
    if (!E) return { f: 0, n: 0, c: 0 };
    return { f: pendingIn().length + sharesIn().length + changes().length, n: unread('note').length, c: unread('chat').length };
  }
  function badge() {
    const c = counts(), n = c.f + c.n + c.c;
    const t = X && X.badgeEl ? X.badgeEl() : document.querySelector('.tab[data-view="friends"] .tbadge');
    if (t) { t.textContent = n > 99 ? '99+' : n; t.hidden = !n; }
  }

  // ───────── 친구 탭 ─────────
  function render() {
    const v = $('vFriends');
    if (!v) return;
    if (!E) { v.innerHTML = '<div class="empty">친구 기능을 불러오는 중이에요</div>'; return; }
    const c = counts();
    const cnt = (n) => (n ? '<span class="cnt">' + (n > 99 ? '99+' : n) + '</span>' : '');
    v.innerHTML = '<div class="seg" role="tablist">' +
      [['friends', '친구', c.f], ['notes', '쪽지', c.n], ['chats', '채팅', c.c]].map(([k, n, x]) => '<button class="segb' + (sub === k ? ' on' : '') + '" type="button" data-sub="' + k + '">' + n + cnt(x) + '</button>').join('') + '</div>' +
      '<div id="fBody">' + (sub === 'friends' ? friendsHtml() : sub === 'notes' ? notesHtml() : chatsHtml()) + '</div>';
    const fab = document.querySelector('.fabNote'); if (fab) fab.remove();
    if (sub === 'notes' && X.view() === 'friends') {
      layer().insertAdjacentHTML('beforeend', '<button class="fabNote" type="button">' + IC.pen + ' 쪽지 쓰기</button>');
      document.querySelector('.fabNote').onclick = () => compose();
    }
  }
  function leaveView() { const fab = document.querySelector('.fabNote'); if (fab) fab.remove(); }

  function diffRows(s) {
    const a = localData(s), b = s.data || {};
    const row = (k, o, n) => '<div class="dl"><em>' + k + '</em><span class="dv">' + (o != null ? '<s>' + esc(o) + '</s> <i>→</i> ' : '') + '<ins>' + esc(n) + '</ins></span></div>';
    const out = [];
    if (s.kind === 'event') {
      if (!a || a.date !== b.date) out.push(row('날짜', a ? kdate(a.date) : null, kdate(b.date)));
      if (!a || (a.t || '') !== (b.t || '')) out.push(row('시간', a ? ktime(a.t) : null, ktime(b.t)));
      if (!a || (a.title || '') !== (b.title || '')) out.push(row('이름', a ? a.title || '(이름 없음)' : null, b.title || '(이름 없음)'));
      if (a && (a.r || '') !== (b.r || '')) out.push(row('반복', X.repeatName(a.r), X.repeatName(b.r)));
    } else {
      if (!a || (a.title || '') !== (b.title || '')) out.push(row('제목', a ? a.title || '제목 없음' : null, b.title || '제목 없음'));
      if (!a || memoBody(a) !== memoBody(b)) out.push('<div class="dl"><em>내용</em><span class="pvx">' + esc(memoBody(b).slice(0, 80) || '(비어 있음)') + '</span></div>');
    }
    return out.join('') || '<div class="dl"><em></em><span class="pvx">바뀐 곳이 없어요</span></div>';
  }
  const memoBody = (d) => (d.type === 'check' ? (d.items || []).map((x) => (x.d ? '☑ ' : '☐ ') + x.t).join(' · ') : d.type === 'table' ? '표' : String(d.text || '').replace(/\s+/g, ' '));
  const shareTitle = (s) => (s.data ? (s.kind === 'event' ? s.data.title || '(이름 없음)' : s.data.title || '제목 없음') : '(열 수 없음)');
  const shareSub = (s) => (s.kind === 'event' && s.data ? kdate(s.data.date) + ' ' + ktime(s.data.t) : s.data ? memoBody(s.data).slice(0, 60) : '');

  function friendsHtml() {
    const list = [...E.S.friends.values()];
    const acc = list.filter((f) => f.status === 'accepted').sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
    const reqIn = pendingIn(), reqOut = list.filter((f) => f.status === 'pending' && f.mine), blocked = list.filter((f) => f.status === 'blocked');
    let h = '<button class="meRow" type="button" data-act="myAv">' + av(meF()) + '<span class="fWho"><b>' + esc(meF().username) + '</b><span>내 프로필 사진 바꾸기</span></span><span class="rbGo">›</span></button>' +
      (X.popOut ? '<div class="winPref"><button type="button" class="toggle mini" data-act="prefChat" aria-pressed="' + !!X.pref('chatWin') + '"><span>채팅은 새 창으로</span><span class="track"><span class="knob"></span></span></button><button type="button" class="toggle mini" data-act="prefNote" aria-pressed="' + !!X.pref('noteWin') + '"><span>쪽지는 새 창으로</span><span class="track"><span class="knob"></span></span></button></div>' : '') +
      '<div class="fAdd"><label class="search">' + IC.search + '<span class="sr">친구 아이디</span><input id="fAddIn" placeholder="친구 아이디로 추가" autocomplete="off" autocapitalize="none" spellcheck="false"></label><button id="fAddGo" class="smallPrimary" type="button">추가</button></div>';
    const news = sharesIn().map((s) => '<div class="fCard fNote" data-sid="' + s.id + '"><div class="fRow" style="padding:0">' + av(fr(s.other), 'sm') + '<div class="fWho"><div class="t">' + who(fr(s.other)) + '님이 ' + (s.kind === 'memo' ? '메모' : '일정') + '를 함께 보자고 해요</div></div><span class="fTime">' + when(s.created_at) + '</span></div>' +
      '<div class="fDiff"><div class="dh">' + chip(s.kind === 'memo' ? 'memo' : 'cal') + '<b>' + esc(shareTitle(s)) + '</b></div><div class="dl"><em></em><span class="pvx">' + esc(shareSub(s)) + '</span></div></div>' +
      '<div class="fBtns"><button class="fMini" type="button" data-act="shNo">거절</button><button class="fMini go" type="button" data-act="shYes">받기</button></div></div>').join('') +
      changes().map((s) => '<div class="fCard fNote" data-sid="' + s.id + '"><div class="fRow" style="padding:0">' + av(fr(s.other), 'sm') + '<div class="fWho"><div class="t">' + who(fr(s.other)) + '님이 함께 보는 ' + (s.kind === 'memo' ? '메모' : '일정') + '를 바꿨어요</div></div><span class="fTime">' + when(s.updated_at) + '</span></div>' +
      '<div class="fDiff"><div class="dh">' + chip(s.kind === 'memo' ? 'memo' : 'cal') + '<b>' + esc(shareTitle(s)) + '</b><span class="tg">' + IC.sync + '변경</span></div>' + diffRows(s) + '</div>' +
      '<div class="fBtns"><button class="fMini" type="button" data-act="keep">내 것 그대로</button><button class="fMini go" type="button" data-act="apply">바뀐 대로 적용</button></div></div>').join('');
    if (news) h += '<div class="fH">새 소식</div>' + news;
    if (reqIn.length) h += '<div class="fH">받은 친구 요청</div><div class="fCard">' + reqIn.map((f) => '<div class="fRow" data-uid="' + f.uid + '">' + av(f) + '<div class="fWho">' + who(f) + '<span>@' + esc(f.username) + '</span></div><div class="fBtns"><button class="fMini" type="button" data-act="frNo">거절</button><button class="fMini go" type="button" data-act="frYes">수락</button></div></div>').join('') + '</div>';
    h += '<div class="fH">내 친구 <span class="fHn">' + acc.length + '명</span></div>';
    h += acc.length ? '<div class="fCard">' + acc.map((f) => '<div class="fRow" data-uid="' + f.uid + '">' + av(f) + '<div class="fWho">' + who(f) + '<span>@' + esc(f.username) + friendShareSum(f.uid) + '</span></div><div class="fBtns"><button class="fIb" type="button" data-act="chat" aria-label="채팅">' + IC.chat + '</button><button class="fIb" type="button" data-act="note" aria-label="쪽지">' + IC.note + '</button><button class="fIb" type="button" data-act="more" aria-label="더보기">' + IC.more + '</button></div></div>').join('') + '</div>'
      : '<div class="fCard fEmpty">아직 친구가 없어요. 위에서 친구 아이디로 추가해 보세요' + (E.S.admin ? '<br><button class="fMini go" type="button" data-act="botAdd" style="margin-top:10px">말랑봇(테스트 친구) 추가하기</button>' : '') + '</div>';
    if (reqOut.length) h += '<div class="fH">보낸 친구 요청</div><div class="fCard">' + reqOut.map((f) => '<div class="fRow" data-uid="' + f.uid + '">' + av(f) + '<div class="fWho">' + who(f) + '<span>수락을 기다리는 중</span></div><div class="fBtns"><button class="fMini" type="button" data-act="frCancel">취소</button></div></div>').join('') + '</div>';
    const outShares = [...E.S.shares.values()].filter((s) => s.out && (s.status === 'pending' || s.status === 'accepted'));
    if (outShares.length) h += '<div class="fH">내가 함께 보내는 것</div><div class="fCard">' + outShares.map((s) => '<div class="fRow" data-sid="' + s.id + '">' + chip(s.kind === 'memo' ? 'memo' : 'cal', 'md') + '<div class="fWho"><b>' + esc(shareTitle(s)) + '</b><span>' + esc(nameOf(fr(s.other))) + ' · ' + (s.status === 'pending' ? '받기를 기다리는 중' : '함께 보는 중') + '</span></div><div class="fBtns"><button class="fMini" type="button" data-act="shEnd">그만 보기</button></div></div>').join('') + '</div>';
    if (blocked.length) h += '<div class="fH">차단한 사람</div><div class="fCard">' + blocked.map((f) => '<div class="fRow" data-uid="' + f.uid + '">' + av(f) + '<div class="fWho">' + who(f) + '<span>@' + esc(f.username) + '</span></div><div class="fBtns"><button class="fMini" type="button" data-act="unblock">차단 풀기</button></div></div>').join('') + '</div>';
    return h + '<p class="small center">친구가 수락해야 메모·일정·메시지를 주고받을 수 있어요.<br>주고받는 내용은 두 사람만 열 수 있게 잠겨서 보내져요.</p>';
  }
  function friendShareSum(uid) {
    const n = [...E.S.shares.values()].filter((s) => s.other === uid && s.status === 'accepted').length;
    return n ? ' · 함께 보는 중 ' + n + '개' : '';
  }
  function notesHtml() {
    const list = [...E.S.msgs.values()].filter((m) => m.kind === 'note' && !m.hidden && (noteBox === 'in' ? !m.out : m.out)).sort((a, b) => b.id - a.id);
    return '<div class="fSub"><button type="button" data-box="in" class="' + (noteBox === 'in' ? 'on' : '') + '">받은 쪽지</button><button type="button" data-box="out" class="' + (noteBox === 'out' ? 'on' : '') + '">보낸 쪽지</button></div>' +
      (list.length ? list.map((m) => { const f = fr(m.other), d = m.data || {}; return '<button class="nItem' + (m.out || m.read_at ? ' read' : '') + '" type="button" data-note="' + m.id + '"><div class="top1">' + av(f, 'sm') + (m.out ? '<span>받는 사람</span>' : '') + who(f) + '<span class="fTime">' + when(m.created_at) + '</span></div><div class="tt">' + (!m.out && !m.read_at ? '<i class="dot"></i>' : '') + esc(d.t || (m.data ? '제목 없음' : '(열 수 없는 쪽지)')) + '</div><div class="pv">' + esc(String(d.x || '').replace(/\s+/g, ' ')) + '</div>' + (d.att ? '<span class="att">' + chip('memo', 'xs') + '메모 · ' + esc((d.att.data && d.att.data.title) || '제목 없음') + '</span>' : '') + (m.out ? '<span class="nRd">' + (m.read_at ? '읽음' : '안 읽음') + '</span>' : '') + '</button>'; }).join('')
        : '<div class="empty">' + (noteBox === 'in' ? '받은 쪽지가 없어요' : '보낸 쪽지가 없어요') + '</div>');
  }
  function chatsHtml() {
    const by = new Map();
    for (const m of E.S.msgs.values()) if (m.kind === 'chat' && !m.hidden) { const o = by.get(m.other); if (!o || o.id < m.id) by.set(m.other, m); }
    const rows = [...by.values()].sort((a, b) => b.id - a.id);
    if (!rows.length) return '<div class="empty">아직 대화가 없어요<br>친구 목록에서 말풍선 버튼을 눌러 대화를 시작해 보세요</div>';
    return '<div class="fCard" style="padding:6px 14px">' + rows.map((m) => {
      const f = fr(m.other), un = unread('chat').filter((x) => x.other === m.other).length;
      const last = m.data ? (m.data.card ? '함께 보기 · ' + (m.data.card.title || '') : m.data.x) : '(열 수 없는 메시지)';
      return '<button class="fRow cRow" type="button" data-uid="' + m.other + '">' + av(f) + '<div class="fWho">' + who(f) + '<span>' + (m.out ? '나: ' : '') + esc(String(last || '').replace(/\s+/g, ' ')) + '</span></div><div class="cSide"><span class="fTime">' + when(m.created_at) + '</span>' + (un ? '<span class="fUn">' + un + '</span>' : '<span class="fUn0"></span>') + '</div></button>';
    }).join('') + '</div><p class="small center">PC와 휴대폰 어디서든 같은 대화가 이어져요</p>';
  }

  // 친구 탭 누르기
  document.addEventListener('click', async (e) => {
    const v = $('vFriends');
    if (!E || !v || !v.contains(e.target)) return;
    const sb = e.target.closest('[data-sub]'); if (sb) { sub = sb.dataset.sub; render(); window.scrollTo({ top: 0 }); return; }
    const bx = e.target.closest('[data-box]'); if (bx) { noteBox = bx.dataset.box; render(); return; }
    if (e.target.closest('#fAddGo')) return addFriend();
    const nt = e.target.closest('[data-note]'); if (nt) return openNote(+nt.dataset.note);
    const cr = e.target.closest('.cRow'); if (cr) return openRoom(cr.dataset.uid);
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act, row = b.closest('[data-uid]'), card = b.closest('[data-sid]');
    const uid = row && row.dataset.uid, sid = card && card.dataset.sid;
    b.disabled = true;
    try {
      if (act === 'frYes' || act === 'frNo') { const r = await E.friendRespond(uid, act === 'frYes'); if (!r || !r.ok) X.toast(SC.errText(r)); else if (act === 'frYes') X.toast(nameOf(fr(uid)) + '님과 친구가 됐어요'); }
      else if (act === 'frCancel') await E.friendRemove(uid, false);
      else if (act === 'unblock') { if (await X.ask('차단을 풀까요?', '다시 친구 요청을 주고받을 수 있게 돼요.', '차단 풀기')) await E.friendRemove(uid, false); }
      else if (act === 'chat') return openRoom(uid);
      else if (act === 'note') return compose(uid);
      else if (act === 'more') return friendMenu(uid);
      else if (act === 'shYes') return acceptShare(sid);
      else if (act === 'shNo') { if (await X.ask('함께 보기를 거절할까요?', '보낸 사람에게는 거절했다고 표시돼요.', '거절')) await E.shareRespond(sid, false); }
      else if (act === 'apply') return applyChange(sid);
      else if (act === 'keep') { const s = E.S.shares.get(sid); if (s) { await E.shareSeen(sid, s.ver); X.toast('내 것은 그대로 둘게요'); } }
      else if (act === 'shEnd') { if (await X.ask('함께 보기를 그만할까요?', '친구에게 이미 간 내용은 친구 쪽에 그대로 남고, 앞으로 바뀌는 내용만 더 가지 않아요.', '그만 보기')) await E.shareEnd(sid); }
      else if (act === 'myAv') return avatarPicker();
      else if (act === 'prefChat' || act === 'prefNote') { const k = act === 'prefChat' ? 'chatWin' : 'noteWin'; X.setPref(k, !X.pref(k)); }
      else if (act === 'botAdd') { const r = await E.friendRequest('mallang_bot'); if (r && (r.ok || r.error === 'pending')) { X.toast('말랑봇에게 친구 요청을 보냈어요'); callBot({ action: 'tick' }); } else X.toast(SC.errText(r)); }
    } finally { b.disabled = false; }
    await E.poll().catch(() => {});
    badge(); render();
  });
  document.addEventListener('keydown', (e) => { if (e.target && e.target.id === 'fAddIn' && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addFriend(); } });
  async function addFriend() {
    const inp = $('fAddIn'); if (!inp) return;
    const u = inp.value.trim().replace(/^@/, '');
    if (!u) { inp.focus(); return; }
    const r = await E.friendRequest(u);
    if (r && r.ok) { X.toast(r.accepted ? '친구가 됐어요' : '친구 요청을 보냈어요'); inp.value = ''; const f = [...E.S.friends.values()].find((x) => x.username === u.toLowerCase()); if (u.toLowerCase() === 'mallang_bot' || (f && f.bot)) callBot({ action: 'tick' }); }
    else X.toast(SC.errText(r));
    await E.poll().catch(() => {}); render();
  }
  async function friendMenu(uid) {
    const f = fr(uid);
    sheet('<div class="shd">' + av(f) + '<div><h4>' + esc(nameOf(f)) + '</h4><p class="sub">@' + esc(f.username) + '</p></div></div>' +
      '<div class="mList"><button type="button" data-m="chat">' + chip('chat', 'md') + '<span><b>채팅하기</b></span></button><button type="button" data-m="note">' + chip('note', 'md') + '<span><b>쪽지 보내기</b></span></button>' +
      (f.bot ? '<button type="button" data-m="bot">' + chip('sync', 'md') + '<span><b>테스트 상황 만들기</b><small>말랑봇이 일정·메모 보내기, 바꾸기</small></span></button>' : '') +
      '<button type="button" data-m="remove" class="warn"><span class="ich md">' + IC.unfriend + '</span><span><b>친구 끊기</b><small>함께 보던 것도 끝나요 (받은 내용은 남아요)</small></span></button>' +
      '<button type="button" data-m="block" class="warn"><span class="ich md">' + IC.block + '</span><span><b>차단하기</b><small>서로 요청·메시지를 보낼 수 없어요</small></span></button></div>', async (m) => {
      if (m === 'chat') return openRoom(uid);
      if (m === 'note') return compose(uid);
      if (m === 'bot') return botTools();
      if (m === 'remove' && await X.ask('친구를 끊을까요?', nameOf(f) + '님과 함께 보던 메모·일정도 끝나요. 이미 받은 내용은 각자에게 남아요.', '친구 끊기')) { await E.friendRemove(uid, false); X.toast('친구를 끊었어요'); }
      if (m === 'block' && await X.ask('차단할까요?', '친구 관계와 함께 보기가 끝나고, 서로 요청·메시지를 보낼 수 없어요.', '차단')) { await E.friendRemove(uid, true); X.toast('차단했어요'); }
      await E.poll().catch(() => {}); render();
    });
  }
  function avatarPicker() {
    const cur = (E.S.avatar || '');
    sheet('<div class="shd">' + av(meF()) + '<div><h4>프로필 사진</h4><p class="sub">친구들에게 이렇게 보여요</p></div></div>' +
      '<div class="fH" style="margin:14px 4px 6px">말랑이</div><div class="avGrid">' + MALLANG.map((m) => '<button type="button" class="avOpt mal' + (cur === 'm:' + m[0] ? ' on' : '') + '" data-m="m:' + m[0] + '" title="' + m[2] + '"><img src="' + m[1] + '" alt="' + m[2] + '"></button>').join('') + '</div>' +
      '<div class="fH" style="margin:14px 4px 6px">이모지</div><div class="avGrid em">' + EMOJI.map((e) => '<button type="button" class="avOpt' + (cur === 'e:' + e ? ' on' : '') + '" data-m="e:' + e + '">' + e + '</button>').join('') + '</div>' +
      '<button type="button" class="avOpt plain' + (!cur ? ' on' : '') + '" data-m="">' + av({ username: meF().username }) + '<span>아이디 첫 글자로 (기본)</span></button>', async (v) => {
      const r = await E.setAvatar(v);
      X.toast(r && r.ok ? '프로필 사진을 바꿨어요' : '잠시 후 다시 해 주세요');
      render();
    });
  }
  function botTools() {
    sheet('<div class="shd">' + chip('sync', 'md') + '<div><h4>테스트 상황 만들기</h4><p class="sub">말랑봇이 서버에서 바로 움직여요</p></div></div><div class="mList">' +
      [['chat', 'chat', '말랑봇이 채팅 보내기'], ['note', 'note', '말랑봇이 쪽지 보내기'], ['share_event', 'cal', '말랑봇이 일정 함께 보기'], ['share_memo', 'memo', '말랑봇이 메모 함께 보기'], ['change', 'sync', '말랑봇이 보낸 것 고치기', '‘바뀌었어요’ 알림을 시험해요']]
        .map(([a, ic, t, s]) => '<button type="button" data-m="' + a + '">' + chip(ic, 'md') + '<span><b>' + t + '</b>' + (s ? '<small>' + s + '</small>' : '') + '</span></button>').join('') + '</div>', async (a) => {
      X.toast('말랑봇에게 부탁했어요');
      const r = await callBot({ action: a });
      if (!r || r.error) X.toast('말랑봇이 응답하지 않아요');
    });
  }

  // ───────── 함께 보기 받기·적용 ─────────
  const memoData = (m) => ({ title: m.title || '', text: m.text || '', items: (m.items || []).map((x) => ({ t: x.t, d: !!x.d })), type: m.type || 'text', table: m.type === 'table' ? m.table || null : null });
  const newSid = () => 'e' + window.MallangCloud.uid().replace(/-/g, '').slice(0, 14);
  // 내 메모·일정 다루기 — 모바일은 여기 것을, PC는 X.data(메인 프로세스 연결)로 바꿔 끼움
  const mobileData = {
    memos: () => X.st().memos.map((m) => ({ uid: m.uid, title: m.title, mt: m.mt || 0, data: memoData(m) })),
    memo: (uid) => { const m = X.st().memos.find((x) => x.uid === uid); return m ? { uid, title: m.title, mt: m.mt || 0, data: memoData(m) } : null; },
    findEvent(ref) {
      for (const [k, list] of Object.entries(X.st().events)) { const i = (list || []).findIndex((e) => e.sid === ref); if (i >= 0) return { k, i, ev: list[i] }; }
      return null;
    },
    events() {
      const st = X.st(), today = X.dateKey(new Date());
      return Object.keys(st.events).filter((k) => k >= today).sort().slice(0, 60).flatMap((k) => st.events[k].map((ev, i) => ({ k, i, ev }))).slice(0, 40);
    },
    ensureSid(k, i, fresh) {
      const ev = (X.st().events[k] || [])[i]; if (!ev) return null;
      if (!ev.sid || fresh) { ev.sid = newSid(); X.markEvent(k); }
      return ev.sid;
    },
    writeLocal(s, data) {
      const st = X.st();
      if (s.kind === 'memo') {
        let m = s.recip_ref && st.memos.find((x) => x.uid === s.recip_ref);
        if (!m) {
          m = { uid: window.MallangCloud.uid(), title: '', text: '', items: [], type: 'text', mark: null, markColor: '#E8456B', slot: st.memos.length % 5 };
          const ords = st.memos.map((x) => x.ord).filter((v) => typeof v === 'number');
          if (ords.length) m.ord = Math.min(...ords) - 1;
          st.memos.push(m);
        }
        const c = X.contentOf({ ...m, ...data });
        Object.assign(m, { title: c.title, text: c.text, items: c.items, type: c.type, table: c.table });
        X.touch(m);
        return m.uid;
      }
      const ref = s.recip_ref || newSid();
      const f = mobileData.findEvent(ref);
      if (f) { st.events[f.k].splice(f.i, 1); if (!st.events[f.k].length) delete st.events[f.k]; X.markEvent(f.k); }
      const ev = { t: /^\d{2}:\d{2}$/.test(data.t || '') ? data.t : '', title: String(data.title || ''), c: X.EVENT_COLORS[data.c] ? data.c : 'lav', sid: ref };
      if (['d', 'wd', 'w', 'm', 'y'].includes(data.r)) ev.r = data.r;
      const k = /^\d{4}-\d{2}-\d{2}$/.test(data.date || '') ? data.date : X.dateKey(new Date());
      (st.events[k] = st.events[k] || []).push(ev);
      X.markEvent(k);
      return ref;
    }
  };
  const D = () => (X && X.data) || mobileData;
  const findEvent = (ref) => D().findEvent(ref);
  function localData(s) {
    if (!s.recip_ref) return null;
    if (s.kind === 'memo') { const m = D().memo(s.recip_ref); return m ? m.data : null; }
    const f = findEvent(s.recip_ref);
    return f ? { date: f.k, t: f.ev.t, title: f.ev.title, c: f.ev.c, r: f.ev.r || '' } : null;
  }
  const writeLocal = (s, data) => Promise.resolve(D().writeLocal(s, data));
  async function acceptShare(sid) {
    const s = E.S.shares.get(sid);
    if (!s || !s.data) return;
    const ref = await writeLocal(s, s.data);
    const r = await E.shareRespond(sid, true, ref);
    if (!r || !r.ok) { X.toast('이미 끝난 함께 보기예요'); }
    else X.toast(s.kind === 'memo' ? '메모를 받았어요 · 메모 탭에 있어요' : kdate(s.data.date) + ' 일정에 넣었어요');
    botTouch(s.other);
    await E.poll().catch(() => {}); badge(); render(); X.render();
  }
  async function applyChange(sid) {
    const s = E.S.shares.get(sid);
    if (!s || !s.data) return;
    const ref = await writeLocal(s, s.data);
    await E.shareSeen(sid, s.ver, ref);
    X.toast('바뀐 내용으로 맞췄어요');
    closePop();
    await E.poll().catch(() => {}); badge(); render(); X.render();
  }
  // 앱을 볼 때 '바뀌었어요' 창 (한 번씩만)
  function maybePop() {
    if (!E || document.visibilityState !== 'visible' || $('fPop') || room || noteOpen != null || $('fSheet') || !X.idle()) return;
    const s = changes().find((x) => !popped.has(x.id + ':' + x.ver));
    if (!s) return;
    popped.add(s.id + ':' + s.ver);
    const f = fr(s.other);
    layer().insertAdjacentHTML('beforeend', '<div class="dim" id="fDim"></div><div class="chgPop" id="fPop" role="dialog" aria-modal="true" aria-label="바뀐 내용"><div class="hd">' + av(f) + '<div><b>' + (s.kind === 'memo' ? '메모' : '일정') + '가 바뀌었어요</b><span>' + esc(nameOf(f)) + '님이 함께 보는 ' + (s.kind === 'memo' ? '메모' : '일정') + '를 고쳤어요</span></div></div>' +
      '<div class="fDiff"><div class="dh">' + chip(s.kind === 'memo' ? 'memo' : 'cal') + '<b>' + esc(shareTitle(s)) + '</b><span class="tg">' + IC.sync + '변경</span></div>' + diffRows(s) + '</div>' +
      '<p class="small" style="margin:0 2px">‘내 것 그대로’를 고르면 내 쪽은 지금 내용으로 남아요</p>' +
      '<div class="noteBtns"><button type="button" data-p="keep">내 것 그대로</button><button type="button" class="go" data-p="apply">바뀐 대로 적용</button></div></div>');
    $('fDim').onclick = closePop;
    $('fPop').onclick = async (e) => {
      const b = e.target.closest('[data-p]'); if (!b) return;
      if (b.dataset.p === 'apply') return applyChange(s.id);
      await E.shareSeen(s.id, s.ver); closePop(); X.toast('내 것은 그대로 둘게요'); badge(); if (X.view() === 'friends') render();
    };
  }
  function closePop() { ['fPop', 'fDim'].forEach((id) => { const e = $(id); if (e) e.remove(); }); setTimeout(maybePop, 400); }

  // ───────── 내가 함께 보내기 ─────────
  function shareSheet(kind, ref, title, sub2, getData) {
    const acc = [...E.S.friends.values()].filter((f) => f.status === 'accepted');
    if (!acc.length) { X.toast('먼저 친구 탭에서 친구를 추가해 주세요'); return; }
    const cur = new Map(E.sharesOf(kind, ref).map((s) => [s.other, s]));
    const pick = new Set(cur.keys());
    const draw = () => '<div class="shd">' + chip(kind === 'memo' ? 'memo' : 'cal', 'md') + '<div><h4>' + esc(title) + '</h4><p class="sub">' + esc(sub2) + '</p></div></div><div class="fH" style="margin:14px 4px 4px">함께 볼 친구</div>' +
      acc.map((f) => { const s = cur.get(f.uid), onx = pick.has(f.uid); return '<button class="pick" type="button" data-u="' + f.uid + '"><span class="ck' + (onx ? ' on' : '') + '">' + (onx ? IC.check : '') + '</span>' + av(f) + '<div class="fWho">' + who(f) + '<span>' + (s ? (s.status === 'pending' ? '받기를 기다리는 중' : '함께 보는 중') : '@' + esc(f.username)) + '</span></div></button>'; }).join('') +
      '<div class="tip">' + IC.sync + '<span>내가 고치면 친구에게 알림이 가고, 친구가 바뀐 내용을 받을지 고를 수 있어요. 체크를 풀면 함께 보기가 끝나요.</span></div>' +
      '<button class="smallPrimary fGo" type="button" data-go="1">' + btnLabel() + '</button>';
    const btnLabel = () => { const add = [...pick].filter((u) => !cur.has(u)).length, rem = [...cur.keys()].filter((u) => !pick.has(u)).length; return add && rem ? add + '명 보내고 ' + rem + '명 그만 보기' : add ? add + '명에게 보내기' : rem ? rem + '명과 그만 보기' : '닫기'; };
    sheet(draw(), null, (el, e) => {
      const p = e.target.closest('.pick');
      if (p) { const u = p.dataset.u; if (pick.has(u)) pick.delete(u); else pick.add(u); el.innerHTML = '<div class="grab"></div>' + draw(); return true; }
      if (!e.target.closest('[data-go]')) return true;
      (async () => {
        closeSheet();
        const data = getData();
        let n = 0;
        for (const u of pick) if (!cur.has(u)) {
          const r = await E.shareCreate(u, kind, ref, data);
          if (r && r.ok) { n++; await E.send(u, 'chat', { x: '', card: { sid: r.id, kind, title: kind === 'memo' ? data.title || '제목 없음' : data.title || '(이름 없음)' } }); botTouch(u); } else X.toast(SC.errText(r));
        }
        for (const [u, s] of cur) if (!pick.has(u)) await E.shareEnd(s.id);
        if (n) X.toast(n + '명에게 함께 보기를 보냈어요');
        await E.poll().catch(() => {}); X.render(); badge();
      })();
      return false;
    });
  }
  function shareMemo(uid) {
    const m = D().memo(uid); if (!m || !E) return;
    shareSheet('memo', uid, m.title || '제목 없음', '메모 함께 보기', () => (D().memo(uid) || m).data);
  }
  function evData(k, ev) { const d = { date: k, t: ev.t || '', title: ev.title || '', c: ev.c || 'lav' }; if (ev.r) d.r = ev.r; return d; }
  async function shareEvent(k, i, ev) {
    if (!E || !ev) return;
    const owned = ev.sid && E.sharesOf('event', ev.sid).length;
    const recv = ev.sid && [...E.S.shares.values()].some((s) => !s.out && s.recip_ref === ev.sid && s.status === 'accepted');
    const sid = await D().ensureSid(k, i, !!(ev.sid && recv && !owned));   // 받은 일정을 다시 보내면 내 것으로 새로
    if (!sid) return;
    shareSheet('event', sid, ev.title || '(이름 없음)', kdate(k) + ' ' + ktime(ev.t), () => { const f = findEvent(sid); return f ? evData(f.k, f.ev) : evData(k, ev); });
  }
  // 고치면 같이 올림 (조금 모았다가)
  const pend = new Map();
  function later(key, fn) { clearTimeout(pend.get(key)); pend.set(key, setTimeout(() => { pend.delete(key); fn(); }, 1500)); }
  function onMemo(m) {
    if (!E || !m || !E.sharesOf('memo', m.uid).length) return;
    later('m' + m.uid, () => E.pushOwned('memo', m.uid, memoData(m)).then(() => botTouchAll('memo', m.uid)).catch(() => {}));
  }
  function onEvents(k) {
    if (!E) return;
    later('e' + k, async () => {
      for (const s of [...E.S.shares.values()]) {
        if (!s.out || s.kind !== 'event' || !(s.status === 'pending' || s.status === 'accepted')) continue;
        const f = findEvent(s.owner_ref);
        if (!f) { await E.shareEnd(s.id).catch(() => {}); continue; }   // 내가 일정을 지우면 함께 보기도 끝
        await E.pushOwned('event', s.owner_ref, evData(f.k, f.ev)).catch(() => {});
      }
      botTouchAll('event');
    });
  }
  function botTouchAll(kind, ref) { for (const s of E.S.shares.values()) if (s.out && s.kind === kind && (!ref || s.owner_ref === ref)) botTouch(s.other); }
  // 메모 목록·일정 줄에 붙는 '함께' 꼬리표
  function memoTag(uid) {
    if (!E) return '';
    const out = E.sharesOf('memo', uid), inn = [...E.S.shares.values()].find((s) => !s.out && s.kind === 'memo' && s.recip_ref === uid && s.status === 'accepted');
    if (!out.length && !inn) return '';
    const names = out.length ? out.map((s) => nameOf(fr(s.other))) : [nameOf(fr(inn.other))];
    return '<span class="togTag" title="' + esc('함께 보는 중 · ' + names.join(', ')) + '">' + IC.share + esc(names.slice(0, 2).join(', ')) + (names.length > 2 ? ' 외 ' + (names.length - 2) : '') + '</span>';
  }
  function eventShared(ev) {
    if (!E || !ev || !ev.sid) return false;
    return E.sharesOf('event', ev.sid).length > 0 || [...E.S.shares.values()].some((s) => !s.out && s.recip_ref === ev.sid && s.status === 'accepted');
  }

  // ───────── 채팅방 ─────────
  function openRoom(uid, here) {
    if (!here && X.popOut && X.pref('chatWin')) { X.popOut('chat', uid); return; }
    closeAll();
    room = uid;
    layer().insertAdjacentHTML('beforeend', '<div class="fRoom" id="fRoom" role="dialog" aria-modal="true"><div class="rTop"><button class="iconBtn" type="button" data-r="back" aria-label="' + (X.standalone ? '닫기' : '뒤로') + '">' + (X.standalone ? IC.x : IC.back) + '</button>' + av(fr(uid)) + '<div class="fWho">' + who(fr(uid)) + '<span>@' + esc((fr(uid) || {}).username) + '</span></div>' + (X.popOut && !X.standalone ? '<button class="iconBtn" type="button" data-r="pop" aria-label="새 창으로" title="새 창으로 떼어 내기">' + IC.pop + '</button>' : '') + '</div><div class="rBody" id="rBody"></div>' +
      '<div class="rIn"><div class="attMenu" id="attMenu" hidden><button type="button" data-r="attEv">' + chip('cal', 'md') + '<span><b>일정 함께 보기</b><small>고치면 친구에게 알려 줘요</small></span></button><button type="button" data-r="attMemo">' + chip('memo', 'md') + '<span><b>메모 함께 보기</b><small>고치면 친구에게 알려 줘요</small></span></button></div>' +
      '<button class="fIb" type="button" data-r="plus" aria-label="일정·메모 보내기">' + IC.plus + '</button><textarea id="rText" rows="1" placeholder="메시지 보내기" maxlength="2000"></textarea><button class="fIb send" type="button" data-r="send" aria-label="보내기">' + IC.send + '</button></div></div>');
    history.pushState({ fRoom: true }, '');
    document.body.classList.add('noScroll');
    renderRoom();
    $('fRoom').onclick = roomClick;
    $('rText').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendChat(); } });
    $('rText').addEventListener('input', () => { const t = $('rText'); t.style.height = 'auto'; t.style.height = Math.min(110, t.scrollHeight) + 'px'; });
    E.markRead(uid, 'chat').then(badge).catch(() => {});
    tick(false);
  }
  function renderRoom(fromPoll) {
    const body = $('rBody'); if (!body || !room) return;
    const atBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 60;
    const list = [...E.S.msgs.values()].filter((m) => m.kind === 'chat' && m.other === room && !m.hidden).sort((a, b) => a.id - b.id);
    let h = '', lastDay = '';
    const f = fr(room);
    for (const m of list) {
      const d = dayLabel(m.created_at); if (d !== lastDay) { h += '<span class="rDay">' + d + '</span>'; lastDay = d; }
      const t = '<span class="bt">' + (m.out ? '<span class="rd">' + (m.read_at ? '읽음' : '1') + '</span>' : '') + when(m.created_at).replace(/^(어제|\d+월 \d+일)$/, (x) => x) + '</span>';
      const data = m.data || { x: '(열 수 없는 메시지)' };
      const inner = data.card ? cardHtml(data.card, m) + (data.x ? '<div class="bub">' + esc(data.x) + '</div>' : '') : '<div class="bub">' + esc(data.x) + '</div>';
      h += m.out ? '<div class="mine" data-mid="' + m.id + '"><div class="bcol">' + inner + '</div>' + t + '</div>' : '<div class="theirs" data-mid="' + m.id + '">' + av(f, 'sm') + '<div class="bcol">' + inner + '</div>' + t + '</div>';
    }
    // 이 친구와 함께 보는 것 중 바뀐 것 → 대화 끝에 카드
    for (const s of changes().filter((x) => x.other === room)) h += '<div class="theirs">' + av(f, 'sm') + '<div class="bcol"><div class="shareCard chg" data-sid="' + s.id + '"><div class="sh">' + chip('sync') + '바뀌었어요</div><div class="sb"><b>' + esc(shareTitle(s)) + '</b><div class="fDiff mini">' + diffRows(s) + '</div></div><div class="sf"><button type="button" data-r="keep">그대로</button><button type="button" class="go" data-r="apply">바뀐 대로 적용</button></div></div></div></div>';
    body.innerHTML = h || '<div class="empty">' + esc(nameOf(f)) + '님에게 첫 메시지를 보내 보세요</div>';
    if (!fromPoll || atBottom) body.scrollTop = body.scrollHeight;
    if (fromPoll && document.visibilityState === 'visible' && unread('chat').some((m) => m.other === room)) E.markRead(room, 'chat').then(badge).catch(() => {});
  }
  function cardHtml(card, m) {
    const s = E.S.shares.get(card.sid);
    const kind = (s && s.kind) || card.kind;
    let title = card.title || '', sub2 = '', btn = '';
    if (s && s.data) { title = shareTitle(s); sub2 = shareSub(s); }
    if (!s) sub2 = '함께 보기 정보를 불러오는 중';
    else if (s.status === 'ended') sub2 = '함께 보기가 끝났어요';
    else if (s.status === 'declined') sub2 = s.out ? '친구가 거절했어요' : '거절했어요';
    else if (!s.out && s.status === 'pending') btn = '<div class="sf"><button type="button" data-r="shNo">거절</button><button type="button" class="go" data-r="shYes">받기</button></div>';
    else btn = '<div class="sf"><button type="button" data-r="open">열어 보기</button></div>';
    return '<div class="shareCard" data-sid="' + esc(card.sid) + '"><div class="sh">' + chip(kind === 'memo' ? 'memo' : 'cal') + '함께 보는 ' + (kind === 'memo' ? '메모' : '일정') + (s && s.out && s.status === 'accepted' ? '<span class="ok">받음</span>' : '') + '</div><div class="sb"><b>' + esc(title) + '</b><span>' + esc(sub2) + '</span></div>' + btn + '</div>';
  }
  async function roomClick(e) {
    const b = e.target.closest('[data-r]');
    const menu = $('attMenu');
    if (menu && !menu.hidden && !(b && (b.dataset.r === 'attEv' || b.dataset.r === 'attMemo' || b.dataset.r === 'plus'))) menu.hidden = true;
    if (!b) return;
    const r = b.dataset.r, card = b.closest('[data-sid]'), sid = card && card.dataset.sid;
    if (r === 'back') return closeRoom();
    if (r === 'pop') { const u = room; closeRoom(); X.popOut('chat', u); return; }
    if (r === 'send') return sendChat();
    if (r === 'plus') { menu.hidden = !menu.hidden; return; }
    if (r === 'attEv') { menu.hidden = true; return pickEvent(room); }
    if (r === 'attMemo') { menu.hidden = true; return pickMemo(room); }
    if (r === 'shYes') { await acceptShare(sid); return renderRoom(); }
    if (r === 'shNo') { await E.shareRespond(sid, false); await E.poll().catch(() => {}); return renderRoom(); }
    if (r === 'apply') { await applyChange(sid); return renderRoom(); }
    if (r === 'keep') { const s = E.S.shares.get(sid); if (s) await E.shareSeen(sid, s.ver); badge(); return renderRoom(); }
    if (r === 'open') return openShared(sid);
  }
  function openShared(sid) {
    const s = E.S.shares.get(sid); if (!s) return;
    const ref = s.out ? s.owner_ref : s.recip_ref;
    if (s.kind === 'memo') { if (D().memo(ref)) { closeRoom(true); X.openEditor(ref); } else X.toast('메모를 찾을 수 없어요 (지웠을 수 있어요)'); return; }
    const f = findEvent(ref);
    if (f) { closeRoom(true); X.openDate(f.k); } else X.toast('일정을 찾을 수 없어요 (지웠을 수 있어요)');
  }
  async function sendChat() {
    const t = $('rText'); if (!t) return;
    const x = t.value.trim(); if (!x) return;
    t.value = ''; t.style.height = 'auto';
    const r = await E.send(room, 'chat', { x: x.slice(0, 2000) });
    if (!r || !r.ok) { X.toast(SC.errText(r)); t.value = x; }
    renderRoom();
    botTouch(room);
  }
  function closeRoom(silent) {
    if (X.standalone) { window.close(); return; }
    const r = $('fRoom'); if (!r) return;
    r.remove(); room = null; document.body.classList.remove('noScroll');
    if (!silent && history.state && history.state.fRoom) history.back();
    badge(); if (X.view() === 'friends') render();
  }
  function pickEvent(uid) {
    const rows = D().events();
    if (!rows.length) { X.toast('보낼 수 있는 앞으로의 일정이 없어요'); return; }
    sheet('<div class="shd">' + chip('cal', 'md') + '<div><h4>함께 볼 일정 고르기</h4><p class="sub">' + esc(nameOf(fr(uid))) + '님에게 보내요</p></div></div><div class="mList scroll">' +
      rows.map((x, n) => '<button type="button" data-m="' + n + '">' + '<span class="evDot" style="background:' + X.EVENT_COLORS[x.ev.c] + '"></span><span><b>' + esc(x.ev.title || '(이름 없음)') + '</b><small>' + kdate(x.k) + ' ' + ktime(x.ev.t) + '</small></span></button>').join('') + '</div>', (n) => sendShareTo(uid, 'event', rows[+n]));
  }
  function pickMemo(uid) {
    const ms = D().memos().sort((a, b) => (b.mt || 0) - (a.mt || 0)).slice(0, 40);
    if (!ms.length) { X.toast('메모가 없어요'); return; }
    sheet('<div class="shd">' + chip('memo', 'md') + '<div><h4>함께 볼 메모 고르기</h4><p class="sub">' + esc(nameOf(fr(uid))) + '님에게 보내요</p></div></div><div class="mList scroll">' +
      ms.map((m, n) => '<button type="button" data-m="' + n + '">' + chip('memo', 'md') + '<span><b>' + esc(m.title || '제목 없음') + '</b><small>' + esc(memoBody(m.data).slice(0, 40)) + '</small></span></button>').join('') + '</div>', (n) => sendShareTo(uid, 'memo', ms[+n]));
  }
  async function sendShareTo(uid, kind, x) {
    let ref, data, title;
    if (kind === 'memo') { ref = x.uid; data = x.data; title = x.title || '제목 없음'; }
    else { ref = x.ev.sid || await D().ensureSid(x.k, x.i, false); if (!ref) return; data = evData(x.k, x.ev); title = x.ev.title || '(이름 없음)'; }
    const r = await E.shareCreate(uid, kind, ref, data);
    if (!r || !r.ok) { X.toast(SC.errText(r)); return; }
    await E.send(uid, 'chat', { x: '', card: { sid: r.id, kind, title } });
    await E.poll().catch(() => {});
    renderRoom(); botTouch(uid); X.render();
  }

  // ───────── 쪽지 ─────────
  function openNote(id, here) {
    const m = E.S.msgs.get(id); if (!m) return;
    if (!here && X.popOut && X.pref('noteWin')) { X.popOut('note', id); E.readOne(id).then(() => badge()).catch(() => {}); return; }
    closeAll();
    noteOpen = id;
    const f = fr(m.other), d = m.data || { t: '(열 수 없는 쪽지)', x: '' };
    const att = d.att && d.att.data;
    layer().insertAdjacentHTML('beforeend', '<div class="fRoom" id="fRoom" role="dialog" aria-modal="true"><div class="rTop"><button class="iconBtn" type="button" data-n="back" aria-label="' + (X.standalone ? '닫기' : '뒤로') + '">' + (X.standalone ? IC.x : IC.back) + '</button><div class="fWho"><b>' + (m.out ? '보낸 쪽지' : '받은 쪽지') + '</b></div>' + (X.popOut && !X.standalone ? '<button class="iconBtn" type="button" data-n="pop" aria-label="새 창으로" title="새 창으로 떼어 내기">' + IC.pop + '</button>' : '') + '<button class="textBtn" type="button" data-n="del">지우기</button></div>' +
      '<div class="noteView"><div class="paper"><div class="fRow" style="padding:0 0 12px">' + av(f) + '<div class="fWho">' + (m.out ? '<span>받는 사람</span>' : '') + who(f) + '<span>@' + esc(f && f.username) + '</span></div><span class="fTime">' + when(m.created_at) + '</span></div>' +
      '<h3>' + esc(d.t || '제목 없음') + '</h3><div class="meta">' + dayLabel(m.created_at) + (m.out ? ' · ' + (m.read_at ? '읽음' : '아직 안 읽음') : '') + '</div><div class="bd">' + esc(d.x || '') + '</div>' +
      (att ? '<div class="memoAtt"><div class="k">' + chip('memo', 'xs') + '함께 보낸 메모</div><div class="tt">' + esc(att.title || '제목 없음') + '</div>' + (att.type === 'check' ? '<ul class="ck3">' + (att.items || []).slice(0, 12).map((x) => '<li class="' + (x.d ? 'd' : '') + '">' + esc(x.t) + '</li>').join('') + '</ul>' : '<div class="pv">' + esc(String(att.text || '').slice(0, 300)) + '</div>') + '</div>' : '') +
      '<div class="noteBtns">' + (att && !m.out ? '<button type="button" data-n="save">내 메모에 저장</button>' : '') + (!m.out ? '<button type="button" class="go" data-n="reply">답장하기</button>' : '') + '</div></div></div></div>');
    history.pushState({ fRoom: true }, '');
    document.body.classList.add('noScroll');
    E.readOne(id).then(() => badge()).catch(() => {});
    $('fRoom').onclick = async (e) => {
      const b = e.target.closest('[data-n]'); if (!b) return;
      if (b.dataset.n === 'back') return closeNote();
      if (b.dataset.n === 'pop') { closeNote(); X.popOut('note', id); return; }
      if (b.dataset.n === 'reply') { if (!X.standalone) closeNote(true); return compose(m.other, 'Re: ' + (d.t || '')); }
      if (b.dataset.n === 'save') { b.disabled = true; await writeLocal({ kind: 'memo', recip_ref: null }, att); X.toast('내 메모에 저장했어요'); b.textContent = '저장했어요'; return; }
      if (b.dataset.n === 'del' && await X.ask('쪽지를 지울까요?', '내 쪽에서만 지워져요.', '지우기')) { await E.hide(id); closeNote(); }
    };
  }
  function closeNote(silent) {
    if (X.standalone) { window.close(); return; }
    const r = $('fRoom'); if (!r) return;
    r.remove(); noteOpen = null; document.body.classList.remove('noScroll');
    if (!silent && history.state && history.state.fRoom) history.back();
    badge(); if (X.view() === 'friends') render();
  }
  window.addEventListener('popstate', () => { if ($('fRoom')) { if (room) closeRoom(true); else closeNote(true); } else if ($('fSheet')) closeSheet(); });
  function compose(to, title) {
    const acc = [...E.S.friends.values()].filter((f) => f.status === 'accepted');
    if (!acc.length) { X.toast('먼저 친구를 추가해 주세요'); return; }
    let target = to || acc[0].uid, att = null;
    const memos = D().memos().sort((a, b) => (b.mt || 0) - (a.mt || 0)).slice(0, 40);
    sheet('<div class="shd">' + chip('note', 'md') + '<div><h4>쪽지 쓰기</h4><p class="sub">친구만 열어 볼 수 있게 잠가서 보내요</p></div></div>' +
      '<label class="fLbl">받는 친구<select id="cTo" class="sel">' + acc.map((f) => '<option value="' + f.uid + '"' + (f.uid === target ? ' selected' : '') + '>' + esc(nameOf(f)) + ' (@' + esc(f.username) + ')</option>').join('') + '</select></label>' +
      '<label class="fLbl">제목<input id="cT" class="fInp" maxlength="100" value="' + esc(title || '') + '" placeholder="제목"></label>' +
      '<label class="fLbl">내용<textarea id="cX" class="fInp" rows="5" maxlength="5000" placeholder="쪽지 내용"></textarea></label>' +
      '<label class="fLbl">메모 붙이기 (선택)<select id="cAtt" class="sel"><option value="">붙이지 않기</option>' + memos.map((m, i) => '<option value="' + i + '">' + esc(m.title || '제목 없음') + '</option>').join('') + '</select></label>' +
      '<button class="smallPrimary fGo" type="button" data-go="1">보내기</button>', null, (el, e) => {
      if (!e.target.closest('[data-go]')) return true;
      target = $('cTo').value; const t = $('cT').value.trim(), x = $('cX').value.trim();
      if (!t && !x) { X.toast('제목이나 내용을 써 주세요'); return true; }
      const ai = $('cAtt').value; att = ai !== '' ? memos[+ai] : null;
      (async () => {
        const r = await E.send(target, 'note', { t: t.slice(0, 100), x: x.slice(0, 5000), ...(att ? { att: { kind: 'memo', data: att.data } } : {}) });
        if (r && r.ok) { closeSheet(); X.toast('쪽지를 보냈어요'); noteBox = 'out'; sub = 'notes'; botTouch(target); if (X.view() === 'friends') render(); }
        else X.toast(SC.errText(r));
      })();
      return true;
    });
    setTimeout(() => { const i = title ? $('cX') : $('cT'); if (i) i.focus(); }, 250);
  }

  // ───────── 아래에서 올라오는 판 ─────────
  // onPick(value): data-m 버튼을 누르면 닫고 불림 / onClick(el, e): 직접 처리 (true면 열어 둠)
  function sheet(html, onPick, onClick) {
    closeSheet();
    layer().insertAdjacentHTML('beforeend', '<div class="dim" id="fDim2"></div><div class="fSheet" id="fSheet" role="dialog" aria-modal="true"><div class="grab"></div>' + html + '</div>');
    $('fDim2').onclick = closeSheet;
    $('fSheet').onclick = (e) => {
      if (onClick) { if (onClick($('fSheet'), e) === false) closeSheet(); return; }
      const b = e.target.closest('[data-m]'); if (!b) return;
      closeSheet(); if (onPick) onPick(b.dataset.m);
    };
  }
  function closeSheet() { ['fSheet', 'fDim2'].forEach((id) => { const e = $(id); if (e) e.remove(); }); }
  function closeAll() { closeSheet(); const r = $('fRoom'); if (r) { r.remove(); document.body.classList.remove('noScroll'); } room = null; noteOpen = null; ['fPop', 'fDim'].forEach((id) => { const e = $(id); if (e) e.remove(); }); }

  // ───────── 설정 (관리자) ─────────
  let admCache = null;
  async function renderSettings(box) {
    if (!box) return;
    if (!E) { box.innerHTML = ''; box.hidden = true; return; }
    box.hidden = false;
    let h = '<h2>친구 기능 <i class="tTag">테스트 중</i></h2><div class="card small">지금은 테스터 계정에만 친구 탭이 보여요. 주고받는 내용은 두 사람만 열 수 있게 잠겨요.';
    if (E.S.admin) {
      let L = admCache && Date.now() - admCache.at < 30000 ? admCache.L : null;
      if (!L) { try { L = await E.admin('list'); admCache = { at: Date.now(), L }; } catch (e) { /* 무시 */ } }
      h += '<div class="admBox"><b>테스터</b><div class="admList">' + ((L && L.testers) || []).map((t) => '<span class="admT">' + esc(t.username) + (t.bot ? ' · 봇' : '') + (t.bot || t.username === (X.username() || '') ? '' : ' <button type="button" data-adm="remove" data-u="' + esc(t.username) + '" aria-label="빼기">×</button>') + '</span>').join('') + '</div>' +
        '<div class="fAdd" style="margin-top:8px"><input id="admU" class="fInp" placeholder="테스터로 넣을 아이디" autocapitalize="none"><button type="button" class="smallPrimary" data-adm="add">넣기</button></div>' +
        '<button type="button" class="toggleRow" data-adm="' + (L && L.open ? 'close' : 'open') + '" aria-pressed="' + !!(L && L.open) + '"><span>모든 사람에게 친구 기능 열기</span><span class="track"><span class="knob"></span></span></button>' +
        '<div class="admBtns"><button type="button" class="ghostBtn" data-adm="bot">말랑봇 테스트 상황 만들기</button><button type="button" class="ghostBtn" data-adm="wipe_bots">말랑봇과 주고받은 기록 지우기</button></div></div>';
    }
    box.innerHTML = h + '</div>';
    box.onclick = async (e) => {
      const b = e.target.closest('[data-adm]'); if (!b) return;
      const a = b.dataset.adm;
      if (a === 'bot') return botTools();
      if (a === 'open' && !(await X.ask('모든 사람에게 열까요?', '가입한 모든 직원에게 친구 탭이 보이게 돼요.', '열기'))) return;
      if (a === 'wipe_bots' && !(await X.ask('말랑봇 기록을 지울까요?', '말랑봇과의 친구·채팅·쪽지·함께 보기 기록이 서버에서 지워져요. 내 메모·일정에 받아 둔 사본은 그대로 남아요.', '지우기'))) return;
      const r = await E.admin(a, a === 'add' ? ($('admU') && $('admU').value) : b.dataset.u);
      admCache = null;
      X.toast(r && r.ok ? '바꿨어요' : r && r.error === 'not_found' ? '그 아이디를 찾을 수 없어요' : '잠시 후 다시 해 주세요');
      await E.poll().catch(() => {});
      renderSettings(box);
    };
  }

  window.MallangFriends = { poke: () => tick(false), setup, stop, render, leaveView, onMemo, onEvents, memoTag, eventShared, shareMemo, shareEvent, renderSettings, isOn: () => on, maybePop, closeAll };
})();
