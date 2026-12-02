// 채팅·쪽지를 따로 띄운 창 (화면은 friends.js 그대로, 서버·잠금은 메인 프로세스)
(function () {
  const api = window.api;
  const { EVENT_COLORS, esc, dateKey, applyTheme } = window.M;
  const $ = (s) => document.getElementById(s);
  const FR = window.MallangFriends;
  const qs = new URLSearchParams(location.search);
  const kind = qs.get('kind') === 'note' ? 'note' : 'chat', id = qs.get('id') || '';
  let S = null;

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
      if (p.snap && !p.snap.ok) { window.close(); return; }   // 로그아웃하면 창도 닫음
      if (p.ch) onChange(p.ch);
    });
    const call = async (name, ...args) => { const r = await api.socialCall(name, args); if (r && r.snap) load(r.snap); return r ? r.r : null; };
    const sharesOf = (k, ref) => [...S2.shares.values()].filter((x) => x.out && x.kind === k && x.owner_ref === ref && (x.status === 'pending' || x.status === 'accepted'));
    const names = ['friendRequest', 'friendRespond', 'friendRemove', 'send', 'markRead', 'readOne', 'hide', 'shareCreate', 'shareUpdate', 'shareRespond', 'shareSeen', 'shareEnd', 'admin', 'setAvatar'];
    const eng = { S: S2, init: async () => { await call('init'); return S2; }, poll: () => call('poll'), sharesOf, pushOwned: async () => null };
    for (const n of names) eng[n] = (...a) => call(n, ...a);
    return eng;
  }
  const memoData = (m) => ({ title: m.title || '', text: m.text || '', items: (m.items || []).map((x) => ({ t: x.t, d: !!x.d })), type: m.type || 'text', table: m.type === 'table' ? m.table || null : null });
  let toastT = 0;
  function toast(t) { const el = $('fToast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2400); }
  let res = null;
  function ask(title, desc, yes) {
    $('scTitle').textContent = title; $('scDesc').textContent = desc; $('scYes').textContent = yes;
    $('sConfirm').hidden = false; setTimeout(() => $('scNo').focus(), 30);
    return new Promise((r) => { res = r; });
  }
  const answer = (v) => { $('sConfirm').hidden = true; if (res) { const r = res; res = null; r(v); } };
  $('scNo').addEventListener('click', () => answer(false));
  $('scYes').addEventListener('click', () => answer(true));
  $('sConfirm').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); answer(false); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('sConfirm').hidden && !document.getElementById('fSheet')) window.close(); });

  function look() {
    if (!S) return;
    applyTheme(S.settings);
    document.body.classList.toggle('dark', document.documentElement.classList.contains('dark'));
  }
  // 창 크기를 바꾸면 마지막 말풍선이 입력칸에 가리지 않게
  window.addEventListener('resize', () => { const b = $('rBody'); if (b) b.scrollTop = b.scrollHeight; });
  api.onState((s) => { S = s; look(); });
  api.init().then((s) => {
    S = s; look();
    FR.setup({
      engine: proxyEngine, passivePoll: true, homeView: 'memo', standalone: { kind, id },
      layer: () => document.body,
      view: () => 'win', setView: () => {}, render: () => {},
      toast, ask, esc, dateKey, EVENT_COLORS,
      openEditor: (uid) => { const m = (S.memos || []).find((x) => x.uid === uid); if (m) api.focus(m.id); },
      openDate: (k) => api.socialCall('openDate', [k]),
      repeatName: (r) => (r ? window.M.REPEAT_NAME[r] || r : '안 함'),
      username: () => (S && S.cloud && S.cloud.username) || '',
      idle: () => false,
      showTab: () => {},
      badgeEl: () => null,
      callBot: (b) => api.socialCall('bot', [b]).then((r) => (r ? r.r : null)),
      data: {
        memos: () => (S.memos || []).map((m) => ({ uid: m.uid, title: m.title, mt: m.updated || m.created || 0, data: memoData(m) })),
        memo: (uid) => { const m = (S.memos || []).find((x) => x.uid === uid); return m ? { uid, title: m.title, mt: m.updated || 0, data: memoData(m) } : null; },
        findEvent: (ref) => { for (const [k, list] of Object.entries(S.events || {})) { const i = (list || []).findIndex((e) => e.sid === ref); if (i >= 0) return { k, i, ev: list[i] }; } return null; },
        events: () => { const today = dateKey(new Date()); return Object.keys(S.events || {}).filter((k) => k >= today).sort().slice(0, 60).flatMap((k) => S.events[k].map((ev, i) => ({ k, i, ev }))).slice(0, 40); },
        ensureSid: async (k, i, fresh) => { const r = await api.socialCall('ensureSid', [k, i, !!fresh]); return r ? r.r : null; },
        writeLocal: async (sh, data) => { const r = await api.socialCall('writeLocal', [{ kind: sh.kind, recip_ref: sh.recip_ref || null }, data]); return r ? r.r : null; }
      }
    }).then(() => { if (!document.getElementById('fRoom')) window.close(); });
  });
})();
