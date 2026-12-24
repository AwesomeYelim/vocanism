-- vocanism 웹 매일 알림: 시각을 고르지 않고 누구나 같은 시각(한국 9시·19시)에 하루 두 번 받도록 바꿉니다
-- (003_push.sql 을 실행한 프로젝트에서, Supabase SQL Editor 에 붙여 넣고 Run).
-- 기기는 "한국 날짜T시"(예: 2026-12-25T09)별 문구 7일 치를 올리고, 서버는 불린 시각 칸의 문구를 한 번만 보냅니다.
-- 보내는 시각은 Vercel 예약 작업(vercel.json 의 crons)과 앱(mobile/src/review/reminder-text.ts 의 REMINDER_HOURS)이 정합니다.
-- 되돌리기: 아래 세 문장을 실행한 뒤 003_push.sql 의 push_save·push_due 정의와 맨 끝 권한 네 줄을 다시 실행
--   drop function push_save(jsonb, jsonb), push_due(text);
--   alter table push_subscriptions drop column last_sent_slot,
--     add column hour integer not null default 9 check (hour between 0 and 23), add column last_sent_on date;
--   alter table push_subscriptions alter column hour drop default;

begin;

-- 기기마다 고른 시각(hour)과 보낸 날짜(last_sent_on) 대신, 마지막으로 보낸 칸(날짜T시)을 적습니다
alter table push_subscriptions
  drop column hour,
  drop column last_sent_on,
  add column last_sent_slot text;

-- 이 기기 주소(sub: 브라우저 PushSubscription.toJSON())를 로그인한 계정 것으로 저장합니다. 저장했으면 true.
-- 같은 기기에서 다른 계정이 쓰던 줄이면 구독 키(p256dh·auth, 그 브라우저만 앎)가 같을 때만 넘겨받습니다.
-- messages 는 "한국 날짜T시" → 문구(복습할 게 없는 칸은 "")
drop function push_save(jsonb, integer, jsonb, boolean);
create function push_save(sub jsonb, messages jsonb)
returns boolean
language sql security definer set search_path = ''
as $$
  insert into public.push_subscriptions as p (endpoint, user_id, p256dh, auth, messages)
  values (sub ->> 'endpoint', auth.uid(), sub -> 'keys' ->> 'p256dh', sub -> 'keys' ->> 'auth',
          push_save.messages)
  on conflict (endpoint) do update
    set user_id = excluded.user_id,
        messages = excluded.messages,
        updated_at = now()
    where p.user_id = excluded.user_id
       or (p.p256dh = excluded.p256dh and p.auth = excluded.auth)
  returning true;
$$;

-- 지금 칸(한국 시간의 날짜T시)에 보낼 곳. 이 칸에 아직 안 보낸 줄에 칸을 찍고(예약 작업이 두 번 불려도 한 번만)
-- 문구를 돌려줍니다. 문구가 ''(복습할 게 없음)이면 찍기만 하고 돌려주지 않습니다.
-- 이 칸의 문구가 없는 줄은 건너뜁니다(알림 시각이 아닐 때 불린 경우). 다만 올려 둔 문구가 모두 지난 줄
-- (7일 넘게 앱을 안 엶)은 body 를 null 로 돌려줘 서버가 숫자 없는 문구를 씁니다.
-- messages 가 객체가 아닌 줄(push_save 를 직접 불러 배열 같은 값을 올린 경우)은 건너뜁니다
-- (그 한 줄에서 난 오류로 모두의 알림이 멈추지 않게)
create or replace function push_due(secret text)
returns table (endpoint text, p256dh text, auth text, body text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  slot text := to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD"T"HH24');
begin
  if not exists (select 1 from public.push_secret s
                 where s.sha256 = encode(sha256(convert_to(secret, 'UTF8')), 'hex')) then
    raise exception 'forbidden';
  end if;
  return query
    with due as (
      update public.push_subscriptions p
         set last_sent_slot = slot
       where p.last_sent_slot is distinct from slot
         and case when jsonb_typeof(p.messages) = 'object'
                  then p.messages ? slot
                       or not exists (select 1 from jsonb_object_keys(p.messages) as k(key) where k.key > slot)
                  else false end
      returning p.endpoint, p.p256dh, p.auth, p.messages ->> slot as body
    )
    select d.endpoint, d.p256dh, d.auth, d.body from due d where d.body is distinct from '';
end;
$$;

-- 새로 만든 push_save 의 권한(003 과 같게 로그인한 사용자만). push_due 는 바꿔 끼운 것이라 권한이 그대로입니다
revoke execute on function push_save(jsonb, jsonb) from public, anon;
grant execute on function push_save(jsonb, jsonb) to authenticated;

commit;
