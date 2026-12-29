import type { SQLiteDatabase } from "expo-sqlite";

import { oneTabAtATime } from "@/db/shared-db";
import { dbOwner } from "@/sync/account-db";
import { supabase } from "@/sync/supabase";
import { getSetting, removeSetting, setSetting } from "@/settings";

// 기기(SQLite)가 주 저장소이고, 로그인하면 Supabase 와 바뀐 줄만 주고받습니다.
// 1) 받기: 서버에서 마지막으로 받은 뒤 바뀐 줄(server_updated_at)을 받아, 더 나중에 고친 쪽(updated_at)을 남김
// 2) 올리기: 마지막으로 올린 뒤 이 기기에서 바뀐 줄(updated_at)을 올림(서버도 더 나중 것만 반영)
// 같은 Notion 토글·같은 단어를 두 기기가 따로 가져와 id 가 다르면, 받을 때 이 기기의 id 를 서버 id 로 바꿔 하나로 합칩니다

const TABLES = ["decks", "cards", "review_logs"] as const;
type Table = (typeof TABLES)[number];
export type Row = Record<string, unknown>;

const COLUMNS: Record<Table, string[]> = {
  decks: [
    "id", "title", "source_type", "source_url", "source_id", "last_synced_at",
    "created_at", "updated_at", "deleted_at",
  ],
  cards: [
    "id", "deck_id", "term", "meaning", "note", "source_url", "source_key",
    "needs_check", "edited_locally", "due", "stability", "difficulty",
    "scheduled_days", "learning_steps", "reps", "lapses", "state", "last_review",
    "created_at", "updated_at", "deleted_at",
  ],
  review_logs: [
    "id", "card_id", "reviewed_at", "exercise_type", "correct", "duration_ms",
    "rating", "prev_state", "prev_scheduled_days",
  ],
};
// 시각 칸. 서버는 "+00:00" 으로 돌려주므로 기기와 같은 toISOString 모양("Z")으로 맞춰야 문자열 비교가 맞습니다
const TIME_COLUMNS = new Set([
  "last_synced_at", "created_at", "updated_at", "deleted_at", "due",
  "last_review", "reviewed_at",
]);
// 올리기에서 "바뀐 줄"을 고르는 칸
const CHANGED_AT: Record<Table, string> = {
  decks: "updated_at",
  cards: "updated_at",
  review_logs: "reviewed_at",
};
const LAST_AT = "sync:lastAt";
const PAGE = 1000;
const BATCH = 500;
// 서버가 받는 글의 길이(supabase/migrations/005_tenant.sql). 넘는 줄이 하나라도 있으면 묶음이 통째로 거절돼
// 맞추기가 막히므로 잘라 올립니다(긴 글을 한 줄로 붙여 넣은 경우). 이 기기의 글은 그대로 둡니다
const MAX_LENGTH: Record<string, number> = {
  title: 300, source_url: 3000, source_id: 300,
  term: 500, meaning: 3000, note: 20000, source_key: 500,
};
const fit = (row: Row): Row =>
  Object.fromEntries(
    Object.entries(row).map(([col, value]) => [
      col,
      typeof value === "string" && value.length > MAX_LENGTH[col]
        ? // 글자 단위로 잘라야 이모지가 반으로 갈라지지 않습니다
          [...value].slice(0, MAX_LENGTH[col]).join("")
        : value,
    ]),
  );

const key = (userId: string, name: string) => `sync:${userId}:${name}`;
// 서버에서 여기까지 받았다는 표시. 예전 이름(pulled)의 표시는 버립니다: 저장소가 비워졌는데 표시만 남아
// 단어가 빠진 채 쓰던 기기가 있어서(2026-12-29), 모든 기기가 한 번은 처음부터 다시 받게 합니다
const receivedKey = (userId: string, table: Table) =>
  key(userId, `received:${table}`);

