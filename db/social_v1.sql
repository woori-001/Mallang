-- 말랑메모 친구 기능 (새 테이블만, 기존 테이블은 건드리지 않음)
create table public.mallang_social_cfg (id int primary key default 1 check (id = 1), open boolean not null default false);
insert into public.mallang_social_cfg (id, open) values (1, false);
create table public.mallang_testers (user_id uuid primary key references auth.users(id) on delete cascade, is_bot boolean not null default false, note text, created_at timestamptz not null default now());
create table public.mallang_keys (user_id uuid primary key references auth.users(id) on delete cascade, pub text not null check (length(pub) < 400), wrapped text not null check (length(wrapped) < 2000), updated_at timestamptz not null default now());
create table public.mallang_friends (
  lo uuid not null references auth.users(id) on delete cascade, hi uuid not null references auth.users(id) on delete cascade,
  requester uuid not null, status text not null check (status in ('pending','accepted','blocked')), blocker uuid,
  created_at timestamptz not null default now(), updated_at timestamptz not null default clock_timestamp(),
  primary key (lo, hi), check (lo < hi));
create index mallang_friends_hi_idx on public.mallang_friends (hi);
create table public.mallang_msgs (
  id bigint generated always as identity primary key,
  sender uuid not null references auth.users(id) on delete cascade, recipient uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('chat','note')), body text not null check (length(body) < 60000),
  created_at timestamptz not null default clock_timestamp(), read_at timestamptz, hide_s boolean not null default false, hide_r boolean not null default false,
  updated_at timestamptz not null default clock_timestamp());
create index mallang_msgs_sender_idx on public.mallang_msgs (sender, updated_at);
create index mallang_msgs_recipient_idx on public.mallang_msgs (recipient, updated_at);
create table public.mallang_shares (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade, recipient uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('memo','event')), owner_ref text not null check (length(owner_ref) < 100),
  body text not null check (length(body) < 400000), ver int not null default 1,
  status text not null default 'pending' check (status in ('pending','accepted','declined','ended')),
  seen_ver int not null default 0, recip_ref text check (length(recip_ref) < 100),
  created_at timestamptz not null default now(), updated_at timestamptz not null default clock_timestamp());
create index mallang_shares_owner_idx on public.mallang_shares (owner, updated_at);
create index mallang_shares_recipient_idx on public.mallang_shares (recipient, updated_at);

alter table public.mallang_social_cfg enable row level security;
alter table public.mallang_testers enable row level security;
alter table public.mallang_keys enable row level security;
alter table public.mallang_friends enable row level security;
alter table public.mallang_msgs enable row level security;
alter table public.mallang_shares enable row level security;
revoke all on public.mallang_social_cfg, public.mallang_testers, public.mallang_keys, public.mallang_friends, public.mallang_msgs, public.mallang_shares from anon, authenticated;
-- 읽기는 RPC(mallang_social_poll)로만, 쓰기도 RPC로만 → 표 직접 접근은 막음 (RLS 켜고 권한 없음)

