-- 친구에게 보이는 프로필 사진 (말랑이·이모지·글자) — 내용 아님, 잠그지 않음
alter table public.mallang_keys add column if not exists avatar text check (avatar is null or length(avatar) <= 40);
create or replace function public.mallang_social_set_avatar(p_avatar text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not mallang_social_ok(me) then return jsonb_build_object('error', 'not_enabled'); end if;
  if p_avatar is not null and p_avatar !~ '^(m:[a-z]{1,12}|e:.{1,8})$' then return jsonb_build_object('error', 'bad'); end if;
  update mallang_keys set avatar = nullif(p_avatar, '') where user_id = me;
  return jsonb_build_object('ok', found);
end $$;
revoke all on function public.mallang_social_set_avatar(text) from public, anon;
grant execute on function public.mallang_social_set_avatar(text) to authenticated;
-- social_me: username·avatar 추가 / social_poll: 친구 avatar 추가 (나머지는 v1과 같음)
create or replace function public.mallang_social_me() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  return jsonb_build_object('ok', mallang_social_ok(me), 'admin', exists (select 1 from mallang_admins where user_id = me),
    'open', (select open from mallang_social_cfg where id = 1),
    'username', (select username from mallang_profiles where user_id = me),
    'avatar', (select avatar from mallang_keys where user_id = me),
    'key', (select jsonb_build_object('pub', pub, 'wrapped', wrapped) from mallang_keys where user_id = me));
end $$;

create or replace function public.mallang_social_poll(p_since timestamptz) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); s timestamptz := coalesce(p_since, 'epoch');
begin
  if not mallang_social_ok(me) then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'now', clock_timestamp(),
    'friends', coalesce((select jsonb_agg(jsonb_build_object('uid', o.uid, 'username', p.username, 'status', f.status, 'mine', f.requester = me,
        'blocker', f.blocker = me, 'pub', k.pub, 'avatar', k.avatar, 'bot', coalesce(t.is_bot, false), 'at', f.updated_at))
      from mallang_friends f cross join lateral (select case when f.lo = me then f.hi else f.lo end as uid) o
      join mallang_profiles p on p.user_id = o.uid left join mallang_keys k on k.user_id = o.uid left join mallang_testers t on t.user_id = o.uid
      where (f.lo = me or f.hi = me) and not (f.status = 'blocked' and f.blocker <> me)), '[]'::jsonb),
    'msgs', coalesce((select jsonb_agg(m order by m.id) from (select id, sender, recipient, kind, body, created_at, read_at, updated_at,
        (sender = me and hide_s) or (recipient = me and hide_r) as hidden
      from mallang_msgs where (sender = me or recipient = me) and updated_at > s order by updated_at limit 800) m), '[]'::jsonb),
    'shares', coalesce((select jsonb_agg(x) from (select id, owner, recipient, kind, owner_ref, body, ver, status, seen_ver, recip_ref, created_at, updated_at
      from mallang_shares where (owner = me or recipient = me) and updated_at > s order by updated_at limit 800) x), '[]'::jsonb));
end $$;

