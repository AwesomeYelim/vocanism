import { randomUUID } from "expo-crypto";
import type { SQLiteDatabase } from "expo-sqlite";

import { normalizeTerm, type ParsedLine } from "@/import/parse-lines";
import {
  gradeAnswer,
  nextSchedule,
  type ScheduleColumns,
  State,
} from "@/review/scheduler";
import { getMySetting, setMySetting } from "@/sync/account-db";

export type SourceType = "paste" | "notion" | "csv" | "builtin" | "extension";

export type Deck = {
  id: string;
  title: string;
  source_type: SourceType;
  card_count: number;
  due_count: number;
  new_count: number;
  mastered_count: number;
  // 새 단어도 익힘도 아닌 배우는 중 (새 + 배우는 중 + 익힘 = card_count)
  learning_count: number;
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

export async function countWords(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM cards WHERE deleted_at IS NULL",
  );
  return row?.n ?? 0;
}

// 내 단어장 목록. 방금 넣었거나 최근에 공부한 단어장부터
export async function listDecks(db: SQLiteDatabase) {
  const now = new Date().toISOString();
  return db.getAllAsync<Deck>(
    `SELECT d.id, d.title, d.source_type,
       COUNT(c.id) AS card_count,
       SUM(CASE WHEN c.state != ? AND c.due <= ? AND c.needs_check = 0 THEN 1 ELSE 0 END) AS due_count,
       SUM(CASE WHEN c.state = ? AND c.needs_check = 0 THEN 1 ELSE 0 END) AS new_count,
       SUM(CASE WHEN c.state = ? AND c.stability >= ? THEN 1 ELSE 0 END) AS mastered_count,
       SUM(CASE WHEN c.state != ? AND NOT (c.state = ? AND c.stability >= ?) THEN 1 ELSE 0 END) AS learning_count
     FROM decks d LEFT JOIN cards c ON c.deck_id = d.id AND c.deleted_at IS NULL
     WHERE d.deleted_at IS NULL
     GROUP BY d.id
     ORDER BY MAX(d.created_at, COALESCE(MAX(c.last_review), '')) DESC`,
    State.New,
    now,
    State.New,
    State.Review,
    MASTERED_STABILITY,
    State.New,
    State.Review,
    MASTERED_STABILITY,
  );
}

// "익힌 단어": 복습 단계이고 기억 안정도가 3주 이상인 카드(덱의 숙련도 링)
export const MASTERED_STABILITY = 21;

// 단어장 숫자와 같은 기준: 새 단어 · 배우는 중 · 익힘
export const masteryOf = (card: Pick<CardRow, "state" | "stability">) =>
  card.state === State.New
    ? "새 단어"
    : card.state === State.Review && card.stability >= MASTERED_STABILITY
    ? "익힘"
    : "배우는 중";

// 어근이 같은 내 단어를 찾을 때 쓰는 모든 카드(지운 것 빼고)
export const listAllCards = (db: SQLiteDatabase) =>
  db.getAllAsync<CardRow>(
    "SELECT * FROM cards WHERE deleted_at IS NULL ORDER BY created_at",
  );

export async function createDeck(
  db: SQLiteDatabase,
  input: {
    title: string;
    sourceType: SourceType;
    sourceUrl?: string | null;
    // 같은 출처를 두 번 담지 않게 기억하는 키 (기본 단어장은 폴더 이름)
    sourceId?: string | null;
    lines: ParsedLine[];
  },
) {
  const now = new Date().toISOString();
  const deckId = randomUUID();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO decks (id, title, source_type, source_url, source_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      deckId,
      input.title,
      input.sourceType,
      input.sourceUrl ?? null,
      input.sourceId ?? null,
      now,
      now,
    );
    // 새 카드 순서(하루 새 카드 한도가 이 순서로 꺼냄)를 줄 순서대로 맞춥니다
    const base = Date.now();
    for (const [index, line] of input.lines.entries()) {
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
        new Date(base + index).toISOString(),
        now,
      );
    }
  });
  return deckId;
}

// 지우지 않은 단어장 중 이 출처에서 담은 것
export async function findDeckBySource(
  db: SQLiteDatabase,
  sourceType: SourceType,
  sourceId: string,
) {
  const row = await db.getFirstAsync<{ id: string }>(
    `SELECT id FROM decks WHERE source_type = ? AND source_id = ? AND deleted_at IS NULL`,
    sourceType,
    sourceId,
  );
  return row?.id ?? null;
}

