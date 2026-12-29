import { randomUUID } from "expo-crypto";
import type { SQLiteDatabase } from "expo-sqlite";

import { oneTabAtATime } from "@/db/shared-db";
import { fetchNotionPage } from "@/import/notion";
import { normalizeTerm, parseEntries } from "@/import/parse-lines";

// 앱을 열 때 자동으로 다시 가져오는 간격
const AUTO_SYNC_MS = 6 * 60 * 60 * 1000;

export type SyncResult = { decks: number; added: number; updated: number };

type ExistingCard = {
  id: string;
  source_key: string;
  meaning: string;
  note: string | null;
  edited_locally: number;
};

// Notion → 앱 한 방향으로 합칩니다.
// - 새 단어: 새 카드 / 뜻·예문이 바뀜: 고치고 복습 일정은 그대로
// - Notion 에서 사라진 단어: 지우지 않음 / 앱에서 고친 카드: 덮지 않음
// - 앱에서 지운 단어장(토글)은 다시 만들지 않음
// 앱을 열 때의 자동 가져오기와 사용자가 누른 가져오기가 겹치지 않게 한 번에 하나만 돕니다
let running: Promise<unknown> = Promise.resolve();
const oneAtATime = <T>(task: () => Promise<T>) => {
  const next = running.then(task, task);
  running = next.catch(() => undefined);
  return next;
};

export const syncNotionPage = (db: SQLiteDatabase, url: string) =>
  oneAtATime(() => syncPage(db, url));

async function syncPage(db: SQLiteDatabase, url: string): Promise<SyncResult> {
  const page = await fetchNotionPage(url);
  const result: SyncResult = { decks: 0, added: 0, updated: 0 };
  const syncedAt = new Date().toISOString();
  // 새 카드의 순서: 페이지 위 토글부터, 토글 안은 줄 순서대로 (하루 새 카드 한도가 이 순서로 꺼냄)
  const base = Date.now();

  for (const [deckIndex, notionDeck] of page.decks.entries()) {
    const entries = parseEntries(notionDeck);
    if (!entries.length) continue;

    await db.withTransactionAsync(async () => {
      const found = await db.getFirstAsync<{
        id: string;
        deleted_at: string | null;
      }>(
        "SELECT id, deleted_at FROM decks WHERE source_type = 'notion' AND source_id = ?",
        notionDeck.id,
      );
      if (found?.deleted_at) return;

      let deckId = found?.id;
      if (deckId) {
        await db.runAsync(
          "UPDATE decks SET title = ?, source_url = ?, last_synced_at = ?, updated_at = ? WHERE id = ?",
          notionDeck.title,
          url,
          syncedAt,
          syncedAt,
          deckId,
        );
      } else {
        deckId = randomUUID();
        await db.runAsync(
          `INSERT INTO decks (id, title, source_type, source_url, source_id, last_synced_at, created_at, updated_at)
           VALUES (?, ?, 'notion', ?, ?, ?, ?, ?)`,
          deckId,
          notionDeck.title,
          url,
          notionDeck.id,
          syncedAt,
          new Date(base + deckIndex * 10_000).toISOString(),
          syncedAt,
        );
      }
      result.decks++;

      const existing = new Map(
        (
          await db.getAllAsync<ExistingCard>(
            "SELECT id, source_key, meaning, note, edited_locally FROM cards WHERE deck_id = ?",
            deckId,
          )
        ).map((c) => [c.source_key, c]),
      );

      for (const [lineIndex, entry] of entries.entries()) {
        const key = normalizeTerm(entry.term);
        const card = existing.get(key);
        if (!card) {
          const createdAt = new Date(
            base + deckIndex * 10_000 + lineIndex,
          ).toISOString();
          await db.runAsync(
            `INSERT INTO cards
               (id, deck_id, term, meaning, note, source_url, source_key, needs_check,
                due, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            randomUUID(),
            deckId,
            entry.term,
            entry.meaning,
            entry.note,
            notionDeck.sourceUrl,
            key,
            entry.needsCheck ? 1 : 0,
            syncedAt,
            createdAt,
            syncedAt,
          );
          result.added++;
        } else if (
          !card.edited_locally &&
          // Notion 쪽 뜻이 비어 있으면 앱에서 채운 뜻(사전 찾기)을 지우지 않습니다
          !(!entry.meaning && card.meaning) &&
          (card.meaning !== entry.meaning || card.note !== entry.note)
        ) {
          await db.runAsync(
            "UPDATE cards SET meaning = ?, note = ?, needs_check = ?, updated_at = ? WHERE id = ?",
            entry.meaning,
            entry.note,
            entry.needsCheck ? 1 : 0,
            syncedAt,
            card.id,
          );
          result.updated++;
        }
      }
    });
  }
  return result;
}

// 가져온 적 있는 Notion 페이지들
export async function notionSources(db: SQLiteDatabase) {
  return db.getAllAsync<{ url: string; last_synced_at: string }>(
    `SELECT source_url AS url, MAX(last_synced_at) AS last_synced_at FROM decks
     WHERE source_type = 'notion' AND source_url IS NOT NULL GROUP BY source_url`,
  );
}

// force 가 아니면 마지막으로 가져온 지 6시간이 지난 페이지만. 브라우저 탭 여러 개면 차례로(같은 단어를 두 번 넣지 않게)
export function syncAllNotion(db: SQLiteDatabase, force = false) {
  return oneTabAtATime("notion", async () => {
    const total: SyncResult = { decks: 0, added: 0, updated: 0 };
    let failed: unknown;
    for (const source of await notionSources(db)) {
      const age = Date.now() - new Date(source.last_synced_at).getTime();
      if (!force && age < AUTO_SYNC_MS) continue;
      try {
        const r = await syncNotionPage(db, source.url);
        total.decks += r.decks;
        total.added += r.added;
        total.updated += r.updated;
      } catch (e) {
        // 한 페이지가 막혀도(게시를 끔, 지움) 나머지 페이지는 가져옵니다
        failed ??= e;
      }
    }
    if (failed && !total.decks) throw failed;
    return total;
  });
}
