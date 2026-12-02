-- 말랑봇(테스트용 가상 친구) 로그인 정보: 서버 함수(service role)만 읽음 (값은 저장소에 두지 않음)
create table public.mallang_bot_cfg (id int primary key check (id = 1), username text not null, secret text not null, key_b64 text not null);
alter table public.mallang_bot_cfg enable row level security;
revoke all on public.mallang_bot_cfg from anon, authenticated;
