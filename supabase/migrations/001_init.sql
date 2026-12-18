-- vocanism M5: 기기 간 동기화용 표 3개 (Supabase SQL Editor 에 붙여 넣고 Run)
-- 폰(브라우저) 안 SQLite 가 주 저장소이고, 여기는 로그인한 사람의 백업·기기 간 맞추기용입니다.
-- 칸은 mobile/src/db/schema.ts 와 같고 user_id·server_updated_at 만 더했습니다.
-- 되돌리기: drop table review_logs, cards, decks; drop function vocanism_touch;

create table decks (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  source_type text not null,
  source_url text,
  source_id text,
  last_synced_at timestamptz,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default clock_timestamp()
);

create table cards (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  deck_id uuid not null references decks (id) on delete cascade,
  term text not null,
  meaning text not null default '',
  note text,
  source_url text,
  source_key text not null,
  needs_check integer not null default 0,
  edited_locally integer not null default 0,
  due timestamptz not null,
  stability double precision not null default 0,
  difficulty double precision not null default 0,
  scheduled_days integer not null default 0,
  learning_steps integer not null default 0,
  reps integer not null default 0,
  lapses integer not null default 0,
  state integer not null default 0,
  last_review timestamptz,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default clock_timestamp()
);

create table review_logs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id uuid not null references cards (id) on delete cascade,
  reviewed_at timestamptz not null,
  exercise_type text not null,
  correct integer not null,
  duration_ms integer,
  rating integer not null,
  prev_state integer not null,
  prev_scheduled_days integer not null,
  server_updated_at timestamptz not null default clock_timestamp()
);

-- 기기가 "마지막으로 받은 뒤 바뀐 줄"만 받아 갑니다
create index decks_pull on decks (user_id, server_updated_at);
create index cards_pull on cards (user_id, server_updated_at);
create index review_logs_pull on review_logs (user_id, server_updated_at);

-- 고칠 때: 같거나 더 오래된 수정(updated_at)이 늦게 도착하면 무시하고(나중에 고친 쪽이 이김,
-- 같은 시각이면 다른 기기가 받아 갔다가 되돌려 보낸 같은 수정), 반영되면 server_updated_at 을
-- 새로 찍어 다른 기기가 받아 가게 합니다
create function vocanism_touch() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.updated_at <= old.updated_at then
    return old;
  end if;
  new.server_updated_at := clock_timestamp();
  return new;
end;
$$;

create trigger decks_touch before insert or update on decks
  for each row execute function vocanism_touch();
create trigger cards_touch before insert or update on cards
  for each row execute function vocanism_touch();

-- 내 것만 읽고 쓰기 (RLS)
alter table decks enable row level security;
alter table cards enable row level security;
alter table review_logs enable row level security;

create policy "own decks" on decks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own cards" on cards for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- 복습 기록은 더하기만 합니다(고치기·지우기 없음)
create policy "read own logs" on review_logs for select to authenticated
  using (user_id = (select auth.uid()));
create policy "add own logs" on review_logs for insert to authenticated
  with check (user_id = (select auth.uid()));