-- 친구 기능을 쓸 수 있는 사람: 테스터(관리자가 지정) 또는 공개 스위치가 켜졌을 때
create or replace function public.mallang_social_ok(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select p is not null and ((select open from mallang_social_cfg where id = 1) or exists (select 1 from mallang_testers where user_id = p));
$$;
create or replace function public.mallang_pair_ok(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from mallang_friends where lo = least(a, b) and hi = greatest(a, b) and status = 'accepted');
$$;
create or replace function public.mallang_touch_upd() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
create trigger mallang_friends_upd before update on public.mallang_friends for each row execute function public.mallang_touch_upd();
create trigger mallang_msgs_upd before update on public.mallang_msgs for each row execute function public.mallang_touch_upd();
create trigger mallang_shares_upd before update on public.mallang_shares for each row execute function public.mallang_touch_upd();

create or replace function public.mallang_social_me() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  return jsonb_build_object('ok', mallang_social_ok(me), 'admin', exists (select 1 from mallang_admins where user_id = me),
    'open', (select open from mallang_social_cfg where id = 1),
    'key', (select jsonb_build_object('pub', pub, 'wrapped', wrapped) from mallang_keys where user_id = me));
end $$;

create or replace function public.mallang_social_set_key(p_pub text, p_wrapped text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not mallang_social_ok(me) then return jsonb_build_object('error', 'not_enabled'); end if;
  if exists (select 1 from mallang_keys where user_id = me) then return jsonb_build_object('error', 'exists'); end if;   -- 한 번 만들면 바꾸지 않음 (다른 기기와 어긋나지 않게)
  insert into mallang_keys (user_id, pub, wrapped) values (me, p_pub, p_wrapped);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.mallang_friend_request(p_username text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); other uuid; r mallang_friends;
begin
  if not mallang_social_ok(me) then return jsonb_build_object('error', 'not_enabled'); end if;
  select user_id into other from mallang_profiles where username = lower(trim(p_username));
  if other is null or not mallang_social_ok(other) then return jsonb_build_object('error', 'not_found'); end if;
  if other = me then return jsonb_build_object('error', 'self'); end if;
  select * into r from mallang_friends where lo = least(me, other) and hi = greatest(me, other);
  if found then
    if r.status = 'accepted' then return jsonb_build_object('error', 'already'); end if;
    if r.status = 'blocked' then return jsonb_build_object('error', case when r.blocker = me then 'you_blocked' else 'not_found' end); end if;
    if r.requester = me then return jsonb_build_object('error', 'pending'); end if;
    update mallang_friends set status = 'accepted' where lo = r.lo and hi = r.hi;   -- 상대가 먼저 보냈으면 바로 친구
    return jsonb_build_object('ok', true, 'accepted', true);
  end if;
  if (select count(*) from mallang_friends where requester = me and status = 'pending' and created_at > now() - interval '1 day') >= 30 then
    return jsonb_build_object('error', 'too_many'); end if;
  insert into mallang_friends (lo, hi, requester, status) values (least(me, other), greatest(me, other), me, 'pending');
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.mallang_friend_respond(p_other uuid, p_accept boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not mallang_social_ok(me) then return jsonb_build_object('error', 'not_enabled'); end if;
  if p_accept then
    update mallang_friends set status = 'accepted' where lo = least(me, p_other) and hi = greatest(me, p_other) and status = 'pending' and requester <> me;
  else
    delete from mallang_friends where lo = least(me, p_other) and hi = greatest(me, p_other) and status = 'pending';
  end if;
  return jsonb_build_object('ok', found);
end $$;

-- 친구 끊기: 함께 보던 것도 끝냄 (각자 가진 사본은 남음)
create or replace function public.mallang_friend_remove(p_other uuid, p_block boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not mallang_social_ok(me) then return jsonb_build_object('error', 'not_enabled'); end if;
  if p_block then
    insert into mallang_friends (lo, hi, requester, status, blocker) values (least(me, p_other), greatest(me, p_other), me, 'blocked', me)
      on conflict (lo, hi) do update set status = 'blocked', blocker = me;
  else
    delete from mallang_friends where lo = least(me, p_other) and hi = greatest(me, p_other) and (status <> 'blocked' or blocker = me);
  end if;
  update mallang_shares set status = 'ended' where status in ('pending','accepted') and ((owner = me and recipient = p_other) or (owner = p_other and recipient = me));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.mallang_msg_send(p_to uuid, p_kind text, p_body text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); nid bigint;
begin
  if not mallang_social_ok(me) then return jsonb_build_object('error', 'not_enabled'); end if;
  if not mallang_pair_ok(me, p_to) then return jsonb_build_object('error', 'not_friend'); end if;
  if (select count(*) from mallang_msgs where sender = me and created_at > now() - interval '1 minute') >= 60 then return jsonb_build_object('error', 'too_fast'); end if;
  insert into mallang_msgs (sender, recipient, kind, body) values (me, p_to, p_kind, p_body) returning id into nid;
  return jsonb_build_object('ok', true, 'id', nid);
end $$;

create or replace function public.mallang_msg_read(p_from uuid, p_kind text, p_upto bigint) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  update mallang_msgs set read_at = now() where recipient = me and sender = p_from and kind = p_kind and read_at is null and id <= p_upto;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.mallang_msg_hide(p_id bigint) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  update mallang_msgs set hide_s = hide_s or sender = me, hide_r = hide_r or recipient = me where id = p_id and (sender = me or recipient = me);
  return jsonb_build_object('ok', found);
end $$;

create or replace function public.mallang_share_create(p_to uuid, p_kind text, p_ref text, p_body text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); sid uuid;
begin
  if not mallang_social_ok(me) then return jsonb_build_object('error', 'not_enabled'); end if;
  if not mallang_pair_ok(me, p_to) then return jsonb_build_object('error', 'not_friend'); end if;
  select id into sid from mallang_shares where owner = me and recipient = p_to and owner_ref = p_ref and kind = p_kind and status in ('pending','accepted');
  if sid is not null then return jsonb_build_object('ok', true, 'id', sid, 'existing', true); end if;
  insert into mallang_shares (owner, recipient, kind, owner_ref, body) values (me, p_to, p_kind, p_ref, p_body) returning id into sid;
  return jsonb_build_object('ok', true, 'id', sid);
end $$;

-- 보낸 사람이 고침 → 판이 하나 올라감 (받은 사람에게 '바뀌었어요')
create or replace function public.mallang_share_update(p_id uuid, p_body text, p_ref text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); v int;
begin
  update mallang_shares set body = p_body, ver = ver + 1, owner_ref = coalesce(p_ref, owner_ref)
    where id = p_id and owner = me and status in ('pending','accepted') returning ver into v;
  if v is null then return jsonb_build_object('error', 'not_found'); end if;
  return jsonb_build_object('ok', true, 'ver', v);
end $$;

create or replace function public.mallang_share_respond(p_id uuid, p_accept boolean, p_ref text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  update mallang_shares set status = case when p_accept then 'accepted' else 'declined' end, recip_ref = p_ref, seen_ver = case when p_accept then ver else seen_ver end
    where id = p_id and recipient = me and status = 'pending';
  return jsonb_build_object('ok', found);
end $$;

create or replace function public.mallang_share_seen(p_id uuid, p_ver int, p_ref text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  update mallang_shares set seen_ver = greatest(seen_ver, least(p_ver, ver)), recip_ref = coalesce(p_ref, recip_ref) where id = p_id and recipient = me;
  return jsonb_build_object('ok', found);
end $$;

create or replace function public.mallang_share_end(p_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  update mallang_shares set status = 'ended' where id = p_id and (owner = me or recipient = me) and status in ('pending','accepted');
  return jsonb_build_object('ok', found);
end $$;

-- 한 번에 새 소식 가져오기 (p_since 이후 바뀐 것)
create or replace function public.mallang_social_poll(p_since timestamptz) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); s timestamptz := coalesce(p_since, 'epoch');
begin
  if not mallang_social_ok(me) then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'now', clock_timestamp(),
    'friends', coalesce((select jsonb_agg(jsonb_build_object('uid', o.uid, 'username', p.username, 'status', f.status, 'mine', f.requester = me,
        'blocker', f.blocker = me, 'pub', k.pub, 'bot', coalesce(t.is_bot, false), 'at', f.updated_at))
      from mallang_friends f cross join lateral (select case when f.lo = me then f.hi else f.lo end as uid) o
      join mallang_profiles p on p.user_id = o.uid left join mallang_keys k on k.user_id = o.uid left join mallang_testers t on t.user_id = o.uid
      where (f.lo = me or f.hi = me) and not (f.status = 'blocked' and f.blocker <> me)), '[]'::jsonb),
    'msgs', coalesce((select jsonb_agg(m order by m.id) from (select id, sender, recipient, kind, body, created_at, read_at, updated_at,
        (sender = me and hide_s) or (recipient = me and hide_r) as hidden
      from mallang_msgs where (sender = me or recipient = me) and updated_at > s order by updated_at limit 800) m), '[]'::jsonb),
    'shares', coalesce((select jsonb_agg(x) from (select id, owner, recipient, kind, owner_ref, body, ver, status, seen_ver, recip_ref, created_at, updated_at
      from mallang_shares where (owner = me or recipient = me) and updated_at > s order by updated_at limit 800) x), '[]'::jsonb));
end $$;

-- 관리자: 테스터 지정·공개 스위치·테스트 기록 지우기
create or replace function public.mallang_social_admin(p_action text, p_username text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); u uuid;
begin
  if not exists (select 1 from mallang_admins where user_id = me) then return jsonb_build_object('error', 'not_admin'); end if;
  if p_action = 'list' then
    return jsonb_build_object('ok', true, 'open', (select open from mallang_social_cfg where id = 1),
      'testers', coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'bot', t.is_bot)) from mallang_testers t join mallang_profiles p on p.user_id = t.user_id), '[]'::jsonb));
  end if;
  if p_action in ('open', 'close') then update mallang_social_cfg set open = (p_action = 'open') where id = 1; return jsonb_build_object('ok', true); end if;
  select user_id into u from mallang_profiles where username = lower(trim(p_username));
  if p_action = 'add' then
    if u is null then return jsonb_build_object('error', 'not_found'); end if;
    insert into mallang_testers (user_id) values (u) on conflict do nothing; return jsonb_build_object('ok', true);
  elsif p_action = 'remove' then
    delete from mallang_testers where user_id = u; return jsonb_build_object('ok', true);
  elsif p_action = 'wipe_bots' then
    -- 가상 친구(봇)와 주고받은 기록만 지움
    delete from mallang_msgs m using mallang_testers t where t.is_bot and (m.sender = t.user_id or m.recipient = t.user_id);
    delete from mallang_shares s using mallang_testers t where t.is_bot and (s.owner = t.user_id or s.recipient = t.user_id);
    delete from mallang_friends f using mallang_testers t where t.is_bot and (f.lo = t.user_id or f.hi = t.user_id);
    return jsonb_build_object('ok', true);
  end if;
  return jsonb_build_object('error', 'bad_action');
end $$;

do $$ declare f text; begin
  foreach f in array array['mallang_social_ok(uuid)','mallang_pair_ok(uuid,uuid)','mallang_touch_upd()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['mallang_social_me()','mallang_social_set_key(text,text)','mallang_friend_request(text)','mallang_friend_respond(uuid,boolean)',
    'mallang_friend_remove(uuid,boolean)','mallang_msg_send(uuid,text,text)','mallang_msg_read(uuid,text,bigint)','mallang_msg_hide(bigint)',
    'mallang_share_create(uuid,text,text,text)','mallang_share_update(uuid,text,text)','mallang_share_respond(uuid,boolean,text)',
    'mallang_share_seen(uuid,integer,text)','mallang_share_end(uuid)','mallang_social_poll(timestamptz)','mallang_social_admin(text,text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
