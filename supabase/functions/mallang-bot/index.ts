// 말랑봇 (테스트용 가상 친구) — 테스터가 부르면 친구 요청 수락·답장·일정 고치기 등을 해 줌
// 봇도 보통 사용자처럼 로그인해서 같은 엔진(social-core)으로 움직임 → 대화 내용은 봇 열쇠로만 열림
import './bot-core.js';
import './social-core.js';

const C = (globalThis as any).MallangCloud;
const SC = (globalThis as any).MallangSocial;
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const out = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

const pad = (n: number) => String(n).padStart(2, '0');
const kst = () => new Date(Date.now() + 9 * 3600e3);
const REPLIES = ['잘 받았어요! 테스트 잘 되고 있어요', '오 이거 PC랑 폰에서 둘 다 보여요?', '말랑봇이 읽었어요 :)', '네네 확인했어요!'];

// 봇 로그인 정보는 service role만 읽는 표(mallang_bot_cfg)에
async function botCfg() {
  const sr = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const r = await fetch(C.CONFIG.url + '/rest/v1/mallang_bot_cfg?id=eq.1&select=username,secret,key_b64', { headers: { apikey: sr, Authorization: 'Bearer ' + sr } });
  if (!r.ok) return null;
  const rows = await r.json();
  return rows && rows[0] ? rows[0] : null;
}

