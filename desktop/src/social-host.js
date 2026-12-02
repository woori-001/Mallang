// PC 앱 친구 기능 (메인 프로세스): 서버와 주고받기·잠금은 여기서, 화면은 목록바(friends.js)가 그림
const Social = require('./social-core');

module.exports = function SocialHost(o) {
  // o: { holder, getKey, store, sendToUi(ch, payload), uiOpen(), notify(title, body), createMemo(data) → uid, touchMemo(m), markEvent(k), save(), broadcast(), sanitizeEvent(ev) }
  let E = null, forUid = null, timer = 0, mode = 'idle', stopped = true;
  const EVENT_KEYS = /^\d{4}-\d{2}-\d{2}$/;
  const newSid = () => 'e' + require('crypto').randomUUID().replace(/-/g, '').slice(0, 14);
  const started = Date.now();

  function snap() {
    if (!E) return { ok: false, ready: false };
    const strip = (x) => { const { body, ...rest } = x; return rest; };
    return { ok: E.S.ok, ready: E.S.ready, admin: E.S.admin, open: E.S.open, me: forUid, username: E.S.username || '', avatar: E.S.avatar || '',
      friends: [...E.S.friends.values()], msgs: [...E.S.msgs.values()].map(strip), shares: [...E.S.shares.values()].map(strip) };
  }
  async function start() {
    const h = o.holder();
    if (!h.session || !o.getKey()) { stop(); return; }
    if (forUid === h.session.userId && E) return;
    stop();
    forUid = h.session.userId; stopped = false;
    const eng = Social.Engine({ holder: h, key: o.getKey(), me: forUid, onChange });
    try { await eng.init(); } catch (e) { forUid = null; return; }
    if (stopped || forUid !== h.session.userId) return;
    if (!eng.S.ok || !eng.S.ready) { E = eng; o.sendToUi('social', { snap: snap() }); return; }
    E = eng;
    loop(true);
  }
  function stop() { stopped = true; clearTimeout(timer); E = null; forUid = null; o.sendToUi('social', { snap: { ok: false, ready: false } }); }
  async function loop(first) {
    clearTimeout(timer);
    if (stopped || !E || !E.S.ready) return;
    try { await E.poll(); } catch (e) { /* 다음에 */ }
    if (first) o.sendToUi('social', { snap: snap() });
    const ms = 15000;   // 친구 화면을 보고 있을 땐 목록바가 더 자주 부름
    timer = setTimeout(() => loop(false), ms);
  }
  function setMode(m) { const prev = mode; mode = ['room', 'open'].includes(m) ? m : 'idle'; if (mode !== prev && mode !== 'idle') loop(false); }

  const seen = new Set();
  const who = (uid) => { const f = E && E.S.friends.get(uid); return !f ? '친구' : f.bot ? '말랑봇' : f.username; };
  function onChange(ch) {
    // 바탕화면 알림: 앱을 안 보고 있을 때만
    if (!o.uiOpen()) {
      for (const m of ch.msgs) {
        if (m.out || m.read_at || m.hidden || Date.parse(m.created_at) < started || seen.has('m' + m.id)) continue;
        seen.add('m' + m.id);
        o.notify(m.kind === 'note' ? who(m.other) + '님의 쪽지' : who(m.other), m.data ? (m.kind === 'note' ? m.data.t || '새 쪽지' : m.data.card ? '함께 보기를 보냈어요' : String(m.data.x || '')).slice(0, 80) : '새 메시지');
      }
      for (const s of ch.shares) {
        if (s.out || !s.data) continue;
        if (s.status === 'pending' && !seen.has('s' + s.id) && Date.parse(s.created_at) > started) { seen.add('s' + s.id); o.notify('함께 보기', who(s.other) + '님이 ' + (s.kind === 'memo' ? '메모' : '일정') + '를 함께 보자고 해요'); }
        if (s.status === 'accepted' && s.ver > s.seen_ver && !seen.has('c' + s.id + ':' + s.ver)) { seen.add('c' + s.id + ':' + s.ver); o.notify('바뀌었어요', who(s.other) + '님이 함께 보는 ' + (s.kind === 'memo' ? '메모' : '일정') + '를 고쳤어요'); }
      }
    }
    const strip = (x) => { const { body, ...rest } = x; return rest; };
    o.sendToUi('social', { snap: snap(), ch: { friends: ch.friends, msgs: ch.msgs.map(strip), shares: ch.shares.map(strip) } });
  }

  // ── 내 메모·일정에 쓰기 (받기·적용) ──
  const memoData = (m) => ({ title: m.title || '', text: m.text || '', items: (m.items || []).map((x) => ({ t: x.t, d: !!x.d })), type: m.type || 'text', table: m.type === 'table' ? m.table || null : null });
  function findEvent(ref) {
    for (const [k, list] of Object.entries(o.store().events)) { const i = (list || []).findIndex((e) => e.sid === ref); if (i >= 0) return { k, i, ev: list[i] }; }
    return null;
  }
  function writeLocal(s, data) {
    if (!s || !data || typeof data !== 'object') return null;
    if (s.kind === 'memo') {
      const m = s.recip_ref && o.store().memos.find((x) => x.uid === s.recip_ref);
      if (!m) return o.createMemo(data);
      Object.assign(m, { title: String(data.title || '').slice(0, 200), text: String(data.text || '').slice(0, 200000), items: Array.isArray(data.items) ? data.items.slice(0, 500).map((x) => ({ t: String((x && x.t) || ''), d: !!(x && x.d) })) : [], type: ['text', 'check', 'table'].includes(data.type) ? data.type : 'text', table: data.type === 'table' ? data.table : null });
      m.updated = Date.now();
      o.touchMemo(m); o.save(); o.broadcast();
      return m.uid;
    }
    const ref = (typeof s.recip_ref === 'string' && s.recip_ref) || newSid();
    const f = findEvent(ref);
    if (f) { o.store().events[f.k].splice(f.i, 1); if (!o.store().events[f.k].length) delete o.store().events[f.k]; o.markEvent(f.k); }
    const ev = o.sanitizeEvent({ t: data.t, title: data.title, c: data.c, r: data.r, sid: ref });
    const k = EVENT_KEYS.test(data.date || '') ? data.date : new Date().toISOString().slice(0, 10);
    (o.store().events[k] = o.store().events[k] || []).push(ev);
    o.markEvent(k); o.save(); o.broadcast();
    return ref;
  }
  function ensureSid(k, i, fresh) {
    const ev = (o.store().events[k] || [])[i];
    if (!ev) return null;
    if (!ev.sid || fresh) { ev.sid = newSid(); o.markEvent(k); o.save(); o.broadcast(); }
    return ev.sid;
  }

  // ── 내가 고치면 친구에게 (조금 모았다가) ──
  const pend = new Map();
  const later = (key, fn) => { clearTimeout(pend.get(key)); pend.set(key, setTimeout(() => { pend.delete(key); fn(); }, 1500)); };
  function memoChanged(m) {
    if (!E || !E.S.ready || !m || !E.sharesOf('memo', m.uid).length) return;
    later('m' + m.uid, () => E.pushOwned('memo', m.uid, memoData(m)).catch(() => {}));
  }
  function eventsChanged() {
    if (!E || !E.S.ready) return;
    later('ev', async () => {
      for (const s of [...E.S.shares.values()]) {
        if (!s.out || s.kind !== 'event' || !(s.status === 'pending' || s.status === 'accepted')) continue;
        const f = findEvent(s.owner_ref);
        if (!f) { await E.shareEnd(s.id).catch(() => {}); continue; }
        const d = { date: f.k, t: f.ev.t || '', title: f.ev.title || '', c: f.ev.c || 'lav' }; if (f.ev.r) d.r = f.ev.r;
        await E.pushOwned('event', s.owner_ref, d).catch(() => {});
      }
      o.sendToUi('social', { snap: snap() });
    });
  }

  // ── 목록바에서 부르는 것 ──
  const CALLS = ['poll', 'friendRequest', 'friendRespond', 'friendRemove', 'send', 'markRead', 'readOne', 'hide', 'shareCreate', 'shareUpdate', 'shareRespond', 'shareSeen', 'shareEnd', 'admin', 'setAvatar'];
  async function call(name, args) {
    args = Array.isArray(args) ? args : [];
    if (name === 'init') { await start(); return { r: null, snap: snap() }; }
    if (name === 'mode') { setMode(args[0]); return { r: null }; }
    if (!E || !E.S.ready) return { r: { error: 'not_enabled' }, snap: snap() };
    let r = null;
    if (name === 'writeLocal') r = writeLocal(args[0], args[1]);
    else if (name === 'ensureSid') r = ensureSid(args[0], args[1], !!args[2]);
    else if (CALLS.includes(name)) r = await E[name](...args);
    else r = { error: 'bad_call' };
    return { r, snap: snap() };
  }
  return { start, stop, call, memoChanged, eventsChanged, snap, isOn: () => !!(E && E.S.ready) };
};
