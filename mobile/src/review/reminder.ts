import * as Notifications from "expo-notifications";
import type { SQLiteDatabase } from "expo-sqlite";

import { DAILY_NEW_LIMIT, dueAt } from "@/db/repo";
import { getSetting, removeSetting, setSetting } from "@/settings";

// 폰 앱의 매일 복습 알림(웹은 reminder.web.ts 의 웹 푸시). 앱을 열 때마다 앞으로 7일 치를 다시 잡고,
// 날마다 그날 복습할 때가 된 단어 수를 문구에 넣습니다(앱을 안 열어도 7일까지는 옵니다)
const HOUR_KEY = "reminderHour";
const DAYS_AHEAD = 7;

// 첫 화면 "매일 알림" 아래 안내(웹만 있음)
export const reminderHint: string | null = null;

// 앱을 보고 있을 때 온 알림도 위에 띄웁니다
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export const getReminderHour = (): number | null => {
  const saved = getSetting(HOUR_KEY);
  return saved === null ? null : Number(saved);
};

// hour 가 null 이면 알림을 끕니다. 권한을 거절하면 ok false 와 안내(note)
export async function setReminderHour(
  db: SQLiteDatabase,
  hour: number | null,
): Promise<{ ok: boolean; note?: string }> {
  if (hour !== null) {
    const { granted } = await Notifications.requestPermissionsAsync();
    if (!granted)
      return {
        ok: false,
        note: "설정 앱에서 vocanism(Expo Go) 알림을 허용해 주세요",
      };
    setSetting(HOUR_KEY, String(hour));
  } else {
    removeSetting(HOUR_KEY);
  }
  await scheduleReminders(db);
  return { ok: true };
}

export async function scheduleReminders(db: SQLiteDatabase) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  const hour = getReminderHour();
  if (hour === null) return;

  const now = new Date();
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const at = new Date(now);
    at.setDate(now.getDate() + i);
    at.setHours(hour, 0, 0, 0);
    if (at <= now) continue;

    const { due, fresh } = await dueAt(db, at);
    const newToday = Math.min(fresh, DAILY_NEW_LIMIT);
    if (!due && !newToday) continue;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "오늘의 복습",
        body: due
          ? `복습할 단어 ${due}개가 기다려요${newToday ? ` · 새 단어 ${newToday}개` : ""}`
          : `새 단어 ${newToday}개를 만나 볼까요`,
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
  }
}
