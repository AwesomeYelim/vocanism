import type { SQLiteDatabase } from "expo-sqlite";

import { reminderText } from "@/review/reminder-text";
import { getSetting, removeSetting, setSetting } from "@/settings";
import { dbOwner } from "@/sync/account-db";
import { supabase } from "@/sync/supabase";

// 웹 매일 알림(웹 푸시). 폰 앱은 reminder.ts(기기 안 예약 알림)를 씁니다.
// 시각을 고르면 이 기기의 구독과 앞으로 7일 치 문구를 서버(Supabase push_subscriptions)에 올리고,
// 서버(app/api/push/tick)가 매일 그 시각(한국 시간)에 보냅니다. 문구는 앱을 열 때마다 새로 올립니다.
// 구독은 로그인한 계정 것이라 로그인해야 켤 수 있고, 로그아웃하면 꺼집니다
const HOUR_KEY = "reminderHour";
const DAYS_AHEAD = 7;

// 푸시 서명 키(VAPID)의 공개 쪽이라 비밀이 아닙니다(서버 libs/push.ts 와 같은 값).
// 개인 키는 서버(Vercel 환경 변수 VAPID_PRIVATE_KEY)에만 둡니다
const VAPID_PUBLIC_KEY =
  "BBmZMAU9_g1knZQNWKZa3YPlHZfAcRw1E9gpNeQDyWSNU4O3okel5tf3Ilkip_kcCT3lytuv132ogq2MiE6sq0g";

// 서버가 한국 시간으로 보내서 날짜·시각도 한국 시간(+9시간, 서머타임 없음)으로 셉니다
const KST_MS = 9 * 3600_000;
const DAY_MS = 24 * 3600_000;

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

// 첫 화면 "매일 알림" 아래에 처음부터 보이는 안내(켤 수 없을 때만)
export const reminderHint = unavailable;

// 로그인한 계정. 칩을 누른 처리 안에서는 구독 전에 기다리면 안 되어서(아래 setReminderHour) 미리 받아 둡니다
let userId: string | null = null;
supabase.auth.onAuthStateChange((_event, session) => {
  userId = session?.user.id ?? null;
});

// 칩을 누른 그 처리 안에서 곧바로 구독해야 해서(Apple), 앱을 열 때 서비스 워커를 미리 등록해 둡니다.
// 첫 주소 /app 은 서비스 워커 범위(/app/) 밖이라 navigator.serviceWorker.ready 는 끝나지 않으므로 등록 결과를 씁니다
let registration: ServiceWorkerRegistration | null = null;
let registerError: string | null = null;
const registered: Promise<ServiceWorkerRegistration | null> = pushAvailable
  ? navigator.serviceWorker
      .register("/app/sw.js", { scope: "/app/" })
      .then(untilActive)
      .then((r) => (registration = r))
      .catch((e) => {
        registerError = describe(e);
        return null;
      })
  : Promise.resolve(null);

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
  db: SQLiteDatabase,
  hour: number | null,
): Promise<{ ok: boolean; note?: string }> {
  if (hour === null) {
    await turnOff();
    return { ok: true };
  }
  if (unavailable) return { ok: false, note: unavailable };
  if (!userId)
    return { ok: false, note: "로그인하면 매일 알림을 켤 수 있어요" };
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
  const failed = await upload(db, sub, hour, true);
  if (failed) return { ok: false, note: `알림을 켜지 못했어요: ${failed}` };
  setSetting(HOUR_KEY, String(hour));
  return { ok: true, note: await hello(sub) };
}

// 앱을 열 때마다(맞추기 뒤) 7일 치 문구를 새로 올립니다(7일 넘게 안 열면 숫자 없는 문구가 감)
export async function scheduleReminders(db: SQLiteDatabase) {
  const hour = getReminderHour();
  if (hour === null) return;
  const sub = await (await registered)?.pushManager.getSubscription();
  if (sub) await upload(db, sub, hour, false);
}

// 로그아웃 전에 부릅니다(로그인해 있어야 서버 줄을 지울 수 있음). 다음 사람에게 앞 계정 알림이 가지 않게 끕니다
export async function beforeSignOut() {
  if (getReminderHour() !== null) await turnOff();
}

// 이 기기 구독과 앞으로 7일 치 문구(한국 날짜 → 문구, 복습할 게 없는 날은 "")를 올립니다.
// reset 은 칩을 눌렀을 때(오늘 이미 보냈어도 새 시각에 또 보냄). 못 올리면 이유
async function upload(
  db: SQLiteDatabase,
  sub: PushSubscription,
  hour: number,
  reset: boolean,
) {
  // 지금 계정의 저장소일 때만(계정을 바꾸는 사이 앞 사람 단어 수를 올리지 않게)
  if (!userId || dbOwner(db) !== userId)
    return "로그인한 계정의 단어장을 여는 중이에요";
  const now = Date.now();
  const messages: Record<string, string> = {};
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const day = new Date(now + KST_MS + i * DAY_MS).toISOString().slice(0, 10);
    const at = new Date(`${day}T${String(hour).padStart(2, "0")}:00:00+09:00`);
    messages[day] = await reminderText(db, at);
  }
  const { data, error } = await supabase.rpc("push_save", {
    sub: sub.toJSON(),
    hour,
    messages,
    reset,
  });
  if (error) return error.message;
  return data === true ? null : "다른 계정이 이 기기 알림을 쓰고 있어요";
}

// 서버에서 시험 알림을 하나 보내 봅니다(서버 → 푸시 서버 → 이 기기까지 되는지). 결과를 안내 문구로
async function hello(sub: PushSubscription) {
  try {
    const { data } = await supabase.auth.getSession();
    const res = await fetch("/api/push/hello", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${data.session?.access_token ?? ""}`,
      },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    });
    if (res.ok) return "알림을 켰어요. 방금 시험 알림이 왔으면 준비 끝이에요";
    const body = await res.json().catch(() => null);
    return `알림은 켰지만 시험 알림을 못 보냈어요: ${
      body?.message ?? res.status
    }`;
  } catch (e) {
    return `알림은 켰지만 시험 알림을 못 보냈어요: ${describe(e)}`;
  }
}

// 알림 끄기: 서버 줄을 지우고 구독을 풉니다(줄을 못 지워도 구독을 풀면 다음에 보낼 때 410 으로 지워짐)
async function turnOff() {
  removeSetting(HOUR_KEY);
  const sub = await (await registered)?.pushManager.getSubscription();
  if (!sub) return;
  await supabase
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}
