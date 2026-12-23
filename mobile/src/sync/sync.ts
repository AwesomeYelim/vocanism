import * as Linking from "expo-linking";
import { router } from "expo-router";
import type { SQLiteDatabase } from "expo-sqlite";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";

import { oneTabAtATime } from "@/db/shared-db";
import { beforeSignOut } from "@/review/reminder";
import { dbOwner } from "@/sync/account-db";
import { supabase } from "@/sync/supabase";
import { getSetting, removeSetting, setSetting } from "@/settings";

// 기기(SQLite)가 주 저장소이고, 로그인하면 Supabase 와 바뀐 줄만 주고받습니다.
// 1) 받기: 서버에서 마지막으로 받은 뒤 바뀐 줄(server_updated_at)을 받아, 더 나중에 고친 쪽(updated_at)을 남김
// 2) 올리기: 마지막으로 올린 뒤 이 기기에서 바뀐 줄(updated_at)을 올림(서버도 더 나중 것만 반영)
// 같은 Notion 토글·같은 단어를 두 기기가 따로 가져와 id 가 다르면, 받을 때 이 기기의 id 를 서버 id 로 바꿔 하나로 합칩니다

type Table = "decks" | "cards" | "review_logs";
type Row = Record<string, unknown>;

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
const PAGE = 1000;
const BATCH = 500;

const key = (userId: string, name: string) => `sync:${userId}:${name}`;

const toLocal = (table: Table, row: Row) =>
  COLUMNS[table].map((col) => {
    const value = row[col] ?? null;
    return TIME_COLUMNS.has(col) && typeof value === "string"
      ? new Date(value).toISOString()
      : value;
  }) as (string | number | null)[];

const placeholders = (n: number) => Array(n).fill("?").join(", ");

