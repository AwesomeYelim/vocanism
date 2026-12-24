import type { SQLiteDatabase } from "expo-sqlite";

import { DAILY_NEW_LIMIT, dueAt, localDay, newCardsSeenToday } from "@/db/repo";

// 매일 알림 시각(오전 9시, 저녁 7시). 누구나 같고 고를 수 없습니다. 폰 앱은 기기 시간, 웹은 한국 시간입니다
// (웹은 서버 예약 작업이 이 시각에 불려야 해서 vercel.json 의 crons 에도 같은 시각이 있어야 함)
export const REMINDER_HOURS = [9, 19];

// 매일 알림 문구(폰 앱 reminder.ts 와 웹 reminder.web.ts 가 같이 씀).
// at 에 복습할 때가 된 단어 수를 넣고, 복습할 것도 새 단어도 없으면 "" (그때는 알림 없음)
export async function reminderText(db: SQLiteDatabase, at: Date) {
  const { due, fresh } = await dueAt(db, at);
  // 오늘 알림이면 오늘 이미 본 새 단어만큼 뺍니다(아침에 다 봤는데 저녁 알림이 새 단어를 또 권하지 않게)
  const seen =
    localDay(at) === localDay(new Date()) ? await newCardsSeenToday(db) : 0;
  const newToday = Math.max(0, Math.min(fresh, DAILY_NEW_LIMIT - seen));
  if (due)
    return `복습할 단어 ${due}개가 기다려요${
      newToday ? ` · 새 단어 ${newToday}개` : ""
    }`;
  return newToday ? `새 단어 ${newToday}개를 만나 볼까요` : "";
}
