// 말랑봇 전용 작은 클라우드 도구 (앱의 cloud-core.js와 같은 잠금 형식) — 서버 함수 안에서만 씀
(function (root) {
  'use strict';
  const CONFIG = { url: 'https://omdyyvqkxxigilxjysbz.supabase.co', key: 'sb_publishable_g41wwhIMN19UchPheU9Vvg_lAHjnZNf', emailDomain: 'mallang.invalid' };
  const subtle = () => globalThis.crypto.subtle;
  const enc = new TextEncoder(), dec = new TextDecoder();
  function toB64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
  function fromB64(str) { const bin = atob(str); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
  const normUser = (u) => String(u || '').trim().toLowerCase();
  const importKey = (raw, extractable) => subtle().importKey('raw', raw, { name: 'AES-GCM' }, !!extractable, ['encrypt', 'decrypt']);
  async function encrypt(key, obj) {
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))));
    const all = new Uint8Array(12 + ct.length); all.set(iv, 0); all.set(ct, 12);
    return 'v1:' + toB64(all);
  }
  async function decrypt(key, str) {
    if (typeof str !== 'string' || !str.startsWith('v1:')) throw new Error('bad_cipher');
    const all = fromB64(str.slice(3));
    return JSON.parse(dec.decode(await subtle().decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, key, all.slice(12))));
  }
  async function call(path, opts) {
    const res = await fetch(CONFIG.url + path, { ...opts, headers: { apikey: CONFIG.key, 'Content-Type': 'application/json', ...(opts && opts.headers) } });
    const text = await res.text();
    let body = null; try { body = text ? JSON.parse(text) : null; } catch (e) { body = text; }
    if (!res.ok) throw new Error(String((body && (body.error_code || body.code || body.error)) || 'http_' + res.status));
    return body;
  }
  async function login(username, secret) {
    const t = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: normUser(username) + '@' + CONFIG.emailDomain, password: secret }) });
    return { access: t.access_token, refresh: t.refresh_token, exp: Date.now() + (Number(t.expires_in) || 3600) * 1000, userId: t.user && t.user.id };
  }
  const rpc = (holder, name, args) => call('/rest/v1/rpc/' + name, { method: 'POST', headers: { Authorization: 'Bearer ' + holder.session.access }, body: JSON.stringify(args || {}) });
  root.MallangCloud = { CONFIG, toB64, fromB64, normUser, importKey, encrypt, decrypt, login, rpc };
})(globalThis);