async function insertRow(db: SQLiteDatabase, table: Table, row: Row) {
  await db.runAsync(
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
  if (table === "decks" && row.source_id) {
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
  if (table === "review_logs") return insertRow(db, table, row);

  let local = await db.getFirstAsync<{ updated_at: string }>(
    `SELECT updated_at FROM ${table} WHERE id = ?`,
    row.id as string,
  );
  if (!local && (await adoptServerId(db, table, row))) {
    if (table === "cards") return keepMoreReviewed(db, row);
    local = await db.getFirstAsync<{ updated_at: string }>(
      `SELECT updated_at FROM ${table} WHERE id = ?`,
      row.id as string,
    );
  }
  const pulledAt = new Date(row.updated_at as string).toISOString();
  if (!local) await insertRow(db, table, row);
  else if (pulledAt > local.updated_at) await replaceRow(db, table, row);
}

async function pull(db: SQLiteDatabase, userId: string, table: Table) {
  let since = getSetting(key(userId, `pulled:${table}`)) ?? "1970-01-01T00:00:00Z";
  let count = 0;
  for (;;) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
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
    setSetting(key(userId, `pulled:${table}`), since);
    if (data.length < PAGE) break;
  }
  return count;
}

async function push(db: SQLiteDatabase, userId: string, table: Table, since: string) {
  const rows = await db.getAllAsync<Row>(
    `SELECT ${COLUMNS[table].join(", ")} FROM ${table} WHERE ${CHANGED_AT[table]} > ?`,
    since,
  );
  for (let i = 0; i < rows.length; i += BATCH) {
    const { error } = await supabase
      .from(table)
      .upsert(rows.slice(i, i + BATCH), {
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

let running: Promise<SyncSummary | null> | null = null;

// 로그인 안 했으면 null. 한 번에 하나만 돕니다(브라우저 탭 여러 개여도 차례로)
export function syncNow(db: SQLiteDatabase) {
  running ??= oneTabAtATime("sync", async () => {
    try {
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user.id;
      if (!userId) return null;
      // 이 저장소가 지금 계정 것일 때만(계정을 바꾸는 사이 다른 사람 단어를 올리지 않게)
      if (dbOwner(db) !== userId) return null;

      const startedAt = new Date().toISOString();
      const since = getSetting(key(userId, "pushed")) ?? "";
      let pulled = 0;
      let pushed = 0;
      // 받기를 먼저 해야 같은 단어의 id 가 서버 것으로 맞춰진 뒤 올라갑니다.
      // 표 순서도 단어장 → 카드 → 복습 기록(서버의 참조 순서)
      for (const table of ["decks", "cards", "review_logs"] as const)
        pulled += await pull(db, userId, table);
      for (const table of ["decks", "cards", "review_logs"] as const)
        pushed += await push(db, userId, table, since);
      setSetting(
        key(userId, "pushed"),
        new Date(Date.parse(startedAt) - PUSH_OVERLAP_MS).toISOString(),
      );
      setSetting("sync:lastAt", startedAt);
      return { pulled, pushed, at: startedAt };
    } finally {
      running = null;
    }
  });
  return running;
}

export const lastSyncAt = () => getSetting("sync:lastAt");

// 이메일·비밀번호 로그인. Supabase 기본 메일은 템플릿을 못 고쳐(자체 SMTP 필요) 코드 방식 대신 씁니다
export async function signIn(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
}

// 처음 쓰는 이메일이면 가입. 메일 확인을 켜 둔 프로젝트면 로그인 상태가 아직 없습니다
export async function signUp(email: string, password: string) {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw new Error(error.message);
  if (!data.session)
    throw new Error("가입 확인 메일의 링크를 누른 뒤 다시 로그인해 주세요");
}

// Google 로그인. 웹은 Google 화면으로 갔다가 /app?code=… 로 돌아와 finishGoogleRedirect 가 마무리하고,
// 폰 앱은 앱 안 브라우저로 열어 돌아온 code 로 바로 로그인합니다. 폰 앱에서 로그인했으면 true
export async function signInWithGoogle() {
  if (Platform.OS === "web") {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/app` },
    });
    if (error) throw new Error(error.message);
    return false;
  }
  const redirectTo = Linking.createURL("login");
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error || !data.url)
    throw new Error(error?.message ?? "Google 로그인 주소를 받지 못했어요");
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== "success") return false;
  await exchangeCode(new URL(result.url).searchParams);
  return true;
}

// 웹: Google 로그인에서 돌아온 주소(?code= 또는 ?error_description=)를 로그인으로 바꾸고,
// 다시 열 때 또 시도하지 않게 주소에서 지웁니다(화면 이동기가 처음 주소를 다시 쓰므로 이동기로 지움).
// 돌아오는 곳이 첫 화면이라 첫 화면이 부릅니다. 로그인되면 _layout 의 구독이 그 계정 저장소로 바꿉니다
export async function finishGoogleRedirect() {
  if (Platform.OS !== "web") return;
  const params = new URLSearchParams(window.location.search);
  if (!params.has("code") && !params.has("error_description")) return;
  try {
    await exchangeCode(params);
  } finally {
    router.setParams({ code: undefined, error: undefined, error_description: undefined });
  }
}

async function exchangeCode(params: URLSearchParams) {
  const failure = params.get("error_description");
  if (failure) throw new Error(failure);
  const code = params.get("code");
  if (!code) throw new Error("Google 로그인 결과를 받지 못했어요");
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) throw new Error(error.message);
}

export async function currentEmail() {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.email ?? null;
}

// 로그아웃해도 이 기기의 단어·기록은 그대로 둡니다.
// 이 기기만 로그아웃합니다(기본값은 같은 계정의 모든 기기라, 다른 기기가 한 시간 안에 빈 저장소로 바뀜).
// local 은 서버에 닿지 않아도 이 기기 세션을 먼저 지웁니다
export async function signOut() {
  // 웹은 이 기기 매일 알림도 끕니다(로그인한 계정 것이라). 못 꺼도 로그아웃은 합니다
  await beforeSignOut().catch(() => undefined);
  await supabase.auth.signOut({ scope: "local" });
  removeSetting("sync:lastAt");
}
