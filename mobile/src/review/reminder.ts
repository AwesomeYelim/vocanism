import * as Notifications from "expo-notifications";
import type { SQLiteDatabase } from "expo-sqlite";

import { REMINDER_HOURS, reminderText } from "@/review/reminder-text";

// 폰 앱의 매일 복습 알림(웹은 reminder.web.ts 의 웹 푸시). 켜고 끄거나 시각을 고르는 화면은 없고
// 매일 REMINDER_HOURS 시(기기 시간)에 울립니다. 앱을 열 때마다 앞으로 7일 치를 다시 잡고,
// 알림마다 그때 복습할 때가 된 단어 수를 문구에 넣습니다(앱을 안 열어도 7일까지는 옵니다)
const DAYS_AHEAD = 7;

// 앱을 보고 있을 때 온 알림도 위에 띄웁니다
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

// 로그아웃 전에 부릅니다. 폰 앱 알림은 로그인과 상관없이 기기 안에서 울려서 할 일이 없습니다(웹은 끔)
export async function beforeSignOut() {}

export async function scheduleReminders(db: SQLiteDatabase) {
  // 처음 열 때 권한을 묻습니다. 허용하지 않았으면 잡지 않습니다
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return;
  await Notifications.cancelAllScheduledNotificationsAsync();

  const now = new Date();
  for (let i = 0; i < DAYS_AHEAD; i++) {
    for (const hour of REMINDER_HOURS) {
      const at = new Date(now);
      at.setDate(now.getDate() + i);
      at.setHours(hour, 0, 0, 0);
      if (at <= now) continue;

      const body = await reminderText(db, at);
      if (!body) continue;
      await Notifications.scheduleNotificationAsync({
        content: { title: "오늘의 복습", body },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: at,
        },
      });
    }
  }
}
