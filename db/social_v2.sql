-- 쪽지 하나만 읽음 표시
create or replace function public.mallang_msg_read_one(p_id bigint) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  update mallang_msgs set read_at = now() where id = p_id and recipient = me and read_at is null;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.mallang_msg_read_one(bigint) from public, anon;
grant execute on function public.mallang_msg_read_one(bigint) to authenticated;