async function caller(req: Request) {
  const auth = req.headers.get('Authorization') || '';
  const r = await fetch(C.CONFIG.url + '/auth/v1/user', { headers: { apikey: C.CONFIG.key, Authorization: auth } });
  if (!r.ok) return null;
  const u = await r.json();
  return u && u.id ? String(u.id) : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return out({ ok: true });
  try {
    const who = await caller(req);
    if (!who) return out({ error: 'auth' }, 401);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || 'tick');
    const cfg = await botCfg();
    if (!cfg) return out({ error: 'bot_cfg' }, 500);
    const session = await C.login(cfg.username, cfg.secret);
    const key = await C.importKey(C.fromB64(cfg.key_b64), false);
    const holder = { session };
    const E = SC.Engine({ holder, key, me: session.userId });
    await E.init();
    if (!E.S.ready) return out({ error: 'bot_not_ready' }, 500);
    await E.poll();
    const f = E.S.friends.get(who);
    const done: string[] = [];

    if (action === 'req') {
      const r = f ? { error: f.status === 'accepted' ? 'already' : 'pending' } : await E.friendRequest(String(body.username || ''));
      return out({ ok: !!(r && r.ok), r });
    }
    if (f && f.status === 'pending' && !f.mine) { await E.friendRespond(who, true); done.push('accepted_friend'); await E.poll(); }
    const friend = E.S.friends.get(who);
    if (!friend || friend.status !== 'accepted') return out({ ok: true, done, note: 'not_friend' });

    const myShares = () => [...E.S.shares.values()].filter((s: any) => s.out && s.other === who && (s.status === 'pending' || s.status === 'accepted'));
    async function shareEvent() {
      const d = kst(); d.setUTCDate(d.getUTCDate() + 2);
      const data = { date: d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()), t: '14:00', title: '말랑봇과 커피 타임', c: 'b7' };
      const r = await E.shareCreate(who, 'event', 'bot-ev-' + Date.now(), data);
      if (r && r.ok) await E.send(who, 'chat', { x: '일정 하나 함께 보기로 보냈어요!', card: { sid: r.id, kind: 'event', title: data.title } });
      done.push('share_event');
    }
    async function shareMemo() {
      const data = { title: '말랑봇 체크리스트', type: 'check', text: '', items: [{ t: '친구 탭 열어 보기', d: true }, { t: '채팅 보내 보기', d: false }, { t: '일정 함께 보기 해 보기', d: false }], table: null };
      const r = await E.shareCreate(who, 'memo', 'bot-memo-' + Date.now(), data);
      if (r && r.ok) await E.send(who, 'chat', { x: '메모도 함께 보기로 보냈어요', card: { sid: r.id, kind: 'memo', title: data.title } });
      done.push('share_memo');
    }
    async function change() {
      const s: any = myShares().sort((a: any, b: any) => (a.created_at < b.created_at ? 1 : -1))[0];
      if (!s) { await E.send(who, 'chat', { x: '아직 제가 보낸 함께 보기가 없어요. "일정 보내줘"라고 해 보세요!' }); return; }
      const d = { ...s.data };
      if (s.kind === 'event') {
        const [h, m] = String(d.t || '14:00').split(':').map(Number);
        const t = (h * 60 + m + 90) % (24 * 60);
        d.t = pad(Math.floor(t / 60)) + ':' + pad(t % 60);
        d.title = String(d.title || '').replace(/ \(바뀜 \d+\)$/, '') + ' (바뀜 ' + (s.ver + 1) + ')';
      } else if (d.type === 'check') {
        d.items = [...(d.items || []), { t: '바뀐 내용 확인하기 ' + (s.ver + 1), d: false }];
      } else d.text = String(d.text || '') + '\n바뀐 줄 ' + (s.ver + 1);
      await E.shareUpdate(s.id, d, s.owner_ref);
      done.push('change');
    }

    if (action === 'share_event') await shareEvent();
    else if (action === 'share_memo') await shareMemo();
    else if (action === 'change') await change();
    else if (action === 'chat') { await E.send(who, 'chat', { x: '안녕하세요! 말랑봇이에요. "일정 보내줘", "메모 보내줘", "바꿔줘"라고 말해 보세요' }); done.push('chat'); }
    else if (action === 'note') { await E.send(who, 'note', { t: '말랑봇의 쪽지', x: '쪽지 기능 테스트예요.\n답장도 보내 보세요!', att: { kind: 'memo', data: { title: '말랑봇 메모', type: 'text', text: '쪽지에 같이 붙여 보낸 메모예요', items: [], table: null } } }); done.push('note'); }

    // 받은 것 처리 (tick 포함 모든 경우)
    for (const s of [...E.S.shares.values()] as any[]) {
      if (s.out || s.other !== who) continue;
      if (s.status === 'pending') { await E.shareRespond(s.id, true, 'bot-' + s.id.slice(0, 8)); done.push('accepted_share'); }
      else if (s.status === 'accepted' && s.ver > s.seen_ver) { await E.shareSeen(s.id, s.ver); done.push('seen_change'); }
    }
    const unread = ([...E.S.msgs.values()] as any[]).filter((m) => !m.out && m.other === who && !m.read_at && !m.hidden).sort((a, b) => a.id - b.id);
    for (const m of unread) {
      if (m.kind === 'note') {
        await E.readOne(m.id);
        await E.send(who, 'note', { t: 'Re: ' + String((m.data && m.data.t) || '쪽지'), x: '쪽지 잘 받았어요!' + (m.data && m.data.att ? '\n붙여 준 메모도 봤어요.' : '') });
        done.push('reply_note');
      }
    }
    const chats = unread.filter((m) => m.kind === 'chat');
    if (chats.length) {
      await E.markRead(who, 'chat');
      const last = chats[chats.length - 1];
      const x = String((last.data && last.data.x) || '');
      if (/바꿔|수정/.test(x)) { await change(); await E.send(who, 'chat', { x: '방금 바꿨어요! 알림 왔나요?' }); }
      else if (/일정/.test(x)) await shareEvent();
      else if (/메모/.test(x)) await shareMemo();
      else if (last.data && last.data.card) await E.send(who, 'chat', { x: '함께 보기 받았어요! 바꾸면 저한테도 알려져요' });
      else await E.send(who, 'chat', { x: REPLIES[last.id % REPLIES.length] });
      done.push('reply_chat');
    }
    return out({ ok: true, done });
  } catch (e) {
    return out({ error: String((e as Error).message || e) }, 500);
  }
});
