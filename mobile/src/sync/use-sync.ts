import { useCallback, useEffect, useState } from "react";

import { useDb } from "@/db/shared-db";
import { syncAllNotion } from "@/import/notion-sync";
import { scheduleReminders } from "@/review/reminder";
import { dbOwner } from "@/sync/account-db";
import { type Account, currentAccount, watchAccount } from "@/sync/login";
import { lastSyncAt, syncNow } from "@/sync/sync";

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

// 지금 계정. lost: 로그아웃하지 않았는데 로그인이 풀렸음(오래 안 열었거나 비밀번호를 바꿈). 단어는 이 기기에 그대로 있습니다
export function useAccount() {
  const db = useDb();
  const [account, setAccount] = useState<Account | null>();
  useEffect(() => watchAccount(setAccount), []);
  return { account, lost: account === null && !!dbOwner(db) };
}

// 다른 기기와 맞추고 Notion 에서 새로 적은 단어를 가져옵니다. 단어나 기록이 바뀌었으면 onChange 를 부릅니다.
// receiving: 새 기기에서 로그인한 뒤 서버의 단어와 기록을 처음 받는 중. notes: 맞춘 결과나 실패한 까닭
export function useSync(onChange: () => void) {
  const db = useDb();
  const [receiving, setReceiving] = useState(false);
  const [notes, setNotes] = useState<{ cloud?: string; notion?: string }>({});

  // 로그인했으면 다른 기기와 맞춥니다(바뀐 줄만)
  const cloud = useCallback(
    async (force: boolean) => {
      try {
        // 저장소가 열린 뒤에 맞춥니다. 열리는 중(로그인하고 돌아온 직후 등)에는 저장소 이름이 비어 있어
        // syncNow 가 이 계정 저장소가 아니라고 보고 그냥 건너뛰었습니다
        await db.getFirstAsync("SELECT 1");
        setReceiving(!!(await currentAccount()) && !lastSyncAt());
        const r = await syncNow(db);
        if (r && (r.pulled || force))
          setNotes((n) => ({
            ...n,
            cloud: `맞췄어요 · 받음 ${r.pulled} · 올림 ${r.pushed}`,
          }));
        // 받은 단어를 바로 보여 줍니다
        if (r?.pulled) onChange();
      } catch (e) {
        setNotes((n) => ({ ...n, cloud: messageOf(e) }));
      } finally {
        setReceiving(false);
      }
    },
    [db, onChange],
  );

  // 다른 기기와 먼저 맞춘 뒤 Notion 에서 가져옵니다(force 가 아니면 6시간에 한 번).
  // 먼저 맞춰야 다른 기기에서 지운 Notion 단어장을 가져오기가 되살리지 않습니다. 가져온 단어는 바로 올립니다
  const sync = useCallback(
    async (force: boolean) => {
      await cloud(force);
      let imported = false;
      try {
        const r = await syncAllNotion(db, force);
        imported = r.added + r.updated > 0;
        if (imported || force)
          setNotes((n) => ({
            ...n,
            notion: imported
              ? `Notion 에서 새 단어 ${r.added}개 · 바뀐 단어 ${r.updated}개`
              : "Notion 에 새 단어가 없어요",
          }));
      } catch (e) {
        setNotes((n) => ({ ...n, notion: messageOf(e) }));
      }
      if (imported) await cloud(false);
      onChange();
      // 복습·가져오기로 바뀐 개수로 알림 문구를 다시 잡습니다
      scheduleReminders(db).catch(() => undefined);
    },
    [db, onChange, cloud],
  );

  return { receiving, notes, sync };
}
