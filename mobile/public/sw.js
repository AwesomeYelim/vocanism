// 웹 매일 알림만 받는 서비스 워커(/app/sw.js, 등록은 src/review/reminder.web.ts).
// 화면 파일 요청(fetch)은 가로채지 않고 아무것도 저장하지 않습니다: 배포 뒤 새 판을 받는 흐름(_layout.tsx)을 건드리지 않게
self.addEventListener("install", () => self.skipWaiting());

// 받은 푸시는 매번 알림으로 띄웁니다(Safari 는 띄우지 않으면 알림 권한을 거둡니다)
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data.text() };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "오늘의 복습", {
      body: data.body || "",
      icon: "/app/apple-touch-icon.png",
      tag: data.tag || "daily",
    }),
  );
});

// 알림을 누르면 열려 있는 앱 창으로, 없으면 새로 엽니다
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((list) => {
        const open = list.find((c) =>
          new URL(c.url).pathname.startsWith("/app"),
        );
        return open ? open.focus() : self.clients.openWindow("/app");
      }),
  );
});
