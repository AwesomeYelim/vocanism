import type { SQLiteDatabase } from "expo-sqlite";

// 테이블은 나중 Supabase 와 같은 모양(uuid id, updated_at, deleted_at)으로 둡니다.
// 복습 일정 컬럼은 ts-fsrs Card 필드와 같은 이름입니다.
const DATABASE_VERSION = 1;

// 저장소를 방금 새로 만들었으면 true
export async function migrateDbIfNeeded(db: SQLiteDatabase) {
  const result = await db.getFirstAsync<{ user_version: number }>(
    "PRAGMA user_version",
  );
  let currentDbVersion = result?.user_version ?? 0;
  if (currentDbVersion >= DATABASE_VERSION) return false;
  const created = currentDbVersion === 0;

  if (currentDbVersion === 0) {
    await db.execAsync(`
PRAGMA journal_mode = 'wal';
CREATE TABLE decks (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  source_type TEXT NOT NULL,
  source_url TEXT,
  source_id TEXT,
  last_synced_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE TABLE cards (
  id TEXT PRIMARY KEY NOT NULL,
  deck_id TEXT NOT NULL REFERENCES decks(id),
  term TEXT NOT NULL,
  meaning TEXT NOT NULL DEFAULT '',
  note TEXT,
  source_url TEXT,
  source_key TEXT NOT NULL,
  needs_check INTEGER NOT NULL DEFAULT 0,
  edited_locally INTEGER NOT NULL DEFAULT 0,
  due TEXT NOT NULL,
  stability REAL NOT NULL DEFAULT 0,
  difficulty REAL NOT NULL DEFAULT 0,
  scheduled_days INTEGER NOT NULL DEFAULT 0,
  learning_steps INTEGER NOT NULL DEFAULT 0,
  reps INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  state INTEGER NOT NULL DEFAULT 0,
  last_review TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  UNIQUE (deck_id, source_key)
);
CREATE INDEX cards_due ON cards (due);
CREATE TABLE review_logs (
  id TEXT PRIMARY KEY NOT NULL,
  card_id TEXT NOT NULL REFERENCES cards(id),
  reviewed_at TEXT NOT NULL,
  exercise_type TEXT NOT NULL,
  correct INTEGER NOT NULL,
  duration_ms INTEGER,
  rating INTEGER NOT NULL,
  prev_state INTEGER NOT NULL,
  prev_scheduled_days INTEGER NOT NULL
);
CREATE INDEX review_logs_reviewed_at ON review_logs (reviewed_at);
`);
    currentDbVersion = 1;
  }

  await db.execAsync(`PRAGMA user_version = ${DATABASE_VERSION}`);
  return created;
}
