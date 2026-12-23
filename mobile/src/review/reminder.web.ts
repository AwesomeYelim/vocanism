import type { SQLiteDatabase } from "expo-sqlite";

import { getSetting, removeSetting, setSetting } from "@/settings";

// 웹 매일 알림(웹 푸시). 폰 앱은 reminder.ts(기기 안 예약 알림)를 씁니다.
// 지금은 1단계: 시각을 누르면 이 기기가 알림을 받을 수 있는지 시험하고 시험 알림 하나를 띄웁니다.
// 구독을 서버에 저장해 매일 보내는 것은 2단계(서버·DB)에서 붙입니다
const HOUR_KEY = "reminderHour";

// 푸시 서명 키(VAPID)의 공개 쪽이라 비밀이 아닙니다. 개인 키는 서버(Vercel 환경 변수 VAPID_PRIVATE_KEY)에만 둡니다
const VAPID_PUBLIC_KEY =
  "BBmZMAU9_g1knZQNWKZa3YPlHZfAcRw1E9gpNeQDyWSNU4O3okel5tf3Ilkip_kcCT3lytuv132ogq2MiE6sq0g";

// iPhone 은 홈 화면에 추가한 웹 앱에서만 PushManager 가 있습니다
const pushAvailable =
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;
const iPhone = /iPhone|iPad/.test(navigator.userAgent);
const homeScreen =
  (navigator as { standalone?: boolean }).standalone === true ||
  window.matchMedia("(display-mode: standalone)").matches;

// 알림을 켤 수 없는 이유(켤 수 있으면 null)
const unavailable = pushAvailable
  ? null
  : iPhone && homeScreen
  ? "이 홈 화면 아이콘에서는 알림을 받을 수 없어요 (PushManager 없음)"
  : iPhone
  ? "iPhone 은 Safari 공유 → 홈 화면에 추가한 아이콘으로 열면 켤 수 있어요"
  : "이 브라우저는 알림을 받을 수 없어요";

// 첫 화면 "매일 알림" 아래에 처음부터 보이는 안내
export const reminderHint =
  unavailable ??
  "웹 알림은 시험 중이에요. 시각을 누르면 이 기기가 알림을 받을 수 있는지 확인해요";

// 칩을 누른 그 처리 안에서 곧바로 구독해야 해서(Apple), 앱을 열 때 서비스 워커를 미리 등록해 둡니다.
// 첫 주소 /app 은 서비스 워커 범위(/app/) 밖이라 navigator.serviceWorker.ready 는 끝나지 않으므로 등록 결과를 씁니다
let registration: ServiceWorkerRegistration | null = null;
let registerError: string | null = null;
if (pushAvailable)
  navigator.serviceWorker
    .register("/app/sw.js", { scope: "/app/" })
    .then(untilActive)
    .then((r) => (registration = r))
    .catch((e) => (registerError = describe(e)));

function untilActive(r: ServiceWorkerRegistration) {
  const worker = r.installing ?? r.waiting;
  if (r.active || !worker) return r;
  return new Promise<ServiceWorkerRegistration>((resolve) =>
    worker.addEventListener("statechange", () => {
      if (worker.state === "activated") resolve(r);
    }),
  );
}

const describe = (e: unknown) =>
  e instanceof Error ? `${e.name}: ${e.message}` : String(e);

// 구독에 넣는 공개 키(base64url → 바이트)
const keyBytes = (base64url: string) =>
  Uint8Array.from(atob(base64url.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
    c.charCodeAt(0),
  );

export const getReminderHour = (): number | null => {
  const saved = getSetting(HOUR_KEY);
  return saved === null ? null : Number(saved);
};

// hour 가 null 이면 알림을 끕니다. 못 켜면 ok false 와 이유(note)
export async function setReminderHour(
  _db: SQLiteDatabase,
  hour: number | null,
): Promise<{ ok: boolean; note?: string }> {
  if (hour === null) {
    removeSetting(HOUR_KEY);
    const sub = await registration?.pushManager.getSubscription();
    await sub?.unsubscribe();
    return { ok: true };
  }
  if (unavailable) return { ok: false, note: unavailable };
  if (!registration)
    return {
      ok: false,
      note: registerError
        ? `알림 준비에 실패했어요: ${registerError}`
        : "알림 준비 중이에요. 잠시 뒤 다시 눌러 주세요",
    };

  // 이 앞에서 await 하면 iPhone 이 권한을 묻지 않습니다(누른 처리 안에서 곧바로)
  let sub: PushSubscription;
  try {
    sub = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(VAPID_PUBLIC_KEY),
    });
  } catch (e) {
    return {
      ok: false,
      note:
        Notification.permission === "denied"
          ? "알림을 허용하지 않았어요. 설정 → 알림 → vocanism 에서 켤 수 있어요"
          : `알림을 켜지 못했어요: ${describe(e)}`,
    };
  }
  setSetting(HOUR_KEY, String(hour));
  await registration.showNotification("알림 시험", {
    body: "이 기기는 알림을 받을 수 있어요",
    icon: "/app/apple-touch-icon.png",
    tag: "test",
  });
  return {
    ok: true,
    note: `이 기기는 알림을 받을 수 있어요 (${
      new URL(sub.endpoint).host
    }). 매일 알림은 다음 배포부터 와요`,
  };
}

// 2단계에서 앱을 열 때마다 앞으로 7일 치 문구를 서버에 올립니다. 지금은 할 일이 없습니다
export async function scheduleReminders(_db: SQLiteDatabase) {}