const toLocal = (table: Table, row: Row) =>
  COLUMNS[table].map((col) => {
    const value = row[col] ?? null;
    return TIME_COLUMNS.has(col) && typeof value === "string"
      ? new Date(value).toISOString()
      : value;
  }) as (string | number | null)[];

const placeholders = (n: number) => Array(n).fill("?").join(", ");

export function insertRow(db: SQLiteDatabase, table: Table, row: Row) {
  return db.runAsync(
    `INSERT OR IGNORE INTO ${table} (${COLUMNS[table].join(", ")})
     VALUES (${placeholders(COLUMNS[table].length)})`,
    toLocal(table, row),
  );
}

async function replaceRow(db: SQLiteDatabase, table: Table, row: Row) {
  const cols = COLUMNS[table].filter((c) => c !== "id");
  await db.runAsync(
    `UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`,
    [...toLocal(table, row).slice(1), row.id as string],
  );
}

// 같은 것을 이 기기가 다른 id 로 갖고 있으면 서버 id 로 바꿉니다.
// 단어장 id 와 그 카드의 deck_id 를 차례로 바꾸는 사이 참조가 잠시 어긋나므로, 참조 검사를 이 거래 끝으로 미룹니다
async function adoptServerId(db: SQLiteDatabase, table: Table, row: Row) {
  await db.execAsync("PRAGMA defer_foreign_keys = ON");
  // 서버에서 지운 단어장이면 합치지 않습니다: 로그인 전에 다시 담은 준비된 단어장이 함께 지워집니다.
  // Notion 은 지운 토글을 다시 만들지 않기로 했으므로 합쳐서 지웁니다
  const gone = !!row.deleted_at && row.source_type !== "notion";
  if (table === "decks" && row.source_id && !gone) {
    // 지운 단어장과는 합치지 않습니다(지운 뒤 다시 담은 단어장이 옛 단어장에 합쳐져 지워진 카드 쪽이 이기지 않게)
    const mine = await db.getFirstAsync<{ id: string }>(
      "SELECT id FROM decks WHERE source_type = ? AND source_id = ? AND id != ? AND deleted_at IS NULL",
      row.source_type as string,
      row.source_id as string,
      row.id as string,
    );
    if (mine) {
      await db.runAsync("UPDATE decks SET id = ? WHERE id = ?", row.id as string, mine.id);
      await db.runAsync("UPDATE cards SET deck_id = ? WHERE deck_id = ?", row.id as string, mine.id);
      return true;
    }
  }
  if (table === "cards") {
    const mine = await db.getFirstAsync<{ id: string }>(
      "SELECT id FROM cards WHERE deck_id = ? AND source_key = ? AND id != ?",
      row.deck_id as string,
      row.source_key as string,
      row.id as string,
    );
    if (mine) {
      await db.runAsync("UPDATE cards SET id = ? WHERE id = ?", row.id as string, mine.id);
      await db.runAsync(
        "UPDATE review_logs SET card_id = ? WHERE card_id = ?",
        row.id as string,
        mine.id,
      );
      return true;
    }
  }
  return false;
}

// 따로 가져온 두 벌을 합칠 때는 고친 시각이 아니라 복습을 더 한 쪽을 남깁니다.
// (나중에 가져온 쪽이 updated_at 은 더 늦어서, 시각으로 고르면 복습 기록이 사라짐)
// 이 기기 것이 이기면 updated_at 을 지금으로 올려 서버로 올라가게 합니다
async function keepMoreReviewed(db: SQLiteDatabase, row: Row) {
  const local = await db.getFirstAsync<{ reps: number; last_review: string | null }>(
    "SELECT reps, last_review FROM cards WHERE id = ?",
    row.id as string,
  );
  if (!local) return;
  const pulledReview = row.last_review
    ? new Date(row.last_review as string).toISOString()
    : "";
  const pulledWins =
    (row.reps as number) > local.reps ||
    ((row.reps as number) === local.reps && pulledReview > (local.last_review ?? ""));
  if (pulledWins) await replaceRow(db, "cards", row);
  else
    await db.runAsync(
      "UPDATE cards SET updated_at = ? WHERE id = ?",
      new Date().toISOString(),
      row.id as string,
    );
}