// 준비된 단어장·오늘의 숙어·어근 사전에서 하나씩 담는 단어장
const SAVED = { sourceId: "saved", title: "담은 단어" };

// 하나 담기. 이미 담은 단어면 false
export async function saveCard(db: SQLiteDatabase, line: ParsedLine) {
  const deckId =
    (await findDeckBySource(db, "builtin", SAVED.sourceId)) ??
    (await createDeck(db, {
      title: SAVED.title,
      sourceType: "builtin",
      sourceId: SAVED.sourceId,
      lines: [],
    }));
  const now = new Date().toISOString();
  const result = await db.runAsync(
    `INSERT OR IGNORE INTO cards
       (id, deck_id, term, meaning, note, source_key, needs_check, due, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    randomUUID(),
    deckId,
    line.term,
    line.meaning,
    line.note,
    normalizeTerm(line.term),
    line.needsCheck ? 1 : 0,
    now,
    now,
    now,
  );
  return result.changes > 0;
}

// 비어 있던 뜻을 사전에서 찾은 뜻으로 채움. 단어까지 있으면 "확인 필요"도 풉니다
export async function fillMeaning(
  db: SQLiteDatabase,
  cardId: string,
  meaning: string,
) {
  await db.runAsync(
    `UPDATE cards SET meaning = ?, needs_check = CASE WHEN term = '' THEN 1 ELSE 0 END,
       updated_at = ? WHERE id = ? AND meaning = ''`,
    meaning,
    new Date().toISOString(),
    cardId,
  );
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

// 단어장은 지웠는데 단어만 남은 것(다른 기기에서 지운 단어장을 이 기기에서 그사이 복습한 경우)을 뺍니다
const IN_LIVE_DECK =
  "deck_id IN (SELECT id FROM decks WHERE deleted_at IS NULL)";

// 자주 잊는 단어(보스전): 두 번 이상 잊은 카드, 많이 잊은 순
export const LEECH_LAPSES = 2;
export async function leechCards(db: SQLiteDatabase, limit = 8) {
  return db.getAllAsync<CardRow>(
    `SELECT * FROM cards
     WHERE deleted_at IS NULL AND ${IN_LIVE_DECK}
       AND lapses >= ? AND meaning != '' AND term != ''
     ORDER BY lapses DESC, last_review DESC LIMIT ?`,
    LEECH_LAPSES,
    limit,
  );
}

// 내가 만든 연상을 메모 끝에 붙입니다. 앱에서 고친 카드로 표시해 Notion 동기화가 메모를 덮어쓰지 않게 합니다
export async function addMnemonic(
  db: SQLiteDatabase,
  card: CardRow,
  text: string,
) {
  const line = `연상: ${text.trim()}`;
  await db.runAsync(
    "UPDATE cards SET note = ?, edited_locally = 1, updated_at = ? WHERE id = ?",
    card.note ? `${card.note}\n${line}` : line,
    new Date().toISOString(),
    card.id,
  );
}

// 최근 days 일의 날짜(기기 시간대)별 복습 수(히트맵)
export async function dailyCounts(db: SQLiteDatabase, days: number) {
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - (days - 1));
  const rows = await db.getAllAsync<{ reviewed_at: string }>(
    "SELECT reviewed_at FROM review_logs WHERE reviewed_at >= ?",
    since.toISOString(),
  );
  const counts = new Map<string, number>();
  for (const { reviewed_at } of rows) {
    const day = localDay(new Date(reviewed_at));
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(since);
    date.setDate(since.getDate() + i);
    const day = localDay(date);
    return { day, count: counts.get(day) ?? 0 };
  });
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
export async function newCardsSeenToday(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM review_logs WHERE reviewed_at >= ? AND prev_state = ?",
    startOfToday(),
    State.New,
  );
  return row?.n ?? 0;
}

// 복습할 때가 된 카드(오래된 것부터). 새 카드는 레슨에서 배웁니다
export const dueCards = (db: SQLiteDatabase, size: number) =>
  db.getAllAsync<CardRow>(
    `SELECT * FROM cards WHERE deleted_at IS NULL AND ${IN_LIVE_DECK}
       AND needs_check = 0 AND state != ? AND due <= ? ORDER BY due LIMIT ?`,
    State.New,
    new Date().toISOString(),
    size,
  );

// 오늘 마지막으로 답한 것이 복습이었는지(새로 배운 것이면 false)
export async function reviewedLast(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<{ prev_state: number }>(
    `SELECT prev_state FROM review_logs WHERE reviewed_at >= ?
     ORDER BY reviewed_at DESC LIMIT 1`,
    startOfToday(),
  );
  return !!row && row.prev_state !== State.New;
}

// 보기(오답)용 다른 카드들. 같은 단어장 먼저, 모자라면 다른 단어장에서.
// 다른 단어장에 있는 같은 단어는 뜻만 조금 달라 정답이 둘이 되므로 뺍니다
export async function distractorPool(db: SQLiteDatabase, card: CardRow) {
  return db.getAllAsync<{ term: string; meaning: string }>(
    `SELECT term, meaning FROM cards
     WHERE deleted_at IS NULL AND needs_check = 0 AND meaning != ''
       AND lower(term) != lower(?)
     ORDER BY (deck_id = ?) DESC, RANDOM() LIMIT 12`,
    card.term,
    card.deck_id,
  );
}

// 뜻이 똑같은 내 단어들(cancel · call off). 뜻만 보고 쓰는 문제에서는 어느 것을 써도 맞습니다
export async function sameMeaningTerms(db: SQLiteDatabase, meaning: string) {
  const rows = await db.getAllAsync<{ term: string }>(
    "SELECT term FROM cards WHERE deleted_at IS NULL AND meaning = ?",
    meaning,
  );
  return rows.map((r) => r.term);
}

export async function recordAnswer(
  db: SQLiteDatabase,
  card: CardRow,
  answer: {
    exerciseType: string;
    correct: boolean;
    durationMs: number;
  },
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
  return next;
}

// XP 는 떠올려 맞힌 답(복습 기록의 correct)에만 줍니다. 본 횟수로는 주지 않습니다
export const XP_PER_CORRECT = 10;

// 레벨 n 이 되려면 누적 50·(n-1)² XP. 레벨이 오를수록 조금씩 더 필요합니다
export async function xpStats(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<{ correct: number }>(
    "SELECT COUNT(*) AS correct FROM review_logs WHERE correct = 1",
  );
  const xp = (row?.correct ?? 0) * XP_PER_CORRECT;
  const level = Math.floor(Math.sqrt(xp / 50)) + 1;
  const from = 50 * (level - 1) ** 2;
  const to = 50 * level ** 2;
  return { xp, level, progress: (xp - from) / (to - from), toNext: to - xp };
}

export async function todayStats(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<{ answered: number; correct: number }>(
    `SELECT COUNT(*) AS answered, COALESCE(SUM(correct), 0) AS correct
     FROM review_logs WHERE reviewed_at >= ?`,
    startOfToday(),
  );
  return { answered: row?.answered ?? 0, correct: row?.correct ?? 0 };
}

// 날짜(기기 시간대 기준) "YYYY-MM-DD"
export const localDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0",
  )}-${String(date.getDate()).padStart(2, "0")}`;

// 연속 보호권: 공부한 날 7일마다 1개(최대 2개). 빠진 하루를 1개로 메워 연속을 잇습니다.
// 따로 저장하지 않고 복습 기록에서 매번 계산하므로 다른 기기와도 같은 값이 나옵니다
const FREEZE_EVERY_DAYS = 7;
const MAX_FREEZES = 2;

// 연속 일수: 처음 공부한 날부터 오늘까지 하루씩 따라가며 셉니다. 보호권으로 메운 날은 세지 않습니다
export async function studyStreak(db: SQLiteDatabase) {
  const since = new Date();
  since.setDate(since.getDate() - 400);
  const rows = await db.getAllAsync<{ reviewed_at: string }>(
    "SELECT reviewed_at FROM review_logs WHERE reviewed_at >= ?",
    since.toISOString(),
  );
  return streakFromDays(
    new Set(rows.map((r) => localDay(new Date(r.reviewed_at)))),
    new Date(),
  );
}

// 공부한 날짜("YYYY-MM-DD") 모음으로 오늘 기준 연속 일수와 남은 보호권을 셉니다
export function streakFromDays(days: Set<string>, now: Date) {
  const today = localDay(now);
  let streak = 0;
  let freezes = 0;
  let towardFreeze = 0;
  let frozenDays: string[] = [];
  const first = [...days].sort()[0];
  if (first) {
    const [y, m, d] = first.split("-").map(Number);
    const day = new Date(y, m - 1, d);
    for (; localDay(day) <= today; day.setDate(day.getDate() + 1)) {
      const key = localDay(day);
      if (days.has(key)) {
        streak++;
        if (++towardFreeze === FREEZE_EVERY_DAYS) {
          freezes = Math.min(MAX_FREEZES, freezes + 1);
          towardFreeze = 0;
        }
      } else if (key === today) {
        // 오늘은 아직 끝나지 않았으니 빠진 날로 치지 않습니다
      } else if (streak > 0 && freezes > 0) {
        freezes--;
        frozenDays.push(key);
      } else {
        streak = 0;
        towardFreeze = 0;
        frozenDays = [];
      }
    }
  }
  return { streak, doneToday: days.has(today), freezes, frozenDays };
}

// 하루 목표 XP(이 기기에 계정마다 저장)
export const DAILY_GOALS = [50, 100, 200];
const GOAL_KEY = "dailyGoalXp";
export const getDailyGoal = () =>
  Number(getMySetting(GOAL_KEY)) || DAILY_GOALS[0];
export const setDailyGoal = (xp: number) => setMySetting(GOAL_KEY, String(xp));

// 레슨: 단어장을 넣은 순서대로 10단어씩 나눈 것. 섬·구간으로 묶는 것은 review/journey.ts
export const LESSON_SIZE = 10;

// 단어장 안의 순서: 이미 배운 단어, 그다음 새 단어(각각 넣은 순서).
// 넣은 순서로만 두면, 뜻이 없어 빠져 있던 단어를 채울 때 끝낸 레슨 사이에 새 단어가 끼어 그 뒤가 다시 잠깁니다
const LESSON_ORDER = `c.state = ${State.New}, c.created_at, c.id`;

// 섬 지도의 길에 놓을 카드 전부. 먼저 만든 단어장부터
export const journeyCards = (db: SQLiteDatabase) =>
  db.getAllAsync<
    Pick<CardRow, "id" | "deck_id" | "state" | "stability"> & { title: string }
  >(
    `SELECT c.id, c.deck_id, c.state, c.stability, d.title
     FROM cards c JOIN decks d ON d.id = c.deck_id
     WHERE c.deleted_at IS NULL AND d.deleted_at IS NULL AND c.needs_check = 0
     ORDER BY d.created_at, d.id, ${LESSON_ORDER}`,
  );

// 가장 최근에 처음 배운 카드
export async function lastLearnedCard(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<{ card_id: string }>(
    `SELECT card_id FROM review_logs WHERE prev_state = ?
     ORDER BY reviewed_at DESC LIMIT 1`,
    State.New,
  );
  return row?.card_id ?? null;
}

// 단어장의 index 번째 레슨 단어(journeyCards 와 같은 순서)
export const lessonCards = (
  db: SQLiteDatabase,
  deckId: string,
  index: number,
) =>
  db.getAllAsync<CardRow>(
    `SELECT * FROM cards c WHERE deck_id = ? AND deleted_at IS NULL AND needs_check = 0
     ORDER BY ${LESSON_ORDER} LIMIT ? OFFSET ?`,
    deckId,
    LESSON_SIZE,
    LESSON_SIZE * index,
  );

// 간격별 기억률: 익힌 카드(복습 단계)를 며칠 만에 다시 봤을 때 처음에 맞힌 비율
export const RETENTION_BUCKETS = ["1일", "2~7일", "8~30일", "31일 이상"];

export async function retentionByInterval(db: SQLiteDatabase) {
  const rows = await db.getAllAsync<{ bucket: number; n: number; ok: number }>(
    `SELECT CASE WHEN prev_scheduled_days <= 1 THEN 0
                 WHEN prev_scheduled_days <= 7 THEN 1
                 WHEN prev_scheduled_days <= 30 THEN 2 ELSE 3 END AS bucket,
            COUNT(*) AS n, SUM(correct) AS ok
     FROM review_logs WHERE prev_state = ? GROUP BY bucket ORDER BY bucket`,
    State.Review,
  );
  return rows.map((r) => ({
    label: RETENTION_BUCKETS[r.bucket],
    total: r.n,
    rate: Math.round((r.ok / r.n) * 100),
  }));
}

// 그 시각까지 복습할 때가 된 카드 수와 아직 안 본 새 카드 수 (알림 문구용)
export async function dueAt(db: SQLiteDatabase, at: Date) {
  const row = await db.getFirstAsync<{ due: number; fresh: number }>(
    `SELECT SUM(CASE WHEN state != ? AND due <= ? THEN 1 ELSE 0 END) AS due,
            SUM(CASE WHEN state = ? THEN 1 ELSE 0 END) AS fresh
     FROM cards WHERE deleted_at IS NULL AND ${IN_LIVE_DECK} AND needs_check = 0`,
    State.New,
    at.toISOString(),
    State.New,
  );
  return { due: row?.due ?? 0, fresh: row?.fresh ?? 0 };
}
