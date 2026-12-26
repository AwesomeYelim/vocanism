import type { SQLiteDatabase } from "expo-sqlite";

import { guestAdded, waitingGuest } from "@/sync/account-db";
import { insertRow, type Row, uploadAgain } from "@/sync/sync";

// 로그인 화면에서 "내 계정에 넣기"를 골랐는데 이 기기에 그 계정 저장소가 이미 있으면, 계정 저장소를 연 뒤
// 로그인 전에 모은 단어를 여기로 더합니다. 저장소를 여는 탭(_layout)이 부르고, 실패하면 다음에 열 때 다시 합니다
export async function addWaitingGuestWords(
  db: SQLiteDatabase,
  file: string,
  open: (file: string) => Promise<SQLiteDatabase>,
) {
  const guest = waitingGuest(file);
  if (!guest) return;
  const from = await open(guest);
  try {
    await copyWords(from, db);
  } finally {
    await from.closeAsync();
  }
  uploadAgain(db);
  guestAdded(file);
}

// 같은 단어장(기본 단어장·Notion 토글)은 하나로 합치고, 같은 단어가 이미 있으면 계정 쪽 기록을 둡니다
async function copyWords(from: SQLiteDatabase, to: SQLiteDatabase) {
  const now = new Date().toISOString();
  const decks = await from.getAllAsync<Row>(
    "SELECT * FROM decks WHERE deleted_at IS NULL",
  );
  const cards = await from.getAllAsync<Row>(
    "SELECT * FROM cards WHERE deleted_at IS NULL",
  );
  const logs = await from.getAllAsync<Row>("SELECT * FROM review_logs");
  await to.withTransactionAsync(async () => {
    const deckIds = new Map<unknown, unknown>();
    for (const deck of decks) {
      const same = await to.getFirstAsync<{ id: string }>(
        "SELECT id FROM decks WHERE source_type = ? AND source_id = ? AND deleted_at IS NULL",
        deck.source_type as string,
        deck.source_id as string | null,
      );
      if (!same) await insertRow(to, "decks", { ...deck, updated_at: now });
      deckIds.set(deck.id, same?.id ?? deck.id);
    }
    const added = new Set<unknown>();
    for (const card of cards) {
      const deck_id = deckIds.get(card.deck_id);
      if (!deck_id) continue;
      const row = { ...card, deck_id, updated_at: now };
      if ((await insertRow(to, "cards", row)).changes) added.add(card.id);
    }
    for (const log of logs)
      if (added.has(log.card_id)) await insertRow(to, "review_logs", log);
  });
}
