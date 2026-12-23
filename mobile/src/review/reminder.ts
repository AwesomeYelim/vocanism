import * as Notifications from "expo-notifications";
import type { SQLiteDatabase } from "expo-sqlite";

import { reminderText } from "@/review/reminder-text";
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

// 로그아웃 전에 부릅니다. 폰 앱 알림은 로그인과 상관없이 기기 안에서 울려서 할 일이 없습니다(웹은 끔)
export async function beforeSignOut() {}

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

    const body = await reminderText(db, at);
    if (!body) continue;
    await Notifications.scheduleNotificationAsync({
      content: { title: "오늘의 복습", body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
  }
}
