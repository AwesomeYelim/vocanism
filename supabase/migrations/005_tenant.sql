-- vocanism: 사용자마다 자료를 더 단단히 나누기 (Supabase SQL Editor 에서 Run)
-- 앱은 계정을 바꿔도 단어가 섞이지 않게 했고(mobile/src/sync), 여기서는 앱을 거치지 않고 서버에 바로 보내는 요청까지 막습니다.
-- 지금 있는 줄은 바뀌지 않습니다. 되돌리는 SQL 은 맨 아래에 있습니다.

begin;

-- 1) 카드는 내 단어장에만, 복습 기록은 내 카드에만 답니다.
-- 001 의 연결은 번호만 봐서 남의 단어장 번호를 적어도 통과했습니다. 주인까지 같아야 하는 연결을 더합니다(001 의 것도 그대로 둠)
alter table decks add constraint decks_owner unique (user_id, id);
alter table cards add constraint cards_owner unique (user_id, id);
create index cards_deck on cards (user_id, deck_id);
create index review_logs_card on review_logs (user_id, card_id);
alter table cards add constraint cards_own_deck
  foreign key (user_id, deck_id) references decks (user_id, id) on delete cascade;
alter table review_logs add constraint review_logs_own_card
  foreign key (user_id, card_id) references cards (user_id, id) on delete cascade;

-- 2) 표를 통째로 비우는 권한은 "내 것만" 규칙(RLS)이 걸러 주지 않으므로 뗍니다. 앱은 쓰지 않습니다
revoke truncate, references, trigger
  on decks, cards, review_logs, push_subscriptions, push_secret from anon, authenticated;

-- 3) 한 줄의 길이. 앱은 이 길이로 잘라 올립니다(mobile/src/sync/sync.ts 의 MAX_LENGTH 와 같아야 함)
alter table decks add constraint decks_size check (
  length(title) <= 300 and length(source_type) <= 30
  and length(source_url) <= 3000 and length(source_id) <= 300);
alter table cards add constraint cards_size check (
  length(term) <= 500 and length(meaning) <= 3000 and length(note) <= 20000
  and length(source_url) <= 3000 and length(source_key) <= 500);

-- 4) 한 사람이 저장할 수 있는 줄 수(한 사람이 모두의 저장 공간을 다 쓰지 못하게). 지운 단어도 세므로 넉넉히 둡니다
create function vocanism_limit() returns trigger
language plpgsql set search_path = '' as $$
declare
  n bigint;
begin
  execute format('select count(*) from public.%I where user_id = auth.uid()', tg_table_name) into n;
  if n > tg_argv[0]::bigint then
    raise exception '저장할 수 있는 개수를 넘었어요(%, 최대 %개)', tg_table_name, tg_argv[0];
  end if;
  return null;
end;
$$;
create trigger decks_limit after insert on decks
  for each statement execute function vocanism_limit(5000);
create trigger cards_limit after insert on cards
  for each statement execute function vocanism_limit(100000);
create trigger review_logs_limit after insert on review_logs
  for each statement execute function vocanism_limit(1000000);
create trigger push_limit after insert on push_subscriptions
  for each statement execute function vocanism_limit(20);

-- 5) 계정 지우기: 로그인한 사람이 자기 계정만 지웁니다. 단어장·카드·기록·알림 구독이 함께 지워집니다(앱 화면은 아직 없음)
create function delete_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;
revoke execute on function delete_account() from public, anon;
grant execute on function delete_account() to authenticated;

-- 6) 고친 시각을 찍는 함수(001)가 다른 곳의 같은 이름을 부르지 않게
alter function vocanism_touch() set search_path = '';

commit;

-- 되돌리기:
-- begin;
-- alter table review_logs drop constraint review_logs_own_card;
-- alter table cards drop constraint cards_own_deck, drop constraint cards_owner, drop constraint cards_size;
-- alter table decks drop constraint decks_owner, drop constraint decks_size;
-- drop index cards_deck, review_logs_card;
-- drop trigger decks_limit on decks; drop trigger cards_limit on cards;
-- drop trigger review_logs_limit on review_logs; drop trigger push_limit on push_subscriptions;
-- drop function vocanism_limit(), delete_account();
-- commit;
