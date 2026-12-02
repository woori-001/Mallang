// 오른쪽 가장자리 목록바
(function () {
  const api = window.api;
  const { SKINS, FONTS, ICONS, EVENT_COLORS, grad, rgba, esc, dateKey, applyTheme, markSvg, memoOrder } = window.M;
  const $ = (s) => document.getElementById(s);
  const body = document.body, tab = $('tab'), panel = $('panel');
  const FR = window.MallangFriends || null;
  const SHARE_IC = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="9" r="3"/><circle cx="16.5" cy="9.5" r="2.5"/><path d="M3 19a5 5 0 0 1 10 0M13.5 18.5a4 4 0 0 1 7 0"/></svg>';
  const MONTH_EN = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const EV_ORDER = ['lav', 'mint', 'pink', 'sky'];
  let palI = -1, palK = '';   // 색 팔레트를 펼친 일정 (그 날짜에서만)

  let S = null, sk = null;
  let view = 'memo', q = '';
  const now = new Date();
  let calY = now.getFullYear(), calM = now.getMonth(), sel = dateKey(now);
  let evList = [], evKey = null;

  // 아이콘 채우기
  $('pin').innerHTML = ICONS.pin;
  $('newMemo').innerHTML = ICONS.plus + '<span>새 메모</span>';
  $('searchIcon').innerHTML = ICONS.search;
  $('pSearchIcon').innerHTML = ICONS.search;
  $('foldAll').innerHTML = ICONS.foldAll + '<span>모두 접기</span>';
  $('unfoldAll').innerHTML = ICONS.unfoldAll + '<span>모두 펴기</span>';
  $('calPrev').innerHTML = ICONS.left;
  $('calNext').innerHTML = ICONS.right;
  $('addEv').innerHTML = ICONS.plus.replace('width="15" height="15"', 'width="13" height="13"') + '<span>일정 추가</span>';

  window.M.guardHTML($('list'), $('grid'), $('evList'), $('skins'), $('today'), $('trashBtn'), $('acState'), $('mFoot'));

  // ───────── 열기 / 닫기 ─────────
  let ignoring = true, closeTimer = null;
  const isOpen = () => body.classList.contains('open');
  const bkBusy = () => !document.getElementById('bkForm').hidden || !document.getElementById('sConfirm').hidden;
  const pinned = () => !!(S && S.settings.pinned);
  function setIgnore(v) {
    if (v === ignoring) return;
    ignoring = v;
    api.sideIgnore(v);
  }
  function open() {
    clearTimeout(closeTimer);
    if (isOpen()) return;
    body.classList.add('open');
    tab.setAttribute('aria-expanded', 'true');
    setIgnore(false);
    renderAll();
  }
  function close() {
    clearTimeout(closeTimer);
    if (!isOpen() || pinned()) return;
    body.classList.remove('open');
    tab.setAttribute('aria-expanded', 'false');
    if (panel.contains(document.activeElement)) document.activeElement.blur();
  }
  // 마우스가 탭·목록 위에 있을 때만 클릭을 받고, 나머지는 아래 창으로 통과
  document.addEventListener('mousemove', (e) => {
    const t = e.target;
    setIgnore(!(tab.contains(t) || (!$('ptab').hidden && $('ptab').contains(t)) || (isOpen() && panel.contains(t))));
  });
  document.addEventListener('mouseleave', () => setIgnore(true));
  // 열기·닫기는 ◀▶ 탭을 눌러서만 (마우스가 지나가도 열리지 않음)
  tab.addEventListener('click', () => {
    if (!isOpen()) api.plannerToggle(false);   // 목록을 펼치면 플래너는 접기
    if (isOpen()) {
      if (pinned()) api.setSettings({ pinned: false });
      body.classList.remove('open');
      tab.setAttribute('aria-expanded', 'false');
      if (panel.contains(document.activeElement)) document.activeElement.blur();
    } else open();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen() && !bkBusy() && !pinned()) { close(); tab.focus(); }
  });
  $('pin').addEventListener('click', () => api.setSettings({ pinned: !pinned() }));

  // ───────── 탭 ─────────
  document.querySelectorAll('.segb').forEach((b) => b.addEventListener('click', () => { view = b.dataset.tab; renderAll(); }));

  // ───────── 전체 그리기 ─────────
  function renderAll() {
    if (!S) return;
    const t = applyTheme(S.settings);
    sk = t.sk;
    const st = document.documentElement.style;
    st.setProperty('--sun', sk.sun);
    st.setProperty('--sat', sk.sat);
    const sideA = (S.settings.sideAlpha != null ? S.settings.sideAlpha : 55) / 100;
    // 계절 스킨 목록바는 밤하늘·소나무 색이 살아 있게 조금 더 진하게 (조절바로 여전히 조절)
    panel.style.setProperty('--side-a', String(sideA));   // 장식 그라데이션도 투명도를 따름
    panel.style.background = sk.paper ? sk.base : 'rgba(' + (sk.panelRGB || 'var(--glass)') + ',' + (sk.panelRGB ? Math.round((0.35 + 0.65 * sideA) * 100) / 100 : sideA) + ')';
    updateSky(sk.season);
    const d = new Date();
    const c = S.cloud || {};
    const dateTxt = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + WD[d.getDay()] + '요일';
    if (c.signedIn) {
      const st = c.state === 'error' ? 'error' : (c.state === 'syncing' ? 'syncing' : '');
      $('today').innerHTML = esc(dateTxt) + ' · <span class="syncDot ' + st + '"></span>' + esc(c.username);
    } else {
      $('today').textContent = dateTxt + ' · 자동 저장됨';
    }
    $('pin').classList.toggle('on', pinned());
    $('pin').setAttribute('aria-pressed', String(pinned()));
    if (pinned() && !isOpen()) open();
    document.querySelectorAll('.segb').forEach((b) => {
      const on = b.dataset.tab === view;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    });
    $('vMemo').hidden = view !== 'memo';
    $('vCal').hidden = view !== 'cal';
    $('vPeople').hidden = view !== 'people';
    $('vStyle').hidden = view !== 'style';
    $('vAcct').hidden = view !== 'acct';
    $('vFriends').hidden = view !== 'friends';
    if (FR) { if (view === 'friends') FR.render(); else FR.leaveView(); api.socialCall('mode', [view === 'friends' && isOpen() ? 'open' : 'idle']); }
    renderUpdate();
    if (view === 'acct') renderAcct();
    if (view === 'memo') renderMemos();
    if (view === 'cal') renderCal();
    if (view === 'people') renderPeople();
    if (view === 'style') renderStyle();
  }

  // ───────── 연락망 ─────────
  let peopleTimer = null, peopleDirty = false, peopleSent = 0;
  const people = window.M.tableEditor($('people'), {
    head: window.M.CONTACT_HEAD,
    copy: (t) => api.copyText(t),
    onChange: (rows) => {
      peopleDirty = true;
      clearTimeout(peopleTimer);
      peopleTimer = setTimeout(flushPeople, 400);
      people.filter($('pq').value);
    }
  });
  function flushPeople() {
    clearTimeout(peopleTimer);
    if (!peopleDirty) return;
    peopleDirty = false;
    peopleSent = Date.now();
    api.setContacts(people.getRows());
  }
  $('people').addEventListener('focusout', () => setTimeout(() => { if (!$('people').contains(document.activeElement)) flushPeople(); }, 0));
  $('peopleToggle').addEventListener('click', () => { flushPeople(); api.setSettings({ showPeople: !S.settings.showPeople }); });
  let peopleEditing = false, pToastT = null, sideOrder = null, sideOrderJ = '';
  const peopleGv = window.M.contactView($('peopleGv'), {
    store: 'mallang.side.closed',
    drag: true,
    order: () => sideOrder,
    onOrder: (o) => { sideOrder = o; sideOrderJ = JSON.stringify(o); api.peopleOrder(o); },
    onDetach: (g, x, y) => { api.peopleDetach(g, x, y); $('pFoot').textContent = '‘' + g + '’ 부서를 바탕화면에 띄웠어요'; clearTimeout(pToastT); pToastT = setTimeout(() => { $('pFoot').textContent = footText(); }, 1800); },
    onPick: (v, row, el) => {
      api.copyText(v);
      el.classList.add('picked');
      setTimeout(() => el.classList.remove('picked'), 600);
      $('pFoot').textContent = '‘' + v + '’ 복사했어요';
      clearTimeout(pToastT);
      pToastT = setTimeout(() => { $('pFoot').textContent = footText(); }, 1500);
    }
  });
  const footText = () => (peopleEditing ? (S && S.contactsShared ? '고치면 모든 사용자에게 바로 반영돼요 · Tab·Enter로 이동' : '엑셀에서 복사해 붙여넣을 수 있어요 · Tab·Enter로 이동') : '누르면 복사 · 부서·사람을 끌면 순서 바꾸기 · 부서를 밖으로 끌면 바탕화면에');
  $('pEdit').addEventListener('click', () => {
    peopleEditing = !peopleEditing;
    if (!peopleEditing) flushPeople();
    $('pEdit').textContent = peopleEditing ? '완료' : '편집';
    $('pEdit').classList.toggle('on', peopleEditing);
    $('pEdit').setAttribute('aria-pressed', String(peopleEditing));
    $('people').hidden = !peopleEditing;
    $('peopleGv').hidden = peopleEditing;
    $('pFoot').textContent = footText();
    if (!peopleEditing) { peopleGv.setRows(people.getRows()); peopleGv.filter($('pq').value); }
    else setTimeout(() => people.focusFirst(), 30);
  });
  function renderPeople() {
    $('peopleToggle').setAttribute('aria-pressed', String(!!S.settings.showPeople));
    const oj = JSON.stringify(S.peopleOrder || null);
    if (oj !== sideOrderJ) { sideOrderJ = oj; sideOrder = S.peopleOrder || null; peopleGv.render(); }
    if (!peopleEditing) peopleGv.setRows(S.contacts || [window.M.CONTACT_HEAD]);
    // 회사 공통 연락망은 관리자만 고칠 수 있음
    $('pEdit').hidden = S.canEditContacts === false && !peopleEditing;
    $('pShared').hidden = !S.contactsShared;
    // 방금 보낸 내용보다 늦게 도착한 예전 상태로 되돌아가지 않게
    if (!peopleDirty && Date.now() - peopleSent > 800) people.setRows(S.contacts || null);
  }
  const pFilter = () => { people.filter($('pq').value); peopleGv.filter($('pq').value); };
  $('pq').addEventListener('input', pFilter);
  $('pq').addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('pq').value = ''; pFilter(); } });

  // ───────── 메모 목록 ─────────
  function matches(m) {
    if (!q) return true;
    const hay = [m.title, m.text, ...(m.items || []).map((x) => x.t)].join(' ').toLowerCase();
    return hay.includes(q.toLowerCase());
  }
  function metaOf(m) {
    const kind = m.type === 'table'
      ? '표 · ' + Math.max(0, ((m.table && m.table.rows) || []).length - 1) + '줄'
      : m.type === 'check'
      ? '체크리스트 ' + (m.items || []).filter((x) => x.d).length + '/' + (m.items || []).length
      : ((m.text || '').split('\n').find((l) => l.trim() && l !== window.M.DIVIDER) || '빈 메모').slice(0, 40);
    const where = m.hidden ? '숨김' : (m.layer === 'top' ? '항상 위' : (m.layer === 'bottom' ? '맨 뒤' : (m.folded ? '접힘' : '')));
    return where ? where + ' · ' + kind : kind;
  }
  function renderMemos() {
    $('memoTools').hidden = trashMode;
    $('trashHead').hidden = !trashMode;
    const tn = (S.trash || []).length;
    $('trashBtn').innerHTML = ICONS.trash.replace('width="15" height="15"', 'width="13" height="13"') + '<span>휴지통 ' + tn + '</span>';
    $('trashBtn').hidden = trashMode;
    if (trashMode) { renderTrash(); return; }
    // 그룹 이름을 고치는 중이면 목록을 다시 그리지 않음 (쓰던 글자가 날아가지 않게)
    if (renamingGroup && document.activeElement && document.activeElement.classList.contains('gname-in')) return;
    const memos = S.memos.filter(matches).slice().sort(memoOrder);
    const listEl = $('list');
    if (!memos.length) {
      const c0 = S.cloud || {};
      listEl.innerHTML = '<div class="empty">' + (q ? '찾는 메모가 없어요' : (!c0.signedIn && c0.username ? '로그아웃 상태예요. 계정 탭에서 다시 로그인하면 메모가 돌아와요' : '메모가 없어요. 새 메모를 만들어 보세요')) + '</div>';
    } else {
      const rowOf = (m) => {
        const a = m.hidden ? 0.4 : 0.92;
        return '<div class="row' + (m.hidden ? ' hidden' : '') + '" draggable="true" data-id="' + m.id + '" title="' + esc(metaOf(m)) + ' — 끌어서 순서를 바꾸거나 그룹 폴더에 넣고 뺄 수 있어요" style="background:' + grad(sk, m.slot || 0, a) + '">' +
          '<button class="ib" type="button" data-act="fold" aria-label="' + (m.folded ? '펼치기' : '접기') + '" aria-expanded="' + !m.folded + '" title="' + (m.folded ? '펼치기' : '접기') + '">' +
            ICONS.chev.replace('class="chev"', 'class="chev" style="transform:rotate(' + (m.folded ? 0 : 180) + 'deg)"') + '</button>' +
          '<button class="rmain" type="button" data-act="focus" title="메모 보기">' +
            '<span class="rtitle">' + (sk.rowIcons ? '<img class="rico" src="' + sk.rowIcons[(((m.slot || 0) % sk.rowIcons.length) + sk.rowIcons.length) % sk.rowIcons.length] + '" alt="" draggable="false">' : '') + (m.mark ? markSvg(m.mark, m.markColor || '#E8456B', 16) : '') + '<span>' + esc(m.title || '제목 없음') + '</span></span>' +
          '</button>' +
          (FR && FR.isOn() ? '<button class="ib fsh' + (FR.memoTag(m.uid) ? ' on' : '') + '" type="button" data-act="share" aria-label="친구와 함께 보기" title="친구와 함께 보기">' + SHARE_IC + '</button>' : '') +
          '<button class="ib" type="button" data-act="hide" aria-label="' + (m.hidden ? '다시 보이기' : '숨기기') + '" title="' + (m.hidden ? '다시 보이기' : '숨기기') + '">' + (m.hidden ? ICONS.eyeOff : ICONS.eye) + '</button>' +
          '<button class="ib del" type="button" data-act="del" aria-label="삭제" title="삭제">' + ICONS.trash + '</button>' +
        '</div>';
      };
      // 그룹별로 묶어서 보여주기 (그룹 없는 메모는 아래에)
      const groups = S.groups || [];
      const C = window.M.GROUP_COLORS;
      let html = '';
      for (const g of groups) {
        const mem = memos.filter((m) => m.group === g.id);
        if (q && !mem.length) continue;
        const allHidden = mem.length > 0 && mem.every((m) => m.hidden);
        const allFolded = mem.length > 0 && mem.filter((m) => !m.hidden).every((m) => m.folded);
        const closed = !openGroups[g.id] && !q;   // 기본은 닫힘, 열어 둔 폴더만 열림
        html += '<div class="grp' + (closed ? ' closed' : '') + (allHidden ? ' ghidden' : '') + '" data-g="' + esc(g.id) + '">' +
          '<div class="ghead">' +
            '<button class="ib gtog" type="button" data-gact="toggle" aria-expanded="' + !closed + '" title="' + (closed ? '폴더 열기' : '폴더 닫기') + '">' + (sk.groupIcon ? '<img class="gico" src="' + sk.groupIcon + '" alt="" draggable="false">' : (closed ? ICONS.folder : ICONS.folderOpen).replace('width="15" height="15"', 'width="17" height="17"')) + '</button>' +
            (renamingGroup === g.id
              ? '<input class="gname-in" data-gact="rename-in" value="' + esc(g.name) + '" maxlength="40" spellcheck="false">'
              : '<span class="gname" data-gact="rename" title="더블클릭해서 이름 바꾸기">' + esc(g.name) + '</span>') +
            '<span class="gcnt">' + mem.length + '</span>' +
            '<button class="ib" type="button" data-gact="fold" title="' + (allFolded ? '그룹 모두 펴기' : '그룹 모두 접기') + '" aria-label="' + (allFolded ? '그룹 모두 펴기' : '그룹 모두 접기') + '">' + (allFolded ? ICONS.unfoldAll : ICONS.foldAll) + '</button>' +
            '<button class="ib" type="button" data-gact="hide" title="' + (allHidden ? '그룹 보이기' : '그룹 숨기기') + '" aria-label="' + (allHidden ? '그룹 보이기' : '그룹 숨기기') + '">' + (allHidden ? ICONS.eyeOff : ICONS.eye) + '</button>' +
            '<button class="ib" type="button" data-gact="remove" title="그룹 풀기 (메모는 그대로)" aria-label="그룹 풀기">' + ICONS.x + '</button>' +
          '</div>' +
          '<div class="gbody">' + (mem.length ? mem.map(rowOf).join('') : '<div class="gempty">메모 ⋯ 메뉴의 폴더 버튼으로 이 그룹에 넣을 수 있어요</div>') + '</div>' +
        '</div>';
      }
      const rest = memos.filter((m) => !m.group || !groups.some((g) => g.id === m.group));
      if (groups.length) html += '<div class="ungrp" data-g=""><div class="nogrp">그룹 없음' + (rest.length ? '' : ' · 여기로 끌어 놓으면 그룹에서 빠져요') + '</div>' + rest.map(rowOf).join('') + '</div>';
      else html += rest.map(rowOf).join('');
      listEl.innerHTML = html;
      const gi = listEl.querySelector('.gname-in');
      if (gi && document.activeElement !== gi) { gi.focus(); gi.select(); }
    }
    xlFill();
    const hidden = S.memos.filter((m) => m.hidden).length;
    const folded = S.memos.filter((m) => m.folded).length;
    $('mFoot').textContent = '전체 ' + S.memos.length + '개 · 접힘 ' + folded + '개 · 숨김 ' + hidden + '개';
  }
  // 말랑 엑셀 스킨: 목록 아래 빈 곳도 엑셀 시트처럼 (열 머리 A B C + 빈 줄과 줄 번호로 끝까지 채움)
  function xlFill() {
    const el = $('list');
    el.querySelectorAll(':scope > .xlf, :scope > .xlh').forEach((x) => x.remove());
    if (!document.documentElement.classList.contains('sk-excel') || trashMode) return;
    el.insertAdjacentHTML('afterbegin', '<div class="xlh" aria-hidden="true"><i></i><b>A</b><b>B</b><b>C</b></div>');
    const last = el.lastElementChild, used = last ? last.getBoundingClientRect().bottom - el.getBoundingClientRect().top + el.scrollTop : 0;
    const rh = 38, n = Math.max(1, Math.floor((el.clientHeight - used) / rh));
    el.insertAdjacentHTML('beforeend', '<div class="xlf" aria-hidden="true"></div>'.repeat(n));
  }
  window.addEventListener('resize', () => { clearTimeout(xlFill.t); xlFill.t = setTimeout(xlFill, 120); });
  // ───────── 휴지통 ─────────
  let trashMode = false;
  const DAY = 24 * 60 * 60 * 1000;
  function renderTrash() {
    const list = S.trash || [];
    const el = $('list');
    $('mFoot').textContent = '휴지통 ' + list.length + '개';
    if (!list.length) {
      el.innerHTML = '<div class="empty">휴지통이 비어 있어요</div>';
      return;
    }
    const now = Date.now();
    el.innerHTML = list.map((t) => {
      const left = Math.ceil((t.purgeAt - now) / DAY);
      const when = left <= 1 ? '오늘 자동 영구 삭제' : left + '일 후 자동 영구 삭제';
      return '<div class="row trow" data-tid="' + t.id + '">' +
        '<span class="tswatch" style="background:' + grad(sk, t.slot || 0, 1) + '"></span>' +
        '<div class="rmain">' +
          '<span class="rtitle">' + (t.mark ? markSvg(t.mark, t.markColor || '#E8456B', 16) : '') + '<span>' + esc(t.title || '제목 없음') + '</span></span>' +
          '<span class="rmeta">' + esc(when + (t.preview ? ' · ' + t.preview : '')) + '</span>' +
        '</div>' +
        '<button class="tbtn" type="button" data-act="restore" title="메모로 되살리기">되살리기</button>' +
        '<button class="tbtn tdel" type="button" data-act="purge" title="PC에서도 완전히 지워요">영구 삭제</button>' +
      '</div>';
    }).join('');
  }
  // 확인 팝업
  let confirmResolve = null;
  function askConfirm(title, desc, yesLabel, altLabel) {
    $('scTitle').textContent = title;
    $('scDesc').textContent = desc;
    $('scYes').textContent = yesLabel;
    $('scAlt').hidden = !altLabel;
    $('scAlt').textContent = altLabel || '';
    $('sConfirm').hidden = false;
    api.sideFocus();
    setTimeout(() => $('scNo').focus(), 30);
    return new Promise((res) => { confirmResolve = res; });
  }
  function answerConfirm(v) {
    $('sConfirm').hidden = true;
    if (confirmResolve) { const r = confirmResolve; confirmResolve = null; r(v); }
  }
  $('scNo').addEventListener('click', () => answerConfirm(false));
  $('scYes').addEventListener('click', () => answerConfirm(true));
  $('scAlt').addEventListener('click', () => answerConfirm('alt'));
  $('sConfirm').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); answerConfirm(false); } });
  $('sConfirm').addEventListener('pointerdown', (e) => { if (e.target === $('sConfirm')) answerConfirm(false); });
  $('trashBtn').addEventListener('click', () => { trashMode = true; renderMemos(); });
  $('trashBack').innerHTML = ICONS.left + '<span>메모 목록</span>';
  $('trashBack').addEventListener('click', () => { trashMode = false; renderMemos(); });
  $('emptyTrash').addEventListener('click', async () => {
    const n = (S.trash || []).length;
    if (!n) return;
    if (await askConfirm('휴지통을 비울까요?', '메모 ' + n + '개가 PC에서도 완전히 지워져요. 되돌릴 수 없어요.', '모두 영구 삭제')) api.emptyTrash();
  });

  // ───────── 끌어서 그룹에 넣기·빼기 ─────────
  let dragId = null;
  const zoneOf = (el) => el && el.closest && (el.closest('.grp, .ungrp') || (!$('list').querySelector('.ungrp') && el.closest('#list')) || null);   // 그룹이 없으면 목록 전체가 한 칸
  $('list').addEventListener('dragstart', (e) => {
    const row = e.target.closest && e.target.closest('.row[data-id]');
    if (!row) return;
    dragId = Number(row.dataset.id);
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', 'mallang-memo:' + dragId); } catch (err) { /* 무시 */ }
    requestAnimationFrame(() => row.classList.add('dragging'));
    document.body.classList.add('dnd');
  });
  const clearDrop = () => $('list').querySelectorAll('.dropOn, .dropBefore, .dropAfter').forEach((x) => x.classList.remove('dropOn', 'dropBefore', 'dropAfter'));
  $('list').addEventListener('dragend', () => {
    dragId = null;
    document.body.classList.remove('dnd');
    $('list').querySelectorAll('.dragging').forEach((x) => x.classList.remove('dragging'));
    clearDrop();
  });
  // 메모 줄 위에서는 그 위/아래에 끼워 넣기(순서 바꾸기), 폴더·빈 곳 위에서는 그 그룹으로
  function dropSpot(e) {
    const z = zoneOf(e.target);
    if (!z) return null;
    const row = e.target.closest('.row[data-id]');
    if (row && Number(row.dataset.id) !== dragId && zoneOf(row) === z) {
      const r = row.getBoundingClientRect();
      return { z, row, after: e.clientY > r.top + r.height / 2 };
    }
    return { z, row: null };
  }
  $('list').addEventListener('dragover', (e) => {
    if (dragId == null) return;
    const sp = dropSpot(e);
    if (!sp) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    clearDrop();
    if (sp.row) sp.row.classList.add(sp.after ? 'dropAfter' : 'dropBefore');
    const m = S.memos.find((x) => x.id === dragId);
    if (!sp.row || (m && (m.group || null) !== (sp.z.dataset.g || null))) sp.z.classList.add('dropOn');
  });
  $('list').addEventListener('dragleave', (e) => {
    const z = zoneOf(e.target);
    if (z && !z.contains(e.relatedTarget)) clearDrop();
  });
  $('list').addEventListener('drop', (e) => {
    if (dragId == null) return;
    const sp = dropSpot(e);
    if (!sp) return;
    e.preventDefault();
    const gid = sp.z.dataset.g || null;
    const m = S.memos.find((x) => x.id === dragId);
    if (!m) return clearDrop();
    const patch = {};
    if ((m.group || null) !== gid) patch.group = gid;
    if (sp.row) {
      // 이 칸(그룹 없음 또는 폴더)의 지금 보이는 순서대로 다시 번호 매기기 → 바뀐 메모만 저장
      const ids = [...sp.z.querySelectorAll('.row[data-id]')].map((r) => Number(r.dataset.id)).filter((id) => id !== dragId);
      let at = ids.indexOf(Number(sp.row.dataset.id)); if (sp.after) at++;
      ids.splice(at, 0, dragId);
      const nums = ids.map((id) => S.memos.find((x) => x.id === id)).filter(Boolean).map((x) => x.ord).filter((v) => typeof v === 'number');
      const base = nums.length ? Math.min(...nums) : 0;
      ids.forEach((id, k) => {
        const x = S.memos.find((y) => y.id === id);
        if (!x) return;
        if (id === dragId) patch.ord = base + k;
        else if (x.ord !== base + k) api.update(id, { ord: base + k });
      });
    }
    if (Object.keys(patch).length) api.update(dragId, patch);
    if (gid && patch.group && !openGroups[gid]) api.groupOpen(gid, true);
    clearDrop();
  });

  // ───────── 그룹 ─────────
  // 폴더 열림 상태: 기본은 닫힘, 열고 닫은 그대로 기억 (PC에 저장 · 다시 켜도, 다시 로그인해도)
  const openGroups = new Proxy({}, { get: (t, k) => !!(S && S.openGroups && S.openGroups[k]) });
  let renamingGroup = null;
  $('newGroup').innerHTML = ICONS.folder + '<span>새 그룹</span>';
  $('newGroup').addEventListener('click', async () => {
    const gid = await api.groupCreate('');
    api.groupOpen(gid, true);
    renamingGroup = gid;
    renderMemos();
  });
  function finishRename(input, ok) {
    const gid = renamingGroup;
    renamingGroup = null;
    if (ok && gid && input.value.trim()) api.groupRename(gid, input.value.trim());
    renderMemos();
  }
  $('list').addEventListener('keydown', (e) => {
    const inp = e.target.closest('.gname-in');
    if (!inp || e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter') { e.preventDefault(); finishRename(inp, true); }
    if (e.key === 'Escape') { e.preventDefault(); finishRename(inp, false); }
  });
  $('list').addEventListener('focusout', (e) => { const inp = e.target.closest && e.target.closest('.gname-in'); if (inp && renamingGroup) finishRename(inp, true); });
  $('list').addEventListener('dblclick', (e) => {
    const n = e.target.closest('.gname');
    if (!n) return;
    renamingGroup = n.closest('.grp').dataset.g;
    renderMemos();
  });
  $('list').addEventListener('click', (e) => {
    const gb = e.target.closest('[data-gact]');
    if (gb && gb.tagName === 'BUTTON') {
      const grp = gb.closest('.grp');
      const gid = grp.dataset.g;
      const mem = S.memos.filter((m) => m.group === gid);
      const act = gb.dataset.gact;
      if (act === 'toggle') { S.openGroups = { ...(S.openGroups || {}) }; if (S.openGroups[gid]) delete S.openGroups[gid]; else S.openGroups[gid] = true; api.groupOpen(gid, !!S.openGroups[gid]); renderMemos(); }
      if (act === 'hide') api.groupHide(gid, !(mem.length && mem.every((m) => m.hidden)));
      if (act === 'fold') api.groupFold(gid, !(mem.length && mem.filter((m) => !m.hidden).every((m) => m.folded)));
      if (act === 'remove') {
        const g = (S.groups || []).find((x) => x.id === gid);
        askConfirm('그룹을 풀까요?', '"' + ((g && g.name) || '그룹') + '" 그룹만 없어지고, 안에 있던 메모는 그대로 남아요.', '그룹 풀기').then((ok) => { if (ok) api.groupRemove(gid); });
      }
      return;
    }
    const b = e.target.closest('button');
    if (!b) return;
    const trow = b.closest('.trow');
    if (trow) {
      const tid = Number(trow.dataset.tid);
      if (b.dataset.act === 'restore') api.restore(tid);
      if (b.dataset.act === 'purge') {
        const t = (S.trash || []).find((x) => x.id === tid);
        askConfirm('영구 삭제할까요?', '"' + ((t && t.title) || '제목 없음') + '" 메모가 PC에서도 완전히 지워져요. 되돌릴 수 없어요.', '영구 삭제').then((ok) => { if (ok) api.purge(tid); });
      }
      return;
    }
    if (!b.closest('.row')) return;
    const id = Number(b.closest('.row').dataset.id);
    const m = S.memos.find((x) => x.id === id);
    if (!m) return;
    const act = b.dataset.act;
    if (act === 'fold') api.update(id, { folded: !m.folded });
    if (act === 'focus') api.focus(id);
    if (act === 'hide') api.update(id, { hidden: !m.hidden });
    if (act === 'share' && FR) FR.shareMemo(m.uid);
    if (act === 'del') {
      askConfirm('이 메모를 삭제할까요?', '"' + (m.title || '제목 없음') + '" 메모는 휴지통에서 7일 동안 되살릴 수 있어요.', '삭제').then((ok) => { if (ok) api.remove(id); });
    }
  });

  // ───────── 백업 ─────────
  let bkMode = null;
  function bkMsg(text, kind) {
    const el = $('bkMsg');
    el.textContent = text || '';
    el.className = 'bkMsg' + (kind ? ' ' + kind : '');
  }
  function openBk(mode) {
    bkMode = mode;
    $('bkForm').hidden = false;
    $('bkPw').value = '';
    $('bkPw2').value = '';
    $('bkPw2Wrap').hidden = mode !== 'export';
    $('bkTitle').textContent = mode === 'export' ? '백업 파일 비밀번호 정하기' : '백업 파일 비밀번호 입력';
    $('bkHint').textContent = mode === 'export'
      ? '이 비밀번호를 잊으면 백업 파일을 열 수 없어요. 꼭 기억해 두세요. (4자 이상)'
      : '가져온 메모는 지금 메모에 추가돼요. 지금 메모는 지워지지 않아요.';
    $('bkGo').textContent = mode === 'export' ? '파일로 저장' : '파일 고르기';
    bkMsg('');
    api.sideFocus();
    setTimeout(() => $('bkPw').focus(), 50);
  }
  function closeBk() {
    bkMode = null;
    $('bkForm').hidden = true;
    $('bkPw').value = '';
    $('bkPw2').value = '';
  }
  $('bkExportBtn').addEventListener('click', () => openBk('export'));
  $('bkImportBtn').addEventListener('click', () => openBk('import'));
  $('memoitBtn').addEventListener('click', async () => {
    bkMsg('메모잇 백업 파일(memodb_날짜)을 골라 주세요…');
    const r = await api.importMemoit();
    if (r.canceled) { bkMsg(''); return; }
    if (r.error) { bkMsg(r.error, 'err'); return; }
    bkMsg('메모잇에서 메모 ' + r.added + '개' + (r.events ? ', 달력 일정 ' + r.events + '개' : '') + '를 가져왔어요' + (r.skipped ? ' (이미 있거나 빈 메모 ' + r.skipped + '개는 건너뜀)' : ''), 'ok');
  });
  $('smemoBtn').addEventListener('click', async () => {
    bkMsg('S메모 폴더를 압축한 zip이나 syncmemo_data 폴더의 syncmemo_data.smy 파일을 골라 주세요…');
    const r = await api.importSmemo();
    if (r.canceled) { bkMsg(''); return; }
    if (r.error) { bkMsg(r.error, 'err'); return; }
    bkMsg('S메모에서 메모 ' + r.added + '개를 가져왔어요' + (r.shown ? ' (' + r.shown + '개는 원래 자리에 띄움, 나머지는 목록에 숨김)' : ' (목록바에서 눈 버튼으로 띄울 수 있어요)') + (r.skipped ? ' · 이미 있거나 빈 메모 ' + r.skipped + '개는 건너뜀' : ''), 'ok');
  });
  $('bkCancel').addEventListener('click', () => { closeBk(); bkMsg(''); });
  $('bkForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = $('bkPw').value;
    if (bkMode === 'export') {
      if (pw.length < 4) { bkMsg('비밀번호는 4자 이상으로 정해 주세요', 'err'); return; }
      if (pw !== $('bkPw2').value) { bkMsg('비밀번호 확인이 서로 달라요', 'err'); return; }
      bkMsg('저장할 곳을 골라 주세요…');
      const r = await api.exportBackup(pw);
      if (r.canceled) { bkMsg(''); return; }
      if (r.error) { bkMsg(r.error, 'err'); return; }
      closeBk();
      bkMsg('메모 ' + r.count + '개를 "' + r.file + '" 파일로 백업했어요.', 'ok');
    } else if (bkMode === 'import') {
      if (!pw) { bkMsg('비밀번호를 입력해 주세요', 'err'); return; }
      bkMsg('백업 파일을 골라 주세요…');
      const r = await api.importBackup(pw);
      if (r.canceled) { bkMsg(''); return; }
      if (r.error) { bkMsg(r.error, 'err'); return; }
      closeBk();
      bkMsg('메모 ' + r.added + '개' + (r.events ? ', 일정 ' + r.events + '개' : '') + '를 되살렸어요.' + (r.skipped ? ' (이미 있는 메모 ' + r.skipped + '개는 건너뛰었어요)' : ''), 'ok');
    }
  });
  $('newMemo').addEventListener('click', () => api.create({}));
  // 자동 정렬 (가로 / 세로) — 몇 줄이 되는지 먼저 알려 주고 정렬
  // 가로 정렬: 칸 세 개가 옆으로 + 오른쪽 화살표 / 세로 정렬: 칸 세 개가 아래로 + 아래 화살표
  const ROWI = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="5" height="6" rx="1.3"/><rect x="9.5" y="5" width="5" height="6" rx="1.3"/><rect x="17" y="5" width="5" height="6" rx="1.3"/><path d="M3 17.5h17M17 14.5l3 3-3 3"/></svg>';
  const COLI = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="2" width="6" height="5" rx="1.3"/><rect x="5" y="9.5" width="6" height="5" rx="1.3"/><rect x="5" y="17" width="6" height="5" rx="1.3"/><path d="M17.5 3v17M14.5 17l3 3 3-3"/></svg>';
  $('arrRow').innerHTML = ROWI + '<span>가로 정렬</span>';
  $('arrCol').innerHTML = COLI + '<span>세로 정렬</span>';
  $('arrUndo').innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg><span>정렬 되돌리기</span>';
  let arrUndoT = null;
  async function arrange(mode) {
    const p = await api.arrangePlan(mode);
    if (!p || !p.count) { await askConfirm('정렬할 메모가 없어요', '화면에 보이는 메모가 없어요. 숨긴 메모는 정렬하지 않아요.', '확인'); return; }
    const word = mode === 'row' ? '가로' : '세로', unit = mode === 'row' ? '줄' : '칸', ro = mode === 'row' ? '줄로' : '칸으로';
    let title = '메모 ' + p.count + '개를 ' + word + '로 정렬할까요?';
    let desc = '목록바가 있는 화면 왼쪽 위부터 ' + word + ' ' + p.lines + ro + ' 정렬돼요. 같은 그룹 메모는 붙어 있어요.';
    let alt = null;
    if (!p.fits) {
      desc = '지금 크기 그대로면 ' + word + ' ' + p.lines + unit + '이 되는데, 화면에 다 들어가지 않아서 일부 메모가 화면 밖으로 나가요.';
      if (!p.allFolded) {
        desc += ' 모두 접어서 정렬하면 ' + p.foldLines + (p.foldFits ? ro + ' 화면에 다 들어가요.' : unit + '이 돼요 (그래도 화면이 좀 모자라요).');
        alt = '그대로 정렬';
      }
    }
    const ok = await askConfirm(title, desc, !p.fits && !p.allFolded ? '접어서 정렬' : '정렬하기', alt);
    if (!ok) return;
    const fold = !p.fits && !p.allFolded && ok === true;
    await api.arrangeDo(mode, fold);
    $('arrUndo').hidden = false;
    clearTimeout(arrUndoT);
    arrUndoT = setTimeout(() => { $('arrUndo').hidden = true; }, 60000);
  }
  $('arrRow').addEventListener('click', () => arrange('row'));
  $('arrCol').addEventListener('click', () => arrange('col'));
  $('arrUndo').addEventListener('click', async () => { await api.arrangeUndo(); $('arrUndo').hidden = true; });
  $('hideAll').innerHTML = ICONS.eyeOff + '<span>숨기기</span>';
  $('showAll').innerHTML = ICONS.eye + '<span>보이기</span>';
  $('topAll').innerHTML = ICONS.front + '<span>항상 위</span>';
  $('normAll').innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="4" y="7" width="16" height="10" rx="2.5"/></svg><span>보통</span>';
  $('bottomAll').innerHTML = ICONS.back + '<span>항상 아래</span>';
  $('hideAll').addEventListener('click', () => api.hideAll());
  $('showAll').addEventListener('click', () => api.showAll());
  $('topAll').addEventListener('click', () => api.layerAll('top'));
  $('normAll').addEventListener('click', () => api.layerAll('normal'));
  $('bottomAll').addEventListener('click', () => api.layerAll('bottom'));
  $('foldAll').title = '모두 접기 (Ctrl+Alt+↑)';
  $('unfoldAll').title = '모두 펴기 (Ctrl+Alt+↓)';
  // 도구 막대 버튼은 아이콘만 보이고, 마우스를 올리면 바로 이름이 떠요 (기본 title 말풍선은 늦게 떠서 data-tip 사용)
  document.querySelectorAll('.tbar .tb').forEach((b) => { if (b.title && !b.dataset.full) { b.dataset.full = b.title; } b.removeAttribute('title'); b.setAttribute('aria-label', b.dataset.tip); });
  $('foldAll').addEventListener('click', () => api.foldAll());
  $('unfoldAll').addEventListener('click', () => api.unfoldAll());
  $('q').addEventListener('input', (e) => { q = e.target.value.trim(); renderMemos(); });
  $('q').addEventListener('focus', () => api.sideFocus());

  // ───────── 캘린더 ─────────
  function renderCal() {
    renderAlarms();
    $('calNum').textContent = String(calM + 1);
    $('calEn').textContent = MONTH_EN[calM] + ' ' + calY;
    const todayK = dateKey(new Date());
    const start = new Date(calY, calM, 1).getDay();
    const daysIn = new Date(calY, calM + 1, 0).getDate();
    const count = Math.ceil((start + daysIn) / 7) * 7;
    let html = '';
    const rec = window.M.recurring(S.events);
    let wk = [];
    const lane = () => { html += window.M.tapeLane(S.deco, wk); wk = []; };
    for (let i = 0; i < count; i++) {
      if (i && i % 7 === 0) lane();
      const dt = new Date(calY, calM, i - start + 1);
      if (dt.getMonth() !== calM) { html += '<div class="cell"></div>'; wk.push(null); continue; }
      const k = dateKey(dt);
      wk.push(k);
      const dd = window.M.decoDay(S.deco, k);
      const evs = window.M.eventsOn(S.events, k, rec).map((x) => x.ev);
      const wd = dt.getDay();
      const hol = window.M.holiday(k);
      const color = wd === 0 || hol ? 'var(--sun)' : (wd === 6 ? 'var(--sat)' : 'var(--ink)');
      html += '<div class="cell">' + (dd.stk ? '<span class="dstk" aria-hidden="true">' + esc(dd.stk) + '</span>' : '') + '<button' + (hol ? ' title="' + esc(hol) + '"' : '') + ' class="day' + (wd === 0 || hol ? ' sun' : '') + (hol ? ' hol' : '') + (k === todayK ? ' today' : '') + (k === sel ? ' sel' : '') + (dd.bg ? ' hasbg' : '') + '" type="button" data-k="' + k + '" style="color:' + color + (dd.bg ? ';--dbg:' + dd.bg : '') + '" aria-pressed="' + (k === sel) + '" aria-label="' + (dt.getMonth() + 1) + '월 ' + dt.getDate() + '일' + (evs.length ? ', 일정 ' + evs.length + '개' : '') + '">' +
        '<span>' + dt.getDate() + '</span><span class="dots">' + evs.slice(0, 3).map((ev) => '<i style="background:' + EVENT_COLORS[ev.c] + '"></i>').join('') + '</span></button></div>';
    }
    lane();
    $('grid').innerHTML = window.M.calTail(html, count, start + daysIn);
    renderDecoBar();
    const sp = sel.split('-').map(Number);
    const sd = new Date(sp[0], sp[1] - 1, sp[2]);
    const selHol = window.M.holiday(sel);
    $('selLabel').innerHTML = (sd.getMonth() + 1) + '월 ' + sd.getDate() + '일 ' + WD[sd.getDay()] + '요일' + (selHol ? '<span class="holtag">' + esc(selHol) + '</span>' : '');
    $('calToggle').setAttribute('aria-pressed', String(!!S.settings.showCal));
    const tt = $('todayToggle');
    tt.setAttribute('aria-pressed', String(!!S.settings.showToday));
    if (evKey !== sel || (!$('evList').contains(document.activeElement) && palI < 0)) {
      evKey = sel;
      evList = (S.events[sel] || []).map((x) => ({ ...x }));
      renderEvents();
    }
  }
  // ───────── 달력 꾸미기 (관리자 베타): 날짜 배경색 · 스티커 · 마스킹테이프 (휴대폰과 같이 맞춰짐)
  const md = (k) => { const p = k.split('-').map(Number); return p[1] + '/' + p[2]; };
  const decoCopy = (mk) => { const d = S.deco && S.deco[mk]; return d ? JSON.parse(JSON.stringify(d)) : { bg: {}, stk: {}, tape: [] }; };
  function putDeco(mk, d) { S.deco = { ...(S.deco || {}), [mk]: d }; api.setDeco(mk, d); renderCal(); }
  function renderDecoBar() {
    const bar = $('decoBar');
    if (!S.isAdmin) { bar.hidden = true; return; }
    bar.hidden = false;
    const dd = window.M.decoDay(S.deco, sel);
    const tapes = window.M.decoTapes(S.deco, sel, sel);
    bar.innerHTML = '<button type="button" class="dchip" data-act="bg" title="이 날 배경색">' + (dd.bg ? '<i class="dsw" style="background:' + dd.bg + '"></i>' : '🎨') + ' 배경색</button>' +
      '<button type="button" class="dchip" data-act="stk" title="이 날 스티커">' + (dd.stk ? esc(dd.stk) : '🌷') + ' 스티커</button>' +
      '<button type="button" class="dchip" data-act="tape" title="여러 날에 걸친 마스킹테이프">🎀 테이프</button>' +
      tapes.map((t) => '<button type="button" class="dtape" data-act="edit" data-mk="' + t.mk + '" data-i="' + t.i + '" style="background:' + window.M.DECO_TAPES[t.c] + '" title="눌러서 고치기">' + esc(t.t || '테이프') + ' <small>' + md(t.s) + '~' + md(t.e) + '</small></button>').join('');
  }
  $('decoBar').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.act === 'bg') bgSheet();
    if (b.dataset.act === 'stk') stkSheet();
    if (b.dataset.act === 'tape') tapeSheet(null);
    if (b.dataset.act === 'edit') tapeSheet({ mk: b.dataset.mk, i: Number(b.dataset.i) });
  });
  $('grid').addEventListener('click', (e) => {
    const t = e.target.closest('.tp'); if (!t || !S.isAdmin) return;
    e.stopPropagation(); tapeSheet({ mk: t.dataset.mk, i: Number(t.dataset.i) });
  }, true);
  // 마우스로 여러 날을 끌어서 마스킹테이프 붙이기 (주간 플래너처럼): 날짜를 누른 채 다른 날짜까지 끌고 놓으면 테이프 창이 열림
  let tDrag = null;
  const dayAt = (x, y) => { const el = document.elementFromPoint(x, y); const d = el && el.closest('#grid .day[data-k]'); return d ? d.dataset.k : null; };
  const paintDrag = () => {
    const [a, b] = tDrag.a <= tDrag.b ? [tDrag.a, tDrag.b] : [tDrag.b, tDrag.a];
    $('grid').querySelectorAll('.day[data-k]').forEach((d) => d.classList.toggle('tdrag', tDrag.on && d.dataset.k >= a && d.dataset.k <= b));
  };
  $('grid').addEventListener('pointerdown', (e) => {
    if (!S.isAdmin || e.button !== 0) return;
    const k = dayAt(e.clientX, e.clientY); if (!k) return;
    tDrag = { a: k, b: k, on: false, id: e.pointerId };
  });
  window.addEventListener('pointermove', (e) => {
    if (!tDrag || e.pointerId !== tDrag.id) return;
    const k = dayAt(e.clientX, e.clientY);
    if (k && k !== tDrag.b) { tDrag.b = k; if (k !== tDrag.a) tDrag.on = true; paintDrag(); }
  });
  window.addEventListener('pointerup', (e) => {
    if (!tDrag || e.pointerId !== tDrag.id) return;
    const d = tDrag; tDrag = null;
    if (!d.on) return;   // 그냥 누른 거면 평소처럼 날짜 고르기
    $('grid').querySelectorAll('.day.tdrag').forEach((x) => x.classList.remove('tdrag'));
    const [a, b] = d.a <= d.b ? [d.a, d.b] : [d.b, d.a];
    skipClick = true; setTimeout(() => { skipClick = false; }, 0);
    tapeSheet(null, { s: a, e: b });
  });
  let skipClick = false;
  $('grid').addEventListener('click', (e) => { if (skipClick) { e.stopPropagation(); e.preventDefault(); } }, true);
  function openSheet(title, body, btns) {
    $('dsTitle').textContent = title; $('dsBody').innerHTML = body; $('dsBtns').innerHTML = btns;
    $('sDeco').hidden = false; api.sideFocus();
  }
  const closeSheet = () => { $('sDeco').hidden = true; };
  $('sDeco').addEventListener('pointerdown', (e) => { if (e.target === $('sDeco')) closeSheet(); });
  $('sDeco').addEventListener('click', (e) => { if (e.target.closest('[data-x]')) closeSheet(); });
  $('sDeco').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closeSheet(); } });
  function setDay(field, v) {
    const mk = sel.slice(0, 7), d = decoCopy(mk);
    if (v) d[field][sel] = v; else delete d[field][sel];
    putDeco(mk, d);
  }
  function bgSheet() {
    const cur = window.M.decoDay(S.deco, sel).bg;
    openSheet(md(sel) + ' 배경색', '<div class="dsGrid">' + window.M.DECO_BGS.map((c) => '<button type="button" class="dsw big' + (c === cur ? ' on' : '') + '" data-c="' + c + '" style="background:' + c + '" title="' + c + '"></button>').join('') +
      '<label class="dsw big pick" title="색 직접 고르기"><input type="color" id="dsPick" value="' + (cur || '#FFE1E1') + '">＋</label></div>' +
      '<div class="dsTip">원하는 색이 없으면 ＋ 를 눌러 직접 골라요</div>',
      '<button type="button" class="scno" data-act="none">배경 없애기</button><button type="button" class="scno" data-x>닫기</button>');
    $('dsBody').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) { setDay('bg', b.dataset.c); closeSheet(); } };
    $('dsPick').onchange = (e) => { setDay('bg', e.target.value.toUpperCase()); closeSheet(); };
    $('dsBtns').querySelector('[data-act=none]').onclick = () => { setDay('bg', ''); closeSheet(); };
  }
  function stkSheet() {
    const cur = window.M.decoDay(S.deco, sel).stk;
    openSheet(md(sel) + ' 스티커', '<div class="dsGrid emos">' + window.M.DECO_EMOJI.map((em) => '<button type="button" class="' + (em === cur ? 'on' : '') + '" data-e="' + em + '">' + em + '</button>').join('') + '</div>',
      '<button type="button" class="scno" data-act="none">스티커 떼기</button><button type="button" class="scno" data-x>닫기</button>');
    $('dsBody').onclick = (e) => { const b = e.target.closest('[data-e]'); if (b) { setDay('stk', b.dataset.e); closeSheet(); } };
    $('dsBtns').querySelector('[data-act=none]').onclick = () => { setDay('stk', ''); closeSheet(); };
  }
  function tapeSheet(ref, range) {
    const old = ref && S.deco && S.deco[ref.mk] && S.deco[ref.mk].tape[ref.i];
    if (ref && !old) return;
    const n = window.M.decoTapes(S.deco, '0000-00-00', '9999-99-99').length;
    const t = old ? { ...old } : { s: range ? range.s : sel, e: range ? range.e : sel, t: '', c: Object.keys(window.M.DECO_TAPES)[n % 6] };
    let c = t.c;
    openSheet(old ? '테이프 고치기' : '🎀 마스킹테이프 붙이기',
      '<label class="dsRow"><span>내용</span><input type="text" id="tpT" maxlength="60" placeholder="예: 제주 출장, 결산 기간" spellcheck="false" value="' + esc(t.t) + '"></label>' +
      '<div class="dsRow"><span>기간</span><input type="date" id="tpS" value="' + t.s + '"><b>~</b><input type="date" id="tpE" value="' + t.e + '"></div>' +
      '<div class="dsRow"><span>색</span><div class="dsGrid tps">' + Object.entries(window.M.DECO_TAPES).map(([k, v]) => '<button type="button" class="dsw' + (k === c ? ' on' : '') + '" data-c="' + k + '" style="background:' + v + '"></button>').join('') + '</div></div>',
      (old ? '<button type="button" class="scno" data-act="del">떼기</button>' : '') + '<button type="button" class="scno" data-x>취소</button><button type="button" class="scyes" data-act="ok">' + (old ? '저장' : '붙이기') + '</button>');
    $('dsBody').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) { c = b.dataset.c; $('dsBody').querySelectorAll('.tps .dsw').forEach((x) => x.classList.toggle('on', x === b)); } };
    const ok = () => {
      let s0 = $('tpS').value, e0 = $('tpE').value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s0)) s0 = sel;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(e0)) e0 = s0;
      if (e0 < s0) [s0, e0] = [e0, s0];
      const mk = s0.slice(0, 7);
      if (old) { const od = decoCopy(ref.mk); od.tape.splice(ref.i, 1); if (ref.mk !== mk) putDeco(ref.mk, od); else { od.tape.push({ s: s0, e: e0, t: $('tpT').value.trim(), c }); putDeco(mk, od); closeSheet(); return; } }
      const d = decoCopy(mk);
      if (d.tape.length >= 40) return;
      d.tape.push({ s: s0, e: e0, t: $('tpT').value.trim(), c });
      putDeco(mk, d); closeSheet();
    };
    $('dsBtns').querySelector('[data-act=ok]').onclick = ok;
    $('tpT').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) ok(); });
    if (old) $('dsBtns').querySelector('[data-act=del]').onclick = () => { const od = decoCopy(ref.mk); od.tape.splice(ref.i, 1); putDeco(ref.mk, od); closeSheet(); };
    setTimeout(() => $('tpT').focus(), 30);
  }
  const REP_ICON = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/></svg>';
  function renderEvents(focusIdx) {
    const el = $('evList');
    // 다른 날에서 반복되어 오는 일정 (보기 · 이 날만 빼기 · 시작한 날로 가서 고치기)
    const rec = window.M.eventsOn(S.events, sel).filter((x) => !x.own);
    if (!evList.length && !rec.length) {
      el.innerHTML = '<div class="empty">일정이 없어요</div>';
      return;
    }
    const repSel = (ev) => '<select class="evr" data-f="r" aria-label="반복" title="반복">' + window.M.REPEATS.map((o) => '<option value="' + o[0] + '"' + ((ev.r || '') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>';
    el.innerHTML = rec.map((x) => {
      const sp = x.k.split('-').map(Number);
      return '<div class="ev rec" data-src="' + x.k + '" data-si="' + x.i + '">' +
        '<span class="evc" style="background:' + EVENT_COLORS[x.ev.c] + '"></span>' +
        '<span class="evt">' + esc(/^\d{2}:\d{2}$/.test(x.ev.t) ? x.ev.t : '종일') + '</span>' +
        '<button class="evn evgo" type="button" data-act="go" title="' + sp[1] + '/' + sp[2] + '부터 반복 · 눌러서 고치기">' + esc(x.ev.title || '(이름 없음)') + '</button>' +
        '<span class="evrep">' + REP_ICON + window.M.REPEAT_NAME[x.ev.r] + '</span>' +
        '<button class="ib" type="button" data-act="skip" aria-label="이 날만 빼기" title="이 날만 빼기">' + ICONS.x + '</button>' +
      '</div>';
    }).join('') + evList.map((ev, i) =>
      '<div class="ev' + (ev.r ? ' hasrep' : '') + '" data-i="' + i + '">' +
        '<button class="evc" type="button" data-act="color" style="background:' + EVENT_COLORS[ev.c] + '" aria-label="일정 색 바꾸기" title="색 바꾸기"></button>' +
        '<input class="evt" type="time" data-f="t" value="' + esc(/^\d{2}:\d{2}$/.test(ev.t) ? ev.t : '') + '" aria-label="시간 (비우면 종일)">' +
        '<input class="evn" type="text" data-f="title" value="' + esc(ev.title) + '" placeholder="일정 이름" spellcheck="false" aria-label="일정 이름">' +
        repSel(ev) +
        (FR && FR.isOn() ? '<button class="ib fsh' + (FR.eventShared(ev) ? ' on' : '') + '" type="button" data-act="share" aria-label="친구와 함께 보기" title="친구와 함께 보기">' + SHARE_IC + '</button>' : '') +
        '<button class="ib" type="button" data-act="del" aria-label="일정 삭제" title="삭제">' + ICONS.x + '</button>' +
      '</div>' + (palI === i && palK === sel ? window.M.evPaletteHTML(ev.c) : '')
    ).join('');
    if (focusIdx != null) {
      const inp = el.querySelector('.ev[data-i="' + focusIdx + '"] .evn');
      if (inp) inp.focus();
    }
  }
  // 팔레트 바깥(다른 곳·일정 이름·시간 칸)을 누르면 닫힘 — 안에서는 여러 색을 눌러 봐도 그대로
  document.addEventListener('pointerdown', (e) => {
    if (palI < 0 || e.target.closest('.evpal, .evc')) return;
    palI = -1;
    const pal = document.querySelector('.evpal'); if (pal) pal.remove();
  }, true);
  let evSaveT = null;
  const saveEvents = (now) => {
    clearTimeout(evSaveT);
    const key = evKey;
    const list = evList.map((x) => ({ ...x }));
    const run = () => api.setEvents(key, list);
    if (now) run(); else evSaveT = setTimeout(run, 300);
  };
  $('grid').addEventListener('click', (e) => {
    const b = e.target.closest('.day');
    if (!b) return;
    // 이름도 시간도 없이 빈 채로 남은 일정(＋만 누르고 안 쓴 것)은 다른 날로 옮겨 가면 치움
    if (b.dataset.k !== sel && evKey === sel && evList.some((x) => !String(x.title || '').trim() && !x.t && !x.r)) {
      evList = evList.filter((x) => String(x.title || '').trim() || x.t || x.r);
      saveEvents(true);
    } else if (evSaveT) saveEvents(true);
    sel = b.dataset.k;
    renderCal();
  });
  $('calPrev').addEventListener('click', () => { if (calM === 0) { calM = 11; calY--; } else calM--; renderCal(); });
  $('calNext').addEventListener('click', () => { if (calM === 11) { calM = 0; calY++; } else calM++; renderCal(); });
  $('calToday').addEventListener('click', () => { const d = new Date(); calY = d.getFullYear(); calM = d.getMonth(); sel = dateKey(d); renderCal(); });
  $('addEv').addEventListener('click', () => {
    if (evKey !== sel) { evKey = sel; evList = (S.events[sel] || []).map((x) => ({ ...x })); }
    evList.push({ t: '', title: '', c: EV_ORDER[evList.length % 4] });
    renderEvents(evList.length - 1);
    saveEvents(true);
    api.sideFocus();
  });
  $('evList').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const recRow = b.closest('.ev.rec');
    if (recRow) {
      const src = recRow.dataset.src, si = Number(recRow.dataset.si);
      if (b.dataset.act === 'go') { if (evSaveT) saveEvents(true); sel = src; const p = src.split('-').map(Number); calY = p[0]; calM = p[1] - 1; renderCal(); }
      if (b.dataset.act === 'skip') {
        const p = src.split('-').map(Number);
        askConfirm('이 날 일정만 뺄까요?', '반복은 그대로 두고 이 날만 빠져요. 반복 전체를 지우려면 시작한 날(' + p[1] + '/' + p[2] + ')에서 지우세요.', '이 날만 빼기').then((ok) => { if (ok) api.skipEvent(src, si, sel); });
      }
      return;
    }
    if (b.dataset.act === 'pick') {
      if (!(palK === sel && evList[palI] && EVENT_COLORS[b.dataset.c])) return;
      evList[palI].c = b.dataset.c;
      // 다시 그리지 않고 바뀐 곳만 고침 (깜빡임 방지)
      b.parentNode.querySelectorAll('.sw.on').forEach((x) => x.classList.remove('on')); b.classList.add('on');
      const rowDot = $('evList').querySelector('.ev[data-i="' + palI + '"] .evc'); if (rowDot) rowDot.style.background = EVENT_COLORS[evList[palI].c];
      saveEvents(true); return;
    }
    const i = Number(b.closest('.ev').dataset.i);
    if (b.dataset.act === 'share' && FR) {
      if (!String((evList[i] || {}).title || '').trim()) { fToast('일정 이름을 먼저 써 주세요'); return; }
      saveEvents(true);
      setTimeout(() => FR.shareEvent(sel, i, evList[i]), 120);
      return;
    }
    if (b.dataset.act === 'color') { palI = palI === i && palK === sel ? -1 : i; palK = sel; renderEvents(); const pal = document.querySelector('.evpal'); if (pal) { pal.classList.add('pop'); pal.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } return; }
    if (b.dataset.act === 'del') {
      const del = () => { palI = -1; evList.splice(i, 1); renderEvents(); saveEvents(true); };
      if (evList[i].r) askConfirm('반복 일정을 지울까요?', '"' + (evList[i].title || '이름 없음') + '" ' + window.M.REPEAT_NAME[evList[i].r] + ' 반복이 모두 지워져요.', '모두 지우기').then((ok) => { if (ok) del(); });
      else del();
    }
  });
  $('evList').addEventListener('input', (e) => {
    const inp = e.target.closest('input, select');
    if (!inp || !inp.closest('.ev[data-i]')) return;
    const i = Number(inp.closest('.ev').dataset.i);
    if (inp.dataset.f === 'r') {
      if (inp.value) evList[i].r = inp.value; else { delete evList[i].r; delete evList[i].x; }
      inp.closest('.ev').classList.toggle('hasrep', !!inp.value);
      saveEvents(true);
      return;
    }
    evList[i][inp.dataset.f] = inp.value;
    saveEvents(false);
  });
  $('evList').addEventListener('focusin', () => api.sideFocus());
  $('evList').addEventListener('focusout', () => { if (evSaveT) saveEvents(true); });
  $('todayToggle').addEventListener('click', () => api.setSettings({ showToday: !S.settings.showToday }));
  $('calToggle').addEventListener('click', () => api.setSettings({ showCal: !S.settings.showCal }));


  // ───────── 알람 (관리자 미리보기) ─────────
  const DAYN = ['일', '월', '화', '수', '목', '금', '토'];
  const AL_FX = [['boing', '뾰잉 점프', 'alarm/alm3-bunny-ico.png', 'alarm/almd-bunny-ico.png'], ['shake', '흔들흔들', 'alarm/stk3-excl2.png', 'alarm/stkd-excl2.png'], ['flash', '반짝 테두리', 'alarm/stk3-spark-iris.png', 'alarm/stkd-spark.png'], ['party', '파티 폭죽', 'alarm/stk3-sparks-mix.png', 'alarm/stkd-sparks.png']];
  // 말랑 드로잉·종이 스킨은 손그림 그림으로
  const alDraw = () => { const k = window.M.SKINS[S.settings.skin] || {}; return !!(k.draw || k.paper); };
  const alPad = (n) => (n < 10 ? '0' : '') + n;
  const apH = (h) => ({ ap: h < 12 ? 0 : 1, h12: (h % 12) || 12 });
  function alWhen(a) {
    if (a.days.length === 7) return '매일';
    if (a.days.length === 5 && [1, 2, 3, 4, 5].every((d) => a.days.includes(d))) return '평일';
    if (a.days.length) return a.days.map((d) => DAYN[d]).join(' ');
    if (!a.on) return '한 번 (울림)';
    const t = new Date(), k = t.getFullYear() + '-' + alPad(t.getMonth() + 1) + '-' + alPad(t.getDate());
    return a.once === k ? '오늘 한 번' : '내일 한 번';
  }
  function renderAlarms() {
    $('alBox').hidden = !S.alarmOn;
    if (!S.alarmOn) return;
    if (!$('alSet').hidden) renderAlSet();
    const ico = alDraw() ? 'alarm/stkd-clock.png' : 'alarm/stk3-clock.png', icoEl = $('alBox').querySelector('.alIco');
    if (icoEl.getAttribute('src') !== ico) icoEl.setAttribute('src', ico);
    const list =(S.alarms || []).slice().sort((a, b) => a.h * 60 + a.m - (b.h * 60 + b.m));
    $('alList').innerHTML = list.length ? list.map((a) => {
      const t = apH(a.h), fx = AL_FX.find((f) => f[0] === a.fx) || AL_FX[0];
      return '<div class="al' + (a.on ? '' : ' off') + '" data-id="' + esc(a.id) + '" title="눌러서 고치기">' +
        '<div class="am"><div class="at"><small>' + (t.ap ? '오후' : '오전') + '</small>' + t.h12 + ':' + alPad(a.m) + '</div>' +
        '<div class="ameta"><b>' + alWhen(a) + '</b> · ' + (a.memo ? esc(a.memo) : fx[1]) + '</div></div>' +
        '<button class="toggle" type="button" data-act="on" aria-pressed="' + !!a.on + '" aria-label="알람 켜기/끄기"><span class="track"><span class="knob"></span></span></button></div>';
    }).join('') : '<div class="empty">아직 알람이 없어요</div>';
  }
  let ae = null;
  function openAlarm(a) {
    const n = new Date(Date.now() + 60 * 60000);
    ae = a ? JSON.parse(JSON.stringify(a)) : { h: n.getHours(), m: 0, days: [], memo: '', fx: 'boing', snd: 'ding', on: true };
    $('aeTitle').textContent = a ? '알람 고치기' : '새 알람';
    $('aeDel').hidden = !a;
    $('aeMemo').value = ae.memo || '';
    renderAe();
    $('sAlarm').hidden = false;
    api.sideFocus();
  }
  function renderAe() {
    const t = apH(ae.h);
    document.querySelectorAll('.aeAp button').forEach((b) => b.classList.toggle('on', Number(b.dataset.ap) === t.ap));
    if (document.activeElement !== $('aeH')) $('aeH').value = t.h12;
    if (document.activeElement !== $('aeM')) $('aeM').value = alPad(ae.m);
    $('aeDays').innerHTML = DAYN.map((d, i) => '<button type="button" data-d="' + i + '" class="' + (i === 0 ? 'sun' : '') + (ae.days.includes(i) ? ' on' : '') + '">' + d + '</button>').join('');
    const q = !ae.days.length ? 'once' : ae.days.length === 7 ? 'all' : (ae.days.length === 5 && [1, 2, 3, 4, 5].every((d) => ae.days.includes(d))) ? 'week' : '';
    document.querySelectorAll('.aeQuick button').forEach((b) => b.classList.toggle('on', b.dataset.q === q));
    $('aeFx').innerHTML = AL_FX.map((f) => '<button type="button" data-fx="' + f[0] + '" class="' + (ae.fx === f[0] ? 'on' : '') + '"><img src="' + f[alDraw() ? 3 : 2] + '" alt="">' + f[1] + '</button>').join('');
    $('aeSnd').innerHTML = window.M.ALARM_SOUNDS.map((x) => '<button type="button" data-snd="' + x[0] + '" class="' + (ae.snd === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('');
  }
  const setH12 = (h12, ap) => { h12 = ((h12 - 1 + 120) % 12) + 1; ae.h = (h12 % 12) + (ap ? 12 : 0); };
  $('alAdd').innerHTML = ICONS.plus.replace('width="15" height="15"', 'width="12" height="12"') + '<span>추가</span>';
  $('alAdd').addEventListener('click', () => openAlarm(null));
  // 알람 창 크기·자리 (모든 알람 공통)
  $('alSetBtn').innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  const AL_POS = [['tl', '왼쪽 위'], ['tc', '위 가운데'], ['tr', '오른쪽 위'], ['ml', '왼쪽 가운데'], ['mc', '한가운데'], ['mr', '오른쪽 가운데'], ['bl', '왼쪽 아래'], ['bc', '아래 가운데'], ['br', '오른쪽 아래']];
  function renderAlSet() {
    const st = S.settings, sc = st.alarmScale || 80;
    if (document.activeElement !== $('alScale')) $('alScale').value = sc;
    $('alScaleV').textContent = sc + '%';
    $('alPos').innerHTML = AL_POS.map((p) => '<button type="button" data-p="' + p[0] + '" class="' + ((st.alarmPos || 'tc') === p[0] ? 'on' : '') + '" title="' + p[1] + '" aria-label="' + p[1] + '"></button>').join('');
  }
  $('alSetBtn').addEventListener('click', () => {
    const open = $('alSet').hidden;
    $('alSet').hidden = !open; $('alSetBtn').setAttribute('aria-expanded', String(open));
    if (open) renderAlSet();
  });
  const alSetPreview = () => { api.alarmTest({ memo: '알람 창 크기·자리 미리보기', fx: 'boing', snd: 'none' }); };
  $('alScale').addEventListener('input', () => { $('alScaleV').textContent = $('alScale').value + '%'; api.setSettings({ alarmScale: Number($('alScale').value) }); });
  $('alPos').addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (!b) return; api.setSettings({ alarmPos: b.dataset.p }); if (!S.alarmTesting) alSetPreview(); });
  $('alSetTest').addEventListener('click', alSetPreview);
  $('alList').addEventListener('click', (e) => {
    const row = e.target.closest('.al'); if (!row) return;
    const a = (S.alarms || []).find((x) => x.id === row.dataset.id); if (!a) return;
    if (e.target.closest('[data-act="on"]')) { api.alarmToggle(a.id, !a.on); return; }
    openAlarm(a);
  });
  const UP = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>';
  document.querySelectorAll('.aeUp').forEach((b) => { b.innerHTML = UP; });
  document.querySelectorAll('.aeDn').forEach((b) => { b.innerHTML = UP.replace('M6 15l6-6 6 6', 'M6 9l6 6 6-6'); });
  $('aeX').innerHTML = ICONS.x;
  $('sAlarm').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !ae) return;
    const t = apH(ae.h);
    if (b.dataset.ap != null) setH12(t.h12, Number(b.dataset.ap));
    else if (b.classList.contains('aeUp') || b.classList.contains('aeDn')) {
      const d = b.classList.contains('aeUp') ? 1 : -1;
      if (b.dataset.k === 'h') ae.h = (ae.h + d + 24) % 24; else ae.m = d > 0 ? (Math.floor(ae.m / 5) * 5 + 5) % 60 : (Math.ceil(ae.m / 5) * 5 - 5 + 60) % 60;
    } else if (b.dataset.d != null) { const i = Number(b.dataset.d); ae.days = ae.days.includes(i) ? ae.days.filter((x) => x !== i) : ae.days.concat(i).sort(); }
    else if (b.dataset.q) ae.days = b.dataset.q === 'once' ? [] : b.dataset.q === 'all' ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5];
    else if (b.dataset.fx) ae.fx = b.dataset.fx;
    else if (b.dataset.snd) { ae.snd = b.dataset.snd; if (!S.alarmTesting) { const stop = window.M.alarmSound(ae.snd, { once: true }); setTimeout(stop, 2500); } }
    else return;
    renderAe();
    livePreview();
  });
  // 마우스 휠로 시·분 돌리기
  ['aeH', 'aeM'].forEach((id) => $(id).addEventListener('wheel', (e) => {
    e.preventDefault(); if (!ae) return;
    const d = e.deltaY < 0 ? 1 : -1;
    if (id === 'aeH') ae.h = (ae.h + d + 24) % 24; else ae.m = (ae.m + d + 60) % 60;
    renderAe();
  }, { passive: false }));
  $('aeH').addEventListener('change', () => { const v = parseInt($('aeH').value, 10); if (v >= 1 && v <= 12) setH12(v, apH(ae.h).ap); else if (v === 0 || (v >= 13 && v <= 23)) ae.h = v; renderAe(); });
  $('aeM').addEventListener('change', () => { const v = parseInt($('aeM').value, 10); if (v >= 0 && v <= 59) ae.m = v; renderAe(); });
  ['aeH', 'aeM'].forEach((id) => $(id).addEventListener('blur', () => { $(id).dispatchEvent(new Event('change')); }));
  const closeAe = () => { $('sAlarm').hidden = true; ae = null; };
  $('aeX').addEventListener('click', closeAe);
  $('sAlarm').addEventListener('pointerdown', (e) => { if (e.target === $('sAlarm')) closeAe(); });
  $('sAlarm').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closeAe(); } });
  const aeData = () => ({ ...ae, memo: $('aeMemo').value.trim() });
  // 미리보기를 한 번 띄워 두면, 효과·소리·시간·메모를 바꿀 때마다 바로 다시 보여 줌
  let liveT = null;
  function livePreview() { if (!ae || !S.alarmTesting) return; clearTimeout(liveT); liveT = setTimeout(() => { if (ae && S.alarmTesting) api.alarmTest(aeData()); }, 120); }
  $('aeMemo').addEventListener('input', () => { clearTimeout(liveT); if (ae && S.alarmTesting) liveT = setTimeout(() => api.alarmTest(aeData()), 500); });
  $('aeSave').addEventListener('click', async () => {
    if (!ae) return;
    const r = await api.alarmSave({ ...aeData(), on: true });
    if (r) closeAe();
  });
  $('aeTest').addEventListener('click', () => { if (ae) api.alarmTest(aeData()); });
  $('aeDel').addEventListener('click', () => {
    if (!ae || !ae.id) return;
    const id = ae.id;
    askConfirm('알람을 지울까요?', (ae.memo ? '"' + ae.memo + '" ' : '') + '알람이 지워져요.', '지우기').then((ok) => { if (ok) { api.alarmDelete(id); closeAe(); } });
  });

  // ───────── 꾸미기 ─────────
  // 계절 스킨: 목록바 배경에 눈 내리기 / 박쥐 날기
  let skyKind = null;
  function updateSky(kind) {
    if (kind === skyKind) return;
    skyKind = kind || null;
    const sky = $('sky');
    if (!sky) return;
    let h = '';
    if (kind === 'xmas') {
      const flake = (z) => '<svg width="' + z + '" height="' + z + '" viewBox="0 0 24 24"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M12 2l-2 2.5M12 2l2 2.5M12 22l-2-2.5M12 22l2-2.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>';
      for (let i = 0; i < 18; i++) h += '<i class="snow" style="left:' + ((i * 37) % 100) + '%;--r:' + (i % 2 ? 200 : -160) + 'deg;animation-duration:' + (10 + (i * 13) % 9) + 's;animation-delay:-' + ((i * 7) % 14) + 's">' + flake(8 + (i * 7) % 9) + '</i>';
    } else if (kind === 'halloween') {
      const bat = '<svg width="34" height="17" viewBox="0 0 60 30"><path d="M30 10 C27 6 25 6 24 9 C18 4 8 4 2 12 C8 11 12 14 13 19 C16 15 20 15 22 19 C24 16 27 17 30 22 C33 17 36 16 38 19 C40 15 44 15 47 19 C48 14 52 11 58 12 C52 4 42 4 36 9 C35 6 33 6 30 10 Z" fill="#0F0A18" opacity=".85"/><circle cx="28" cy="12" r="1.3" fill="#FFD34D"/><circle cx="32" cy="12" r="1.3" fill="#FFD34D"/></svg>';
      for (let i = 0; i < 6; i++) h += '<i class="bat" style="left:' + (4 + (i * 29) % 70) + '%;top:' + (10 + (i * 41) % 80) + '%;animation-duration:' + (2.6 + (i % 3) * .6) + 's;animation-delay:-' + (i * .7) + 's">' + bat + '</i>';
    }
    sky.innerHTML = h;
  }

  function renderStyle() {
    const s = S.settings;
    const openSk = S.openSkins || [];
    // 스킨은 분류별로 묶어서 (계절 스킨은 공개됐거나 관리자이거나 지금 쓰는 중일 때만)
    const GROUPS = [['기본 스킨', ['lav']], ['컬러 스킨', ['pink', 'cotton', 'blue', 'midnight']], ['디자인 스킨', ['peach', 'forest', 'honey', 'sky', 'aurora']],
      ['페이퍼 스킨', ['office', 'sage', 'berry']], ['말랑 스킨', ['draw']], ['시즌 스킨', ['halloween', 'xmas', 'ghalloween', 'gxmas']], ['베타 스킨', ['retro', 'excel', 'ninja', 'friends']]];
    const listed = new Set(GROUPS.flatMap((g) => g[1]));
    const rest = Object.keys(SKINS).filter((id) => !listed.has(id));
    if (rest.length) GROUPS[1][1] = GROUPS[1][1].concat(rest);   // 혹시 빠진 스킨은 컬러 스킨에
    const visible = (id) => SKINS[id] && (!(SKINS[id].season || SKINS[id].beta) || openSk.includes(id) || S.isAdmin || s.skin === id);
    const btn = (id) => {
      const k = SKINS[id];
      return '<button class="skin' + (s.skin === id ? ' on' : '') + '" type="button" data-skin="' + id + '" aria-pressed="' + (s.skin === id) + '" title="' + esc(k.name) + '" style="--sc:' + k.a1 + '">' +
        (k.bunny ? '<span class="sw swDraw' + (k.deco || k.glassSeason ? ' swDeco' : '') + '" style="background:' + (k.season || k.deco || k.beta ? k.b[0] : '') + '"><img src="' + k.bunny + '" alt="" draggable="false"></span>'
          : '<span class="sw" style="background:linear-gradient(135deg,' + k.b[0] + ',' + k.b[2] + ')"><b style="background:linear-gradient(135deg,' + k.a1 + ',' + k.a2 + ')"></b></span>') +
        '<span class="sn">' + esc(k.name) + ((k.season || k.beta) && !openSk.includes(id) ? '<em class="sbeta">베타</em>' : '') + '</span></button>';
    };
    // 분류 순서대로 아이콘만 이어서 (분류 제목 없이 짧게)
    $('skins').innerHTML = '<div class="skg">' + GROUPS.flatMap((g) => g[1]).filter(visible).map(btn).join('') + '</div>';
    if (document.activeElement !== $('fontSel')) {
      $('fontSel').innerHTML = FONTS.map((f) => '<option value="' + f.id + '"' + (s.font === f.id ? ' selected' : '') + '>' + esc(f.name) + '</option>').join('');
    }
    const tsv = s.titleScale || 100;
    if (document.activeElement !== $('titleScale')) $('titleScale').value = tsv;
    $('titleScaleV').textContent = tsv + '%';
    const mrv = typeof s.memoRound === 'number' ? s.memoRound : 100;
    if (document.activeElement !== $('memoRound')) $('memoRound').value = mrv;
    $('memoRoundV').textContent = mrv + '%';
    const fdv = s.foldScale || 100;
    if (document.activeElement !== $('foldScale')) $('foldScale').value = fdv;
    $('foldScaleV').textContent = fdv + '%';
    const fhv = s.foldHScale || 100;
    if (document.activeElement !== $('foldHScale')) $('foldHScale').value = fhv;
    $('foldHScaleV').textContent = fhv + '%';
    const own = (S.memos || []).filter((m) => m.fs && !m.deleting).length;
    $('fsClear').hidden = !own;
    $('fsClear').textContent = '따로 길이를 정한 메모 ' + own + '개도 이 길이로 맞추기';
    $('titleBold').setAttribute('aria-pressed', String(s.titleBold !== false));
    if (document.activeElement !== $('alpha')) $('alpha').value = s.alpha;
    if (document.activeElement !== $('sideAlpha')) $('sideAlpha').value = s.sideAlpha;
    const fsv = s.fontScale || 100;
    if (document.activeElement !== $('fontScale')) $('fontScale').value = fsv;
    $('fontScaleV').textContent = fsv + '%';
    $('calFont').innerHTML = window.M.calFontOptions(s).map((o) => '<option value="' + o.id + '"' + ((s.calFont || 'same') === o.id ? ' selected' : '') + '>' + esc(o.name) + '</option>').join('');
    if (document.activeElement !== $('peopleFont')) $('peopleFont').innerHTML = window.M.calFontOptions(s).map((o) => '<option value="' + o.id + '"' + ((s.peopleFont || 'same') === o.id ? ' selected' : '') + '>' + esc(o.name) + '</option>').join('');
    const ppv = s.peopleScale || 100;
    if (document.activeElement !== $('peopleScale')) $('peopleScale').value = ppv;
    $('peopleScaleV').textContent = ppv + '%';
    const csv = s.calScale || 100;
    if (document.activeElement !== $('calScale')) $('calScale').value = csv;
    $('calScaleV').textContent = csv + '%';
    $('alphaV').textContent = s.alpha + '%';
    $('sideAlphaV').textContent = s.sideAlpha + '%';
    $('ckBgBox').hidden = s.skin !== 'friends';
    document.querySelectorAll('.ckbg').forEach((b) => b.setAttribute('aria-pressed', String((s.ckBg || 'sky') === b.dataset.ckbg)));
    document.querySelectorAll('.ckfr').forEach((b) => b.setAttribute('aria-pressed', String((s.ckFr || 'picnic') === b.dataset.ckfr)));
    document.querySelectorAll('.ckcl').forEach((b) => b.setAttribute('aria-pressed', String((s.ckClock || 'bubble') === b.dataset.ckcl)));
    $('autoStart').setAttribute('aria-pressed', String(!!s.autoStart));
    renderSysToggles();
    const mons = S.displays || [];
    $('sideMonBox').hidden = mons.length < 2;
    $('sideMon').innerHTML = mons.map((d) => '<button type="button" data-mon="' + d.id + '" aria-pressed="' + (d.id === S.sideDisplay) + '">모니터 ' + d.n + (d.primary ? ' (주)' : '') + '</button>').join('');
    $('noticeOn').setAttribute('aria-pressed', String(s.noticeOn !== false));
    const cm = s.clockMode == null ? 30 : s.clockMode;
    document.querySelectorAll('[data-cm]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.cm) === cm)));
    $('clockOpts').hidden = !cm;
    if (document.activeElement !== $('clockAlpha')) $('clockAlpha').value = s.clockAlpha != null ? s.clockAlpha : 75;
    $('clockAlphaV').textContent = (s.clockAlpha != null ? s.clockAlpha : 75) + '%';
    if (document.activeElement !== $('clockScale')) $('clockScale').value = s.clockScale || 100;
    $('clockScaleV').textContent = (s.clockScale || 100) + '%';
    $('clockDark').setAttribute('aria-pressed', String(!!s.clockDark));
    window.M.syncRanges($('vStyle'));
    $('bodyBg').setAttribute('aria-pressed', String(!!s.bodyBg));
  }
  $('skins').addEventListener('click', (e) => { const b = e.target.closest('[data-skin]'); if (b) api.setSettings({ skin: b.dataset.skin }); });
  document.querySelectorAll('[data-cm]').forEach((b) => b.addEventListener('click', () => api.setSettings({ clockMode: Number(b.dataset.cm) })));
  $('clockAlpha').addEventListener('input', (e) => { $('clockAlphaV').textContent = e.target.value + '%'; api.setSettings({ clockAlpha: Number(e.target.value) }); });
  $('clockAlpha').addEventListener('change', () => api.clockPreview());
  $('clockScale').addEventListener('input', (e) => { $('clockScaleV').textContent = e.target.value + '%'; api.setSettings({ clockScale: Number(e.target.value) }); });
  $('clockScale').addEventListener('change', () => api.clockPreview());
  $('clockDark').addEventListener('click', () => { api.setSettings({ clockDark: !S.settings.clockDark }); setTimeout(() => api.clockPreview(), 80); });
  $('clockPreview').addEventListener('click', () => api.clockPreview());
  $('clockPlace').addEventListener('click', () => api.clockPlace(true));
  $('noticeOn').addEventListener('click', () => api.setSettings({ noticeOn: S.settings.noticeOn === false }));
  $('fontSel').addEventListener('change', (e) => api.setSettings({ font: e.target.value }));
  $('memoRound').addEventListener('input', (e) => { $('memoRoundV').textContent = e.target.value + '%'; api.setSettings({ memoRound: Number(e.target.value) }); });
  $('foldHScale').addEventListener('input', (e) => { $('foldHScaleV').textContent = e.target.value + '%'; api.setSettings({ foldHScale: Number(e.target.value) }); });
  $('foldScale').addEventListener('input', (e) => { $('foldScaleV').textContent = e.target.value + '%'; api.setSettings({ foldScale: Number(e.target.value) }); });
  $('fsClear').addEventListener('click', () => api.foldSizeReset());
  $('titleScale').addEventListener('input', (e) => { $('titleScaleV').textContent = e.target.value + '%'; api.setSettings({ titleScale: Number(e.target.value) }); });
  $('titleBold').addEventListener('click', () => api.setSettings({ titleBold: S.settings.titleBold === false }));
  const setFs = (v) => { v = Math.min(170, Math.max(70, v)); $('fontScale').value = v; $('fontScaleV').textContent = v + '%'; api.setSettings({ fontScale: v }); };
  $('fontScale').addEventListener('input', (e) => setFs(Number(e.target.value)));
  $('calFont').addEventListener('change', (e) => api.setSettings({ calFont: e.target.value }));
  $('peopleFont').addEventListener('change', (e) => api.setSettings({ peopleFont: e.target.value }));
  $('peopleScale').addEventListener('input', (e) => { $('peopleScaleV').textContent = e.target.value + '%'; api.setSettings({ peopleScale: Number(e.target.value) }); });
  const setCs = (v) => { v = Math.min(150, Math.max(70, v)); $('calScale').value = v; $('calScaleV').textContent = v + '%'; api.setSettings({ calScale: v }); };
  $('calScale').addEventListener('input', (e) => setCs(Number(e.target.value)));
  $('alpha').addEventListener('input', (e) => { $('alphaV').textContent = e.target.value + '%'; api.setSettings({ alpha: Number(e.target.value) }); });
  $('ckBgBox').addEventListener('click', (e) => { const b = e.target.closest('[data-ckbg]'); if (b) api.setSettings({ ckBg: b.dataset.ckbg }); const c = e.target.closest('[data-ckfr]'); if (c) api.setSettings({ ckFr: c.dataset.ckfr }); const k = e.target.closest('[data-ckcl]'); if (k) api.setSettings({ ckClock: k.dataset.ckcl }); });
  $('sideAlpha').addEventListener('input', (e) => {
    $('sideAlphaV').textContent = e.target.value + '%';
    if (!sk || !sk.paper) { const v = Number(e.target.value) / 100; panel.style.background = 'rgba(' + ((sk && sk.panelRGB) || 'var(--glass)') + ',' + (sk && sk.panelRGB ? Math.round((0.35 + 0.65 * v) * 100) / 100 : v) + ')'; }
    api.setSettings({ sideAlpha: Number(e.target.value) });
  });
  $('bodyBg').addEventListener('click', () => api.setSettings({ bodyBg: !S.settings.bodyBg }));
  $('autoStart').addEventListener('click', () => api.setSettings({ autoStart: !S.settings.autoStart }));
  $('foldDesk').addEventListener('click', () => api.setSettings({ foldDesk: !S.settings.foldDesk }));
  $('foldDeskWhich').addEventListener('click', (e) => { const b = e.target.closest('[data-fdw]'); if (b) api.setSettings({ foldDeskWhich: b.dataset.fdw }); });
  $('sideMon').addEventListener('click', (e) => { const b = e.target.closest('[data-mon]'); if (b) api.setSettings({ sideDisplay: Number(b.dataset.mon) }); });
  $('openData').addEventListener('click', () => api.openData());

  // ───────── 업데이트 ─────────
  function renderUpdate() {
    const u = S.update || {};
    $('updBar').hidden = u.state !== 'ready';
    if (u.state === 'ready') $('updBar').textContent = '새 버전 ' + u.version + ' 준비됐어요 · 지금 적용';
    const st = { checking: '확인 중…', downloading: '새 버전 ' + (u.version || '') + ' 받는 중 ' + (u.percent || 0) + '%', latest: '최신 버전이에요', ready: '새 버전 ' + u.version + ' 준비됨', error: u.message || '' }[u.state] || '';
    $('verTxt').textContent = '버전 ' + (u.current || '') + (st ? ' · ' + st : '');
    $('verCheck').textContent = u.state === 'ready' ? '지금 적용' : '업데이트 확인';
    $('verCheck').disabled = u.state === 'checking' || u.state === 'downloading';
  }
  $('updBar').addEventListener('click', () => api.applyUpdate());
  $('verCheck').addEventListener('click', () => { const u = S.update || {}; if (u.state === 'ready') api.applyUpdate(); else api.checkUpdate(); });

  // ───────── 계정 ─────────
  let acMode = 'login', acBusy = false;
  function ago(t) {
    if (!t) return '';
    const s2 = Math.round((Date.now() - t) / 1000);
    if (s2 < 10) return '방금';
    if (s2 < 60) return s2 + '초 전';
    if (s2 < 3600) return Math.round(s2 / 60) + '분 전';
    return new Date(t).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
  }
  // 관리자: 계절 스킨 공개·숨기기
  function renderSkinAdmin() {
    $('skAdmin').hidden = !S.isAdmin;
    if (!S.isAdmin) return;
    const openSk = S.openSkins || [];
    const items = Object.keys(SKINS).filter((id) => SKINS[id].season || SKINS[id].beta).map((id) => [id, SKINS[id].name]);
    $('skList').innerHTML = items.map(([id, name]) => {
      const on = openSk.includes(id);
      return '<div class="skRow"><span class="skName">' + esc(name) + '</span><span class="skState' + (on ? ' on' : '') + '">' + (on ? '모두 공개 중' : '나만 보기 (베타)') + '</span>' +
        '<button type="button" class="pill soft skBtn" data-skopen="' + id + '" data-on="' + (on ? '0' : '1') + '">' + (on ? '숨기기' : '공개하기') + '</button></div>';
    }).join('');
  }
  $('skList').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-skopen]'); if (!b) return;
    b.disabled = true; $('skMsg').textContent = '';
    const r = await api.skinOpen(b.dataset.skopen, b.dataset.on === '1');
    b.disabled = false;
    $('skMsg').className = 'bkMsg ' + (r && r.ok ? 'ok' : 'err');
    $('skMsg').textContent = r && r.ok ? (b.dataset.on === '1' ? '공개했어요. 다른 사람들 PC에는 몇 분 안에 보여요.' : '숨겼어요. 이미 쓰고 있는 사람은 그대로 써요.') : ((r && r.error) || '잠시 후 다시 해 주세요');
  });
  function renderNotices() {
    renderSkinAdmin();
    $('ntAdmin').hidden = !S.isAdmin;
    const list = S.notices || [];
    const pad = (n) => (n < 10 ? '0' : '') + n;
    $('ntList').innerHTML = list.length
      ? list.slice(0, 8).map((n) => { const d = new Date(n.at); return '<button type="button" class="ntItem" data-nid="' + esc(n.id) + '"><b>' + esc(n.title) + '</b><span>' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + '</span></button>'; }).join('')
      : '<div class="bkInfo">아직 공지가 없어요</div>';
  }
  $('ntList').addEventListener('click', (e) => { const b = e.target.closest('[data-nid]'); if (b) api.noticeOpen(b.dataset.nid); });
  $('ntSend').addEventListener('click', async () => {
    const title = $('ntTitle').value.trim();
    if (!title) { $('ntMsg').textContent = '제목을 써 주세요'; $('ntMsg').className = 'bkMsg err'; return; }
    const ok = await askConfirm('공지를 보낼까요?', '"' + title + '" 공지가 말랑메모를 쓰는 모든 사용자에게 떠요.', '보내기');
    if (!ok) return;
    $('ntSend').disabled = true;
    const r = await api.noticeSend({ title, body: $('ntBody').value, upd: $('ntUpd').checked });
    $('ntSend').disabled = false;
    if (r && r.ok) { $('ntTitle').value = ''; $('ntBody').value = ''; $('ntMsg').textContent = '보냈어요 · 다른 사용자에게 5분 안에 떠요'; $('ntMsg').className = 'bkMsg ok'; }
    else { $('ntMsg').textContent = (r && r.error) || '보내지 못했어요'; $('ntMsg').className = 'bkMsg err'; }
  });
  // 계정 탭의 켜고 끄기 (꾸미기·계정 어느 탭에서든 바로 반영)
  function renderSysToggles() {
    const s = S.settings;
    $('autoStart').setAttribute('aria-pressed', String(!!s.autoStart));
    $('noticeOn').setAttribute('aria-pressed', String(s.noticeOn !== false));
    $('foldDesk').setAttribute('aria-pressed', String(!!s.foldDesk));
    $('foldDeskWhich').hidden = !s.foldDesk;
    $('foldDeskWhich').querySelectorAll('[data-fdw]').forEach((b) => b.setAttribute('aria-pressed', String((s.foldDeskWhich || 'peek') === b.dataset.fdw)));
    $('foldDeskInfo').textContent = !s.foldDesk ? '켜 두면 바탕화면을 누를 때 펼쳐 둔 메모가 접혀요.' : (s.foldDeskWhich || 'peek') === 'all' ? '바탕화면을 누르면 펼쳐진 메모가 모두 접혀요 (숨긴 메모는 그대로).' : '접힌 메모를 펼쳐 보다가 바탕화면을 누르면 그 메모만 다시 접혀요. 원래 펼쳐 둔 메모는 그대로예요.';
  }
  function renderAcct() {
    renderSysToggles();
    const c = S.cloud || {};
    renderNotices();
    $('acOut').hidden = !!c.signedIn;
    $('acIn').hidden = !c.signedIn;
    if (c.signedIn) {
      $('acName').textContent = c.username;
      $('acAvatar').textContent = (c.username || '?').slice(0, 1).toUpperCase();
      const el = $('acState');
      el.className = 'acState ' + (c.state || '');
      const txt = c.state === 'syncing' ? '맞추는 중…'
        : c.state === 'error' ? (c.message || '맞추지 못했어요')
        : c.state === 'ok' ? '맞춤 완료 · ' + ago(c.lastSync)
        : '연결 중…';
      el.innerHTML = '<i></i><span>' + esc(txt) + '</span>';
      $('acUrl').textContent = c.mobileUrl || '';
    } else {
      $('acModeLogin').classList.toggle('on', acMode === 'login');
      $('acModeSignup').classList.toggle('on', acMode === 'signup');
      $('acModeLogin').setAttribute('aria-selected', String(acMode === 'login'));
      $('acModeSignup').setAttribute('aria-selected', String(acMode === 'signup'));
      $('acPw2Wrap').hidden = acMode !== 'signup';
      $('acWarn').hidden = acMode !== 'signup';
      $('acPw').autocomplete = acMode === 'signup' ? 'new-password' : 'current-password';
      $('acGo').textContent = acBusy ? (acMode === 'signup' ? '가입하는 중…' : '로그인하는 중…') : (acMode === 'signup' ? '가입하고 시작하기' : '로그인');
      $('acGo').disabled = acBusy;
      if (c.message && !$('acMsg').textContent) { $('acMsg').textContent = c.message; $('acMsg').className = 'bkMsg err'; }
      if (c.username && !$('acUser').value) $('acUser').value = c.username;
    }
  }
  function acSetMode(m) { acMode = m; $('acMsg').textContent = ''; renderAcct(); }
  $('acModeLogin').addEventListener('click', () => acSetMode('login'));
  $('acModeSignup').addEventListener('click', () => acSetMode('signup'));
  ['acUser', 'acPw', 'acPw2'].forEach((i) => $(i).addEventListener('focus', () => api.sideFocus()));
  $('acForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (acBusy) return;
    const u = $('acUser').value.trim().toLowerCase();
    const pw = $('acPw').value;
    const msg = (t, k) => { $('acMsg').textContent = t; $('acMsg').className = 'bkMsg' + (k ? ' ' + k : ''); };
    if (!/^[a-z0-9_]{3,20}$/.test(u)) { msg('아이디는 영어 소문자·숫자·밑줄(_)로 3~20자예요', 'err'); return; }
    if (pw.length < 8) { msg('비밀번호는 8자 이상으로 정해 주세요', 'err'); return; }
    if (acMode === 'signup' && pw !== $('acPw2').value) { msg('비밀번호 확인이 서로 달라요', 'err'); return; }
    acBusy = true; msg(''); renderAcct();
    const r = await api.cloudSignIn(acMode, u, pw);
    acBusy = false;
    if (r && r.ok) {
      $('acPw').value = ''; $('acPw2').value = '';
      msg('');
    } else {
      msg((r && r.error) || '로그인하지 못했어요', 'err');
    }
    renderAcct();
  });
  $('acSync').addEventListener('click', () => api.cloudSync());
  $('acLayout').addEventListener('click', () => {
    askConfirm('이 PC 배치를 적용할까요?', '같은 아이디로 로그인한 다른 PC의 메모 자리·크기·접힘·그룹·꾸미기가 이 PC와 똑같이 바뀌어요.', '적용').then((ok) => {
      if (!ok) return;
      api.layoutPushAll();
      $('acLayout').textContent = '적용했어요 · 다른 PC는 몇 분 안에 바뀌어요';
      setTimeout(() => { $('acLayout').textContent = '이 PC 배치를 다른 PC에 적용'; }, 4000);
    });
  });
  $('acLogout').addEventListener('click', async () => {
    if (!(await askConfirm('로그아웃할까요?', '이 PC에서 메모와 일정이 사라져요. 같은 아이디로 다시 로그인하면 그대로 돌아와요.', '로그아웃'))) return;
    $('acLogout').textContent = '올리는 중…';
    let r = await api.cloudLogout(false);
    if (r && r.unsynced) {
      $('acLogout').textContent = '로그아웃';
      const ok = await askConfirm('아직 올라가지 않은 변경이 있어요', '인터넷 연결 문제로 ' + r.unsynced + '개가 서버에 올라가지 못했어요. 지금 로그아웃하면 이 변경은 사라져요.', '그래도 로그아웃');
      if (!ok) return;
      r = await api.cloudLogout(true);
    }
    $('acLogout').textContent = '로그아웃';
  });
  $('acCopy').addEventListener('click', () => {
    api.copyMobileUrl();
    $('acCopy').textContent = '복사했어요';
    setTimeout(() => { $('acCopy').textContent = '주소 복사'; }, 1600);
  });
  $('acOpen').addEventListener('click', () => api.openMobileUrl());

  // ───────── 연결 ─────────
  api.onCmd((c) => {
    if (c.type === 'open') { open(); api.sideFocus(); }
    if (c.type === 'openFriends' && FR && FR.isOn()) { open(); api.sideFocus(); view = 'friends'; renderAll(); }
    if (c.type === 'openDate' && /^\d{4}-\d{2}-\d{2}$/.test(c.k || '')) { const p = c.k.split('-').map(Number); sel = c.k; calY = p[0]; calM = p[1] - 1; view = 'cal'; open(); api.sideFocus(); renderAll(); }
    if (c.type === 'planner') { body.classList.toggle('plOpen', !!c.open); $('ptab').setAttribute('aria-expanded', String(!!c.open)); }
  });
  // 주간 플래너 탭
  $('ptab').addEventListener('click', () => {
    // 목록이 펼쳐져 있으면 먼저 접고, 탭이 화면 끝으로 돌아온 뒤 플래너를 펼침
    if (isOpen() && !pinned()) { body.classList.remove('open'); tab.setAttribute('aria-expanded', 'false'); setTimeout(() => api.plannerToggle(true), 360); return; }
    api.plannerToggle();
  });
  // ───────── 친구 (테스터 계정에만) — 화면은 friends.js, 서버·잠금은 메인 프로세스 ─────────
  function proxyEngine(onChange) {
    const S2 = { ok: false, ready: false, admin: false, open: false, friends: new Map(), msgs: new Map(), shares: new Map() };
    const load = (sn) => {
      if (!sn) return;
      S2.ok = !!sn.ok; S2.ready = !!sn.ready; S2.admin = !!sn.admin; S2.open = !!sn.open; S2.username = sn.username || ''; S2.avatar = sn.avatar || '';
      S2.friends = new Map((sn.friends || []).map((f) => [f.uid, f]));
      S2.msgs = new Map((sn.msgs || []).map((m) => [m.id, m]));
      S2.shares = new Map((sn.shares || []).map((x) => [x.id, x]));
    };
    api.onSocial((p) => {
      if (!p) return;
      load(p.snap);
      if (p.snap && p.snap.ready && !FR.isOn()) { startFriends(true); return; }   // 로그인 뒤에 켜짐
      if (p.snap && !p.snap.ok && FR.isOn()) { FR.stop(); renderAll(); return; }
      if (p.ch) onChange(p.ch);
    });
    const call = async (name, ...args) => { const r = await api.socialCall(name, args); if (r && r.snap) load(r.snap); return r ? r.r : null; };
    const sharesOf = (kind, ref) => [...S2.shares.values()].filter((x) => x.out && x.kind === kind && x.owner_ref === ref && (x.status === 'pending' || x.status === 'accepted'));
    const names = ['friendRequest', 'friendRespond', 'friendRemove', 'send', 'markRead', 'readOne', 'hide', 'shareCreate', 'shareUpdate', 'shareRespond', 'shareSeen', 'shareEnd', 'admin', 'setAvatar'];
    const eng = { S: S2, init: async () => { await call('init'); return S2; }, poll: () => call('poll'), sharesOf, pushOwned: async () => null };
    for (const n of names) eng[n] = (...a) => call(n, ...a);
    return eng;
  }
  const memoDataPc = (m) => ({ title: m.title || '', text: m.text || '', items: (m.items || []).map((x) => ({ t: x.t, d: !!x.d })), type: m.type || 'text', table: m.type === 'table' ? m.table || null : null });
  let fToastT = 0;
  function fToast(t) { const el = $('fToast'); el.textContent = t; el.classList.add('show'); clearTimeout(fToastT); fToastT = setTimeout(() => el.classList.remove('show'), 2400); }
  let friendsStarted = false;
  function startFriends(force) {
    if (!FR || (friendsStarted && !force)) return;
    friendsStarted = true;
    FR.setup({
      engine: proxyEngine, passivePoll: true, homeView: 'memo',
      layer: () => panel,
      view: () => view, setView: (v) => { view = v; renderAll(); }, render: () => renderAll(),
      toast: fToast, ask: (t, d, y) => askConfirm(t, d, y), esc, dateKey, EVENT_COLORS,
      openEditor: (uid) => { const m = (S.memos || []).find((x) => x.uid === uid); if (m) api.focus(m.id); },
      openDate: (k) => { const p = k.split('-').map(Number); sel = k; calY = p[0]; calM = p[1] - 1; view = 'cal'; renderAll(); },
      repeatName: (r) => (r ? window.M.REPEAT_NAME[r] || r : '안 함'),
      username: () => (S && S.cloud && S.cloud.username) || '',
      idle: () => isOpen() && $('sConfirm').hidden,
      showTab: (on) => { $('fTab').hidden = !on; },
      badgeEl: () => $('fTab').querySelector('.tbadge'),
      callBot: (b) => api.socialCall('bot', [b]).then((r) => (r ? r.r : null)),
      popOut: (k, id) => api.socialCall('popOut', [k, id]),
      pref: (k) => !!(S && S.settings && S.settings[k === 'chatWin' ? 'fChatWin' : 'fNoteWin']),
      setPref: (k, v) => { const key = k === 'chatWin' ? 'fChatWin' : 'fNoteWin'; if (S) S.settings[key] = !!v; api.setSettings({ [key]: !!v }); if (view === 'friends') FR.render(); },
      data: {
        memos: () => (S.memos || []).map((m) => ({ uid: m.uid, title: m.title, mt: m.updated || m.created || 0, data: memoDataPc(m) })),
        memo: (uid) => { const m = (S.memos || []).find((x) => x.uid === uid); return m ? { uid, title: m.title, mt: m.updated || 0, data: memoDataPc(m) } : null; },
        findEvent: (ref) => { for (const [k, list] of Object.entries(S.events || {})) { const i = (list || []).findIndex((e) => e.sid === ref); if (i >= 0) return { k, i, ev: list[i] }; } return null; },
        events: () => { const today = dateKey(new Date()); return Object.keys(S.events || {}).filter((k) => k >= today).sort().slice(0, 60).flatMap((k) => S.events[k].map((ev, i) => ({ k, i, ev }))).slice(0, 40); },
        ensureSid: async (k, i, fresh) => { const r = await api.socialCall('ensureSid', [k, i, !!fresh]); const sid = r ? r.r : null; if (sid && evKey === k && evList[i]) evList[i].sid = sid; return sid; },
        writeLocal: async (sh, data) => { const r = await api.socialCall('writeLocal', [{ kind: sh.kind, recip_ref: sh.recip_ref || null }, data]); return r ? r.r : null; }
      }
    }).then(() => renderAll());
  }
  api.onState((s) => { S = s; renderAll(); });
  api.init().then((s) => { S = s; renderAll(); startFriends(); });
  setInterval(() => { if (isOpen()) renderAll(); }, 60000);
})();
