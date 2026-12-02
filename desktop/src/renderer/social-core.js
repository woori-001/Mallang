/*
 * 말랑메모 친구 기능 엔진 (PC 앱과 모바일 웹앱이 같이 씀)
 *
 * 잠금 방식 (친구끼리만 열림)
 *  - 사람마다 ECDH(P-256) 열쇠쌍을 하나 만듭니다.
 *    공개 열쇠는 서버에 그대로, 개인 열쇠는 내 메모 잠금 열쇠로 한 번 더 잠가서 서버에 둡니다(다른 기기에서도 씀).
 *  - 두 사람 사이의 열쇠 = ECDH(내 개인 열쇠, 친구 공개 열쇠) → HKDF → AES-256-GCM.
 *    채팅·쪽지·함께 보는 메모/일정은 이 열쇠로 잠가서 올라가므로, 서버와 관리자는 내용을 볼 수 없습니다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cloud-core'));
  else root.MallangSocial = factory(root.MallangCloud);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  const subtle = () => globalThis.crypto.subtle;
  const enc = new TextEncoder();
  const ECDH = { name: 'ECDH', namedCurve: 'P-256' };

  async function newKeyPair(myKey) {
    const kp = await subtle().generateKey(ECDH, true, ['deriveBits']);
    const pub = C.toB64(new Uint8Array(await subtle().exportKey('raw', kp.publicKey)));
    const pk8 = C.toB64(new Uint8Array(await subtle().exportKey('pkcs8', kp.privateKey)));
    const wrapped = await C.encrypt(myKey, { v: 1, pk: pk8 });
    return { pub, wrapped };
  }
  async function openPriv(myKey, wrapped) {
    const o = await C.decrypt(myKey, wrapped);
    return subtle().importKey('pkcs8', C.fromB64(o.pk), ECDH, false, ['deriveBits']);
  }
  async function pairKey(priv, pubB64, a, b) {
    const pub = await subtle().importKey('raw', C.fromB64(pubB64), ECDH, false, []);
    const bits = await subtle().deriveBits({ name: 'ECDH', public: pub }, priv, 256);
    const hk = await subtle().importKey('raw', bits, 'HKDF', false, ['deriveKey']);
    const salt = enc.encode([a, b].sort().join(':'));
    return subtle().deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('mallang-social/v1') }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  /*
   * 엔진 하나 = 로그인한 사람 하나
   *  opts.holder : { session, onSession }   opts.key : 내 메모 잠금 열쇠   opts.me : 내 user id
   *  opts.onChange(what) : 새 소식이 오면 불림 (what = { friends, msgs, shares })
   */
  function Engine(opts) {
    const S = {
      ok: false, admin: false, open: false, ready: false, error: '',
      friends: new Map(),   // uid → { uid, username, status, mine, pub, bot, blocker }
      msgs: new Map(),      // id → { id, sender, recipient, kind, data, created_at, read_at, hidden, other, out }
      shares: new Map(),    // id → { id, owner, recipient, kind, owner_ref, data, ver, status, seen_ver, recip_ref, other, out }
      since: null
    };
    let priv = null;
    const pk = new Map();   // 친구 uid → 둘 사이 열쇠
    const me = opts.me;
    const rpc = (n, a) => C.rpc(opts.holder, n, a);
    async function keyFor(uid) {
      if (pk.has(uid)) return pk.get(uid);
      const f = S.friends.get(uid);
      if (!f || !f.pub || !priv) throw new Error('no_key');
      const k = await pairKey(priv, f.pub, me, uid);
      pk.set(uid, k);
      return k;
    }
    const seal = async (uid, obj) => C.encrypt(await keyFor(uid), obj);
    const unseal = async (uid, str) => { try { return await C.decrypt(await keyFor(uid), str); } catch (e) { return null; } };

    async function init() {
      const r = await rpc('mallang_social_me');
      S.ok = !!(r && r.ok); S.admin = !!(r && r.admin); S.open = !!(r && r.open);
      S.username = (r && r.username) || ''; S.avatar = (r && r.avatar) || '';
      if (!S.ok) return S;
      let k = r.key;
      if (!k) {
        const nk = await newKeyPair(opts.key);
        const w = await rpc('mallang_social_set_key', { p_pub: nk.pub, p_wrapped: nk.wrapped });
        if (w && w.ok) k = nk;
        else { const r2 = await rpc('mallang_social_me'); k = r2 && r2.key; }   // 다른 기기가 먼저 만들었으면 그걸 씀
      }
      if (!k) { S.error = 'key'; return S; }
      try { priv = await openPriv(opts.key, k.wrapped); } catch (e) { S.error = 'key'; return S; }
      S.ready = true;
      return S;
    }

    let polling = null;
    async function poll() {
      if (!S.ready) return null;
      if (polling) return polling;
      polling = (async () => {
        const since = S.since ? new Date(Date.parse(S.since) - 3000).toISOString() : null;
        const r = await rpc('mallang_social_poll', { p_since: since });
        if (!r || !r.ok) return null;
        const ch = { friends: false, msgs: [], shares: [] };
        const nf = new Map();
        for (const f of r.friends || []) {
          const old = S.friends.get(f.uid);
          if (old && old.pub !== f.pub) pk.delete(f.uid);
          nf.set(f.uid, f);
          if (!old || old.status !== f.status || old.pub !== f.pub || old.avatar !== f.avatar) ch.friends = true;
        }
        if (nf.size !== S.friends.size) ch.friends = true;
        S.friends = nf;
        for (const m of r.msgs || []) {
          const other = m.sender === me ? m.recipient : m.sender;
          const old = S.msgs.get(m.id);
          const data = old && old.body === m.body ? old.data : await unseal(other, m.body);
          const row = { ...m, data, other, out: m.sender === me };
          if (!old || old.updated_at !== m.updated_at) ch.msgs.push(row);
          S.msgs.set(m.id, row);
        }
        for (const s of r.shares || []) {
          const other = s.owner === me ? s.recipient : s.owner;
          const old = S.shares.get(s.id);
          const data = old && old.body === s.body ? old.data : await unseal(other, s.body);
          const row = { ...s, data, other, out: s.owner === me };
          if (!old || old.updated_at !== s.updated_at) ch.shares.push(row);
          S.shares.set(s.id, row);
        }
        S.since = r.now;
        if (opts.onChange && (ch.friends || ch.msgs.length || ch.shares.length)) opts.onChange(ch);
        return ch;
      })();
      try { return await polling; } finally { polling = null; }
    }

    // ── 친구 ──
    const friendRequest = (username) => rpc('mallang_friend_request', { p_username: C.normUser(username) });
    const friendRespond = (uid, yes) => rpc('mallang_friend_respond', { p_other: uid, p_accept: !!yes });
    const friendRemove = (uid, block) => rpc('mallang_friend_remove', { p_other: uid, p_block: !!block });

    // ── 채팅·쪽지 ── data: 채팅 { x, card? } / 쪽지 { t, x, att? }
    async function send(uid, kind, data) {
      let body;
      try { body = await seal(uid, data); } catch (e) { return { error: 'not_friend' }; }
      const r = await rpc('mallang_msg_send', { p_to: uid, p_kind: kind, p_body: body });
      if (r && r.ok) {
        const now = new Date().toISOString();
        S.msgs.set(r.id, { id: r.id, sender: me, recipient: uid, kind, body, data, created_at: now, updated_at: now, read_at: null, hidden: false, other: uid, out: true });
      }
      return r;
    }
    async function markRead(uid, kind) {
      let upto = 0;
      for (const m of S.msgs.values()) if (m.other === uid && !m.out && m.kind === kind && !m.read_at && m.id > upto) upto = m.id;
      if (!upto) return null;
      for (const m of S.msgs.values()) if (m.other === uid && !m.out && m.kind === kind && !m.read_at && m.id <= upto) m.read_at = new Date().toISOString();
      return rpc('mallang_msg_read', { p_from: uid, p_kind: kind, p_upto: upto });
    }
    async function readOne(id) { const m = S.msgs.get(id); if (!m || m.out || m.read_at) return null; m.read_at = new Date().toISOString(); return rpc('mallang_msg_read_one', { p_id: id }); }
    async function hide(id) { const m = S.msgs.get(id); if (m) m.hidden = true; return rpc('mallang_msg_hide', { p_id: id }); }

    // ── 함께 보기 ── data: 메모 내용 / 일정 { date, t, title, c, r?, x? }
    async function shareCreate(uid, kind, ref, data) {
      let body;
      try { body = await seal(uid, data); } catch (e) { return { error: 'not_friend' }; }
      const r = await rpc('mallang_share_create', { p_to: uid, p_kind: kind, p_ref: ref, p_body: body });
      if (r && r.ok && r.existing) { const o = S.shares.get(r.id); if (!o || JSON.stringify(o.data) !== JSON.stringify(data)) await rpc('mallang_share_update', { p_id: r.id, p_body: body, p_ref: ref }); }
      return r;
    }
    async function shareUpdate(id, data, ref) {
      const s = S.shares.get(id);
      if (!s) return null;
      let body;
      try { body = await seal(s.other, data); } catch (e) { return { error: 'not_friend' }; }
      const r = await rpc('mallang_share_update', { p_id: id, p_body: body, p_ref: ref || null });
      if (r && r.ok) { s.data = data; s.body = body; s.ver = r.ver; }
      return r;
    }
    const shareRespond = (id, yes, ref) => rpc('mallang_share_respond', { p_id: id, p_accept: !!yes, p_ref: ref || null }).then((r) => {
      const s = S.shares.get(id); if (r && r.ok && s) { s.status = yes ? 'accepted' : 'declined'; s.recip_ref = ref || null; if (yes) s.seen_ver = s.ver; }
      return r;
    });
    const shareSeen = (id, ver, ref) => rpc('mallang_share_seen', { p_id: id, p_ver: ver, p_ref: ref || null }).then((r) => {
      const s = S.shares.get(id); if (r && r.ok && s) { s.seen_ver = Math.max(s.seen_ver, ver); if (ref) s.recip_ref = ref; }
      return r;
    });
    const shareEnd = (id) => rpc('mallang_share_end', { p_id: id }).then((r) => { const s = S.shares.get(id); if (r && r.ok && s) s.status = 'ended'; return r; });

    // 내가 보낸 함께 보기 중 이 항목(ref) 것들 — 고치면 다 같이 올림
    function sharesOf(kind, ref) {
      const out = [];
      for (const s of S.shares.values()) if (s.out && s.kind === kind && s.owner_ref === ref && (s.status === 'pending' || s.status === 'accepted')) out.push(s);
      return out;
    }
    async function pushOwned(kind, ref, data) {
      const js = JSON.stringify(data);
      for (const s of sharesOf(kind, ref)) if (JSON.stringify(s.data) !== js) await shareUpdate(s.id, data, ref);
    }
    const setAvatar = (av) => rpc('mallang_social_set_avatar', { p_avatar: av || null }).then((r) => { if (r && r.ok) S.avatar = av || ''; return r; });
    const admin = (action, username) => rpc('mallang_social_admin', { p_action: action, p_username: username || null });

    return { S, init, poll, friendRequest, friendRespond, friendRemove, send, markRead, readOne, hide, shareCreate, shareUpdate, shareRespond, shareSeen, shareEnd, sharesOf, pushOwned, admin, setAvatar };
  }

  const ERR = {
    not_enabled: '아직 친구 기능을 쓸 수 없는 계정이에요', not_found: '그 아이디를 찾을 수 없어요', self: '나 자신은 친구로 추가할 수 없어요',
    already: '이미 친구예요', pending: '이미 친구 요청을 보냈어요', you_blocked: '차단한 아이디예요. 친구 탭에서 차단을 풀어 주세요',
    too_many: '오늘은 친구 요청을 너무 많이 보냈어요', not_friend: '친구 사이에서만 보낼 수 있어요', too_fast: '잠시 후 다시 보내 주세요'
  };
  const errText = (r) => (r && r.error && ERR[r.error]) || '잠시 후 다시 해 주세요';
  return { Engine, errText };
});