async function applyPulled(db: SQLiteDatabase, table: Table, row: Row) {
  if (table === "review_logs") {
    await insertRow(db, table, row);
    return;
  }

  const find = () =>
    db.getFirstAsync<{ updated_at: string; deleted_at: string | null }>(
      `SELECT updated_at, deleted_at FROM ${table} WHERE id = ?`,
      row.id as string,
    );
  let local = await find();
  if (!local && (await adoptServerId(db, table, row))) {
    if (table === "cards") return keepMoreReviewed(db, row);
    local = await find();
  }
  const newer =
    !!local &&
    new Date(row.updated_at as string).toISOString() > local.updated_at;
  if (!local) await insertRow(db, table, row);
  // 한쪽만 지웠으면 고친 시각과 상관없이 지운 쪽이 이깁니다. Notion 가져오기가 단어장마다 고친 시각을 올려서,
  // 시각으로 고르면 다른 기기에서 지운 단어장이 되살아납니다(지운 것을 되돌리는 기능은 없음)
  else if (row.deleted_at && !local.deleted_at)
    await replaceRow(db, table, row);
  else if (!row.deleted_at && local.deleted_at) {
    // 서버에서 되살아났으면 고친 시각을 지금으로 올려 지운 것이 다시 올라가게 합니다
    if (newer)
      await db.runAsync(
        `UPDATE ${table} SET updated_at = ? WHERE id = ?`,
        new Date().toISOString(),
        row.id as string,
      );
  } else if (newer) await replaceRow(db, table, row);
}

async function pull(db: SQLiteDatabase, userId: string, table: Table) {
  let since = getSetting(receivedKey(userId, table)) ?? "1970-01-01T00:00:00Z";
  let count = 0;
  for (;;) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      // 받는 사이 다른 계정으로 바뀌었으면 아무 줄도 오지 않습니다(그 계정 줄을 이 저장소에 넣지 않게)
      .eq("user_id", userId)
      .gt("server_updated_at", since)
      .order("server_updated_at")
      .limit(PAGE);
    if (error) throw new Error(`받기 실패(${table}): ${error.message}`);
    if (!data.length) break;
    await db.withTransactionAsync(async () => {
      for (const row of data) await applyPulled(db, table, row);
    });
    count += data.length;
    since = data[data.length - 1].server_updated_at;
    setSetting(receivedKey(userId, table), since);
    if (data.length < PAGE) break;
  }
  return count;
}

async function pushRows(db: SQLiteDatabase, userId: string, table: Table, since: string) {
  const rows = await db.getAllAsync<Row>(
    `SELECT ${COLUMNS[table].join(", ")} FROM ${table} WHERE ${CHANGED_AT[table]} > ?`,
    since,
  );
  // 누구 것인지 적어 올립니다. 올리는 사이 다른 계정으로 바뀌었으면 서버가 거절해서, 남의 계정에 들어가지 않습니다
  const mine = rows.map((row) => ({ ...fit(row), user_id: userId }));
  for (let i = 0; i < mine.length; i += BATCH) {
    const { error } = await supabase
      .from(table)
      .upsert(mine.slice(i, i + BATCH), {
        onConflict: "id",
        // 복습 기록은 더하기만(서버 규칙상 고칠 수 없음)
        ignoreDuplicates: table === "review_logs",
      });
    if (error) throw new Error(`올리기 실패(${table}): ${error.message}`);
  }
  return rows.length;
}

export type SyncSummary = { pulled: number; pushed: number; at: string };

