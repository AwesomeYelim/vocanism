-- vocanism 웹 매일 알림(웹 푸시): 기기마다 알림 받는 주소(구독) 한 줄 (Supabase SQL Editor 에 붙여 넣고 Run)
-- 기기가 앞으로 7일 치 문구(messages: 한국 날짜 → 문구)를 계산해 push_save 로 올리고,
-- Vercel 예약 작업(app/api/push/tick, vercel.json 의 crons)이 매일 고른 시각(hour, 한국 시간)에 push_due 로 보낼 곳을 받아 보냅니다.
-- 서버는 Supabase 비밀 키 없이 공개 키 + 비밀값(CRON_SECRET)으로 push_due·push_forget 만 부릅니다.
-- 비밀값의 sha256 은 이 파일에 없고, 따로 받은 설정 SQL 의 마지막 줄로 넣습니다.
-- 되돌리기: drop function push_save(jsonb, integer, jsonb, boolean), push_due(text), push_forget(text, text[]); drop table push_subscriptions, push_secret;

create table push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  hour integer not null check (hour between 0 and 23),
  messages jsonb not null default '{}',
  last_sent_on date,
  updated_at timestamptz not null default now()
);

-- 내 기기 줄만 보고 지우기(RLS). 저장은 아래 push_save 로만 합니다
alter table push_subscriptions enable row level security;
create policy "own push" on push_subscriptions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, delete on push_subscriptions to authenticated;

-- 이 기기 주소(sub: 브라우저 PushSubscription.toJSON())를 로그인한 계정 것으로 저장합니다. 저장했으면 true.
-- 같은 기기에서 다른 계정이 쓰던 줄이면 구독 키(p256dh·auth, 그 브라우저만 앎)가 같을 때만 넘겨받습니다.
-- reset: 칩을 눌러 시각을 정했으면 오늘 보냈다는 표시를 지워 새 시각에 또 보냅니다(앱을 열 때 올리는 것은 false)
create function push_save(sub jsonb, hour integer, messages jsonb, reset boolean)
returns boolean
language sql security definer set search_path = ''
as $$
  insert into public.push_subscriptions as p (endpoint, user_id, p256dh, auth, hour, messages)
  values (sub ->> 'endpoint', auth.uid(), sub -> 'keys' ->> 'p256dh', sub -> 'keys' ->> 'auth',
          push_save.hour, push_save.messages)
  on conflict (endpoint) do update
    set user_id = excluded.user_id,
        hour = excluded.hour,
        messages = excluded.messages,
        last_sent_on = case when push_save.reset then null else p.last_sent_on end,
        updated_at = now()
    where p.user_id = excluded.user_id
       or (p.p256dh = excluded.p256dh and p.auth = excluded.auth)
  returning true;
$$;

-- 예약 작업이 보내는 비밀값(CRON_SECRET)의 sha256(hex). 아래 함수만 읽습니다(어느 역할에도 권한을 주지 않음)
create table push_secret (sha256 text not null);
alter table push_secret enable row level security;

-- 지금(한국 시간) 보낼 곳. 시각이 맞고 오늘 아직 안 보낸 줄에 오늘 날짜를 찍고(예약 작업이 두 번 불려도 한 번만)
-- 오늘 문구를 돌려줍니다. 문구가 ''(복습할 게 없는 날)이면 찍기만 하고 돌려주지 않고,
-- 문구가 없으면(7일 넘게 앱을 안 엶) body 가 null 이라 서버가 숫자 없는 문구를 씁니다
create function push_due(secret text)
returns table (endpoint text, p256dh text, auth text, body text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  now_kst timestamp := now() at time zone 'Asia/Seoul';
  today date := now_kst::date;
begin
  if not exists (select 1 from public.push_secret s
                 where s.sha256 = encode(sha256(convert_to(secret, 'UTF8')), 'hex')) then
    raise exception 'forbidden';
  end if;
  return query
    with due as (
      update public.push_subscriptions p
         set last_sent_on = today
       where p.hour = extract(hour from now_kst)
         and (p.last_sent_on is null or p.last_sent_on < today)
      returning p.endpoint, p.p256dh, p.auth, p.messages ->> to_char(today, 'YYYY-MM-DD') as body
    )
    select d.endpoint, d.p256dh, d.auth, d.body from due d where d.body is distinct from '';
end;
$$;

-- 보내 보니 없어진 주소(404·410: 알림을 껐거나 아이콘을 지움)를 지웁니다
create function push_forget(secret text, endpoints text[])
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.push_secret s
                 where s.sha256 = encode(sha256(convert_to(secret, 'UTF8')), 'hex')) then
    raise exception 'forbidden';
  end if;
  delete from public.push_subscriptions p where p.endpoint = any (endpoints);
end;
$$;

-- 저장은 로그인한 사용자만, 보낼 곳 받기·지우기는 서버(공개 키 = anon)만. 서버 쪽은 함수가 비밀값을 확인합니다
revoke execute on function push_save(jsonb, integer, jsonb, boolean) from public, anon;
grant execute on function push_save(jsonb, integer, jsonb, boolean) to authenticated;
revoke execute on function push_due(text), push_forget(text, text[]) from public, authenticated;
grant execute on function push_due(text), push_forget(text, text[]) to anon;
