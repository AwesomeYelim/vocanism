-- vocanism M5: 로그인한 사용자(authenticated)가 표를 쓸 수 있게 허락 (Supabase SQL Editor 에서 Run)
-- 이 프로젝트는 새 표를 자동으로 열어 주지 않아서 필요합니다. 어느 줄을 볼 수 있는지는 001 의 "내 것만" 규칙(RLS)이 정합니다.
-- 로그인하지 않은 사용자(anon)에게는 열지 않습니다.
-- 되돌리기: revoke all on decks, cards, review_logs from authenticated;

grant select, insert, update on decks, cards to authenticated;
grant select, insert on review_logs to authenticated;