// 다음 올리기는 이번 시작보다 이만큼 앞 시각부터 바뀐 줄을 다시 봅니다.
// 시각을 먼저 찍고 저장은 나중에 끝나는 쓰기(큰 단어장 담기, Notion 가져오기)가 올리기와 겹치면
// 그 줄이 기준보다 이른 시각으로 남아 영영 안 올라가기 때문입니다. 이미 올린 줄은 서버가 같은 시각이면 무시합니다
const PUSH_OVERLAP_MS = 10 * 60_000;

type Run = {
  db: SQLiteDatabase;
  userId: string;
  push: boolean;
  done: Promise<SyncSummary | null>;
};
// 차례를 기다리는 맞추기와, 마지막으로 줄을 선 맞추기가 끝나는 때
let waiting: Run | null = null;
let last: Promise<unknown> = Promise.resolve();

// 로그인 안 했으면 null. push 가 false 면 받기만 합니다. 한 번에 하나만 돕니다(브라우저 탭 여러 개여도 차례로).
// 기다리는 것이 있으면 함께 쓰지만, 이미 도는 것에는 끼지 않습니다: 도는 사이에 지운 단어장이 안 올라갔는데 끝난 줄 알게 됩니다
export async function syncNow(db: SQLiteDatabase, push = true) {
  // 로그인부터 확인합니다. 로그인하기 전에 시작한 맞추기(할 일이 없음)를 로그인한 뒤의 맞추기가
  // 같은 것으로 알고 함께 끝내면, 새 기기에서 이력을 받지 않습니다
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  // 이 저장소가 지금 계정 것일 때만(계정을 바꾸는 사이 다른 사람 단어를 올리지 않게)
  if (!userId || dbOwner(db) !== userId) return null;
  if (waiting?.db === db && waiting.userId === userId) {
    waiting.push ||= push;
    return waiting.done;
  }
  const run = { db, userId, push } as Run;
  const work = async () => {
    if (waiting === run) waiting = null;
    // 차례를 기다리는 사이 계정이 바뀌었을 수 있습니다
    if (dbOwner(db) !== userId) return null;
    const startedAt = new Date().toISOString();
    const since = getSetting(key(userId, "pushed")) ?? "";
    let pulled = 0;
    let pushed = 0;
    // 받기를 먼저 해야 같은 단어의 id 가 서버 것으로 맞춰진 뒤 올라갑니다.
    // 표 순서도 단어장 → 카드 → 복습 기록(서버의 참조 순서)
    for (const table of TABLES) pulled += await pull(db, userId, table);
    if (run.push) {
      for (const table of TABLES)
        pushed += await pushRows(db, userId, table, since);
      setSetting(
        key(userId, "pushed"),
        new Date(Date.parse(startedAt) - PUSH_OVERLAP_MS).toISOString(),
      );
    }
    setSetting(LAST_AT, startedAt);
    return { pulled, pushed, at: startedAt };
  };
  waiting = run;
  run.done = last.then(() => oneTabAtATime("sync", work));
  last = run.done.catch(() => undefined);
  return run.done;
}

// 저장소 파일이 새로 만들어졌을 때 부릅니다(처음이거나, 브라우저가 파일만 지우고 설정은 남긴 경우).
// 받았다는 표시가 남아 있으면 그 뒤에 바뀐 것만 받아 단어가 빠지고, Notion 가져오기가 빠진 단어를 새 단어로 또 올립니다
export function receiveAgain(db: SQLiteDatabase) {
  for (const table of TABLES)
    removeSetting(receivedKey(dbOwner(db) ?? "", table));
  removeSetting(LAST_AT);
}

// 다음 맞추기 때 이 저장소를 처음부터 다시 올립니다(이미 있는 줄은 서버가 무시함).
// 복습 기록은 푼 시각으로 골라 올려서, 늦게 더한 예전 기록은 이렇게 해야 올라갑니다
export const uploadAgain = (db: SQLiteDatabase) =>
  removeSetting(key(dbOwner(db) ?? "", "pushed"));

export const lastSyncAt = () => getSetting(LAST_AT);
