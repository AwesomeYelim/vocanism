import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";

import { useDb } from "@/db/shared-db";
import { messageOf } from "@/error-message";
import { syncAllNotion } from "@/import/notion-sync";
import { scheduleReminders } from "@/review/reminder";
import { dbOwner } from "@/sync/account-db";
import { type Account, currentAccount, watchAccount } from "@/sync/login";
import { lastSyncAt, syncNow } from "@/sync/sync";

// 화면을 보고 있는 동안 이 간격으로 서버를 다시 봅니다(다른 기기에서 지우거나 외운 것이 새로고침 없이 보이게)
const WATCH_MS = 20_000;

// 지금 계정. lost: 로그아웃하지 않았는데 로그인이 풀렸음(오래 안 열었거나 비밀번호를 바꿈). 단어는 이 기기에 그대로 있습니다
export function useAccount() {
  const db = useDb();
  const [account, setAccount] = useState<Account | null>();
  useEffect(() => watchAccount(setAccount), []);
  return { account, lost: account === null && !!dbOwner(db) };
}

// 다른 기기와 맞추고 Notion 에서 새로 적은 단어를 가져옵니다. 단어나 기록이 바뀌었으면 onChange 를 부릅니다.
// 화면을 열 때, 다른 앱에 갔다 오거나 알림을 눌러 돌아왔을 때, 그리고 보고 있는 동안 저절로 맞춥니다.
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
        setNotes((n) => ({
          ...n,
          cloud: r && force ? "다른 기기와 똑같이 맞췄어요" : undefined,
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

  useFocusEffect(
    useCallback(() => {
      sync(false);
      const back = AppState.addEventListener(
        "change",
        (state) => state === "active" && sync(false),
      );
      // 받기만 합니다(이 기기에서 바뀐 것은 바꾼 자리에서 올립니다). 잠깐 실패해도 다음 차례에 다시 봅니다
      const watch = setInterval(() => {
        if (AppState.currentState !== "active") return;
        syncNow(db, false).then(
          (r) => r?.pulled && onChange(),
          () => undefined,
        );
      }, WATCH_MS);
      return () => {
        back.remove();
        clearInterval(watch);
      };
    }, [db, onChange, sync]),
  );

  return { receiving, notes, sync };
}
