import type { SQLiteDatabase } from "expo-sqlite";

import { DAILY_NEW_LIMIT, dueAt } from "@/db/repo";

// 매일 알림 문구(폰 앱 reminder.ts 와 웹 reminder.web.ts 가 같이 씀).
// at 에 복습할 때가 된 단어 수를 넣고, 복습할 것도 새 단어도 없으면 "" (그날은 알림 없음)
export async function reminderText(db: SQLiteDatabase, at: Date) {
  const { due, fresh } = await dueAt(db, at);
  const newToday = Math.min(fresh, DAILY_NEW_LIMIT);
  if (due)
    return `복습할 단어 ${due}개가 기다려요${
      newToday ? ` · 새 단어 ${newToday}개` : ""
    }`;
  return newToday ? `새 단어 ${newToday}개를 만나 볼까요` : "";
}
