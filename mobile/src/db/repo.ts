import { randomUUID } from "expo-crypto";
import type { SQLiteDatabase } from "expo-sqlite";

import { normalizeTerm, type ParsedLine } from "@/import/parse-lines";
import {
  gradeAnswer,
  nextSchedule,
  type ScheduleColumns,
  State,
} from "@/review/scheduler";

export type SourceType = "paste" | "notion" | "csv" | "builtin" | "extension";

export type Deck = {
  id: string;
  title: string;
  source_type: SourceType;
  card_count: number;
  due_count: number;
  new_count: number;
};

export type CardRow = ScheduleColumns & {
  id: string;
  deck_id: string;
  term: string;
  meaning: string;
  note: string | null;
  source_url: string | null;
  needs_check: number;
};

// 하루에 새로 들어오는 카드 수(기존 계획의 기본값 10)
export const DAILY_NEW_LIMIT = 10;

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
};

export async function listDecks(db: SQLiteDatabase) {
  const now = new Date().toISOString();
  return db.getAllAsync<Deck>(
    `SELECT d.id, d.title, d.source_type,
       COUNT(c.id) AS card_count,
       SUM(CASE WHEN c.state != ? AND c.due <= ? THEN 1 ELSE 0 END) AS due_count,
       SUM(CASE WHEN c.state = ? THEN 1 ELSE 0 END) AS new_count
     FROM decks d LEFT JOIN cards c ON c.deck_id = d.id AND c.deleted_at IS NULL
     WHERE d.deleted_at IS NULL
     GROUP BY d.id ORDER BY d.created_at DESC`,
    State.New,
    now,
    State.New,
  );
}

export async function createDeck(
  db: SQLiteDatabase,
  input: {
    title: string;
    sourceType: SourceType;
    sourceUrl?: string | null;
    lines: ParsedLine[];
  },
) {
  const now = new Date().toISOString();
  const deckId = randomUUID();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO decks (id, title, source_type, source_url, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      deckId,
      input.title,
      input.sourceType,
      input.sourceUrl ?? null,
      now,
      now,
    );
    for (const line of input.lines) {
      // 같은 단어장 안 같은 단어는 UNIQUE(deck_id, source_key)로 한 번만
      await db.runAsync(
        `INSERT OR IGNORE INTO cards
           (id, deck_id, term, meaning, note, source_url, source_key, needs_check,
            due, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        randomUUID(),
        deckId,
        line.term,
        line.meaning,
        line.note,
        input.sourceUrl ?? null,
        normalizeTerm(line.term),
        line.needsCheck ? 1 : 0,
        now,
        now,
        now,
      );
    }
  });
  return deckId;
}

export async function getDeck(db: SQLiteDatabase, deckId: string) {
  return db.getFirstAsync<{ id: string; title: string }>(
    "SELECT id, title FROM decks WHERE id = ? AND deleted_at IS NULL",
    deckId,
  );
}

export async function listCards(db: SQLiteDatabase, deckId: string) {
  return db.getAllAsync<CardRow>(
    `SELECT * FROM cards WHERE deck_id = ? AND deleted_at IS NULL
     ORDER BY needs_check DESC, created_at`,
    deckId,
  );
}

export async function updateCard(
  db: SQLiteDatabase,
  cardId: string,
  fields: { term: string; meaning: string },
) {
  await db.runAsync(
    `UPDATE cards SET term = ?, meaning = ?, needs_check = 0, edited_locally = 1,
       updated_at = ? WHERE id = ?`,
    fields.term.trim(),
    fields.meaning.trim(),
    new Date().toISOString(),
    cardId,
  );
}

export async function deleteDeck(db: SQLiteDatabase, deckId: string) {
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      "UPDATE decks SET deleted_at = ?, updated_at = ? WHERE id = ?",
      now,
      now,
      deckId,
    );
    await db.runAsync(
      "UPDATE cards SET deleted_at = ?, updated_at = ? WHERE deck_id = ?",
      now,
      now,
      deckId,
    );
  });
}

// 오늘 처음 본 새 카드 수 (복습 기록 중 직전 상태가 New 인 것)
async function newCardsSeenToday(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM review_logs WHERE reviewed_at >= ? AND prev_state = ?",
    startOfToday(),
    State.New,
  );
  return row?.n ?? 0;
}

// 오늘 할 카드: 복습할 때가 된 카드 먼저, 남는 자리에 새 카드(하루 한도 안에서)
export async function todayQueue(db: SQLiteDatabase, size: number) {
  const now = new Date().toISOString();
  const due = await db.getAllAsync<CardRow>(
    `SELECT * FROM cards WHERE deleted_at IS NULL AND needs_check = 0
       AND state != ? AND due <= ? ORDER BY due LIMIT ?`,
    State.New,
    now,
    size,
  );
  const newRoom = Math.min(
    size - due.length,
    DAILY_NEW_LIMIT - (await newCardsSeenToday(db)),
  );
  const fresh =
    newRoom > 0
      ? await db.getAllAsync<CardRow>(
          `SELECT * FROM cards WHERE deleted_at IS NULL AND needs_check = 0
             AND state = ? ORDER BY created_at LIMIT ?`,
          State.New,
          newRoom,
        )
      : [];
  return [...due, ...fresh];
}

// 보기(오답)용 다른 카드들. 같은 단어장 먼저, 모자라면 다른 단어장에서
export async function distractorPool(db: SQLiteDatabase, card: CardRow) {
  return db.getAllAsync<{ term: string; meaning: string }>(
    `SELECT term, meaning FROM cards
     WHERE deleted_at IS NULL AND needs_check = 0 AND id != ? AND meaning != ''
     ORDER BY (deck_id = ?) DESC, RANDOM() LIMIT 12`,
    card.id,
    card.deck_id,
  );
}

export async function recordAnswer(
  db: SQLiteDatabase,
  card: CardRow,
  answer: { exerciseType: string; correct: boolean; durationMs: number },
) {
  const now = new Date();
  const rating = gradeAnswer(answer.correct, answer.durationMs);
  const next = nextSchedule(card, rating, now);
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO review_logs
         (id, card_id, reviewed_at, exercise_type, correct, duration_ms, rating,
          prev_state, prev_scheduled_days)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      randomUUID(),
      card.id,
      now.toISOString(),
      answer.exerciseType,
      answer.correct ? 1 : 0,
      answer.durationMs,
      rating,
      card.state,
      card.scheduled_days,
    );
    await db.runAsync(
      `UPDATE cards SET due = ?, stability = ?, difficulty = ?, scheduled_days = ?,
         learning_steps = ?, reps = ?, lapses = ?, state = ?, last_review = ?,
         updated_at = ? WHERE id = ?`,
      next.due,
      next.stability,
      next.difficulty,
      next.scheduled_days,
      next.learning_steps,
      next.reps,
      next.lapses,
      next.state,
      next.last_review,
      now.toISOString(),
      card.id,
    );
  });
}

export async function todayStats(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<{ answered: number; correct: number }>(
    `SELECT COUNT(*) AS answered, COALESCE(SUM(correct), 0) AS correct
     FROM review_logs WHERE reviewed_at >= ?`,
    startOfToday(),
  );
  return { answered: row?.answered ?? 0, correct: row?.correct ?? 0 };
}
