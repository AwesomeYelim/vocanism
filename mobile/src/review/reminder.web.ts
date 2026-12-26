import type { SQLiteDatabase } from "expo-sqlite";

import { REMINDER_HOURS, reminderText } from "@/review/reminder-text";
import { getSetting, setSetting } from "@/settings";
import { dbOwner } from "@/sync/account-db";
import { supabase } from "@/sync/supabase";

// 웹 매일 알림(웹 푸시). 폰 앱은 reminder.ts(기기 안 예약 알림)를 씁니다.
// 켜고 끄거나 시각을 고르는 화면은 없습니다. 로그인한 기기는 구독과 앞으로 7일 치 문구를
// 서버(Supabase push_subscriptions)에 올리고, 서버(app/api/push/tick)가 매일 REMINDER_HOURS 시(한국 시간)에 보냅니다.
// 문구는 앱을 열 때마다 새로 올립니다. 구독은 로그인한 계정 것이라 로그아웃하면 풉니다
const DAYS_AHEAD = 7;
// 시험 알림을 이미 보낸 구독 주소(이 기기에 저장). 서버의 보내는 방식을 고치면 숫자를 올려 한 번 더 보내 봅니다
const GREETED_KEY = "reminder:greeted2";

// 푸시 서명 키(VAPID)의 공개 쪽이라 비밀이 아닙니다(서버 libs/push.ts 와 같은 값).
// 개인 키는 서버(Vercel 환경 변수 VAPID_PRIVATE_KEY)에만 둡니다
const VAPID_PUBLIC_KEY =
  "BBmZMAU9_g1knZQNWKZa3YPlHZfAcRw1E9gpNeQDyWSNU4O3okel5tf3Ilkip_kcCT3lytuv132ogq2MiE6sq0g";

// 서버가 한국 시간으로 보내서 날짜·시각도 한국 시간(+9시간, 서머타임 없음)으로 셉니다
const KST_MS = 9 * 3600_000;
const DAY_MS = 24 * 3600_000;

// iPhone 은 홈 화면에 추가한 웹 앱에서만 PushManager 가 있습니다(Safari 탭에서는 알림이 없음)
const pushAvailable =
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

// 로그인한 계정(구독하고 올리는 것은 로그인했을 때만)
let userId: string | null = null;
supabase.auth.onAuthStateChange((_event, session) => {
  userId = session?.user.id ?? null;
});

// 앱을 열 때 서비스 워커를 등록해 둡니다(알림을 받을 수 없는 기기이거나 등록에 실패하면 null).
// 첫 주소 /app 은 서비스 워커 범위(/app/) 밖이라 navigator.serviceWorker.ready 는 끝나지 않으므로 등록 결과를 씁니다
const registered: Promise<ServiceWorkerRegistration | null> = pushAvailable
  ? navigator.serviceWorker
      .register("/app/sw.js", { scope: "/app/" })
      .then(untilActive)
      .catch(() => null)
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

// 구독에 넣는 공개 키(base64url → 바이트)
const keyBytes = (base64url: string) =>
  Uint8Array.from(atob(base64url.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
    c.charCodeAt(0),
  );

// 권한을 아직 묻지 않은 기기에서는 권한부터 묻습니다
const subscribe = (r: ServiceWorkerRegistration) =>
  r.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: keyBytes(VAPID_PUBLIC_KEY),
  });

// 첫 화면이 열릴 때와 복습을 끝냈을 때 부릅니다. 로그인한 기기에 구독이 없으면 만들고,
// 7일 치 문구를 새로 올립니다(7일 넘게 안 열면 숫자 없는 문구가 감)
export async function scheduleReminders(db: SQLiteDatabase) {
  const r = await registered;
  if (!r || !userId) return;
  if (Notification.permission === "default") return askOnNextTap(r, db);
  if (Notification.permission !== "granted") return;
  // 이미 허용한 기기는 누르지 않아도 구독됩니다(로그아웃했다가 다시 로그인했을 때)
  const sub = (await r.pushManager.getSubscription()) ?? (await subscribe(r));
  if (await upload(db, sub)) await hello(sub);
}

// 권한은 누른 처리 안에서만 물을 수 있어서(Apple), 아직 묻지 않은 기기는 다음에 화면을 누를 때 묻습니다.
// 여러 번 불리므로 한 번에 하나만 기다립니다
let waitingTap = false;
function askOnNextTap(r: ServiceWorkerRegistration, db: SQLiteDatabase) {
  if (waitingTap) return;
  waitingTap = true;
  const onTap = async () => {
    waitingTap = false;
    try {
      // 이 앞에서 await 하면 iPhone 이 권한을 묻지 않습니다(누른 처리 안에서 곧바로)
      const sub = await subscribe(r);
      if (await upload(db, sub)) await hello(sub);
    } catch {
      // 허용하지 않았으면 그대로 둡니다. 나중에 기기 설정에서 허용하면 다음에 앱을 열 때 구독합니다
    }
  };
  document.addEventListener("click", onTap, { capture: true, once: true });
}

// 로그아웃 전에 부릅니다(로그인해 있어야 서버 줄을 지울 수 있음). 다음 사람에게 앞 계정 알림이 가지 않게
// 서버 줄을 지우고 구독을 풉니다(줄을 못 지워도 구독을 풀면 다음에 보낼 때 410 으로 지워짐)
export async function beforeSignOut() {
  // 하고 있던 올리기가 로그아웃하는 계정으로 다시 저장하지 않게 먼저 비웁니다
  userId = null;
  const sub = await (await registered)?.pushManager.getSubscription();
  if (!sub) return;
  await supabase
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}

// 이 기기 구독과 앞으로 7일 치 문구를 올립니다. 올렸으면 true.
// 문구는 알림 칸("한국 날짜T시", 예: 2026-12-25T09)마다 하나이고, 복습할 게 없는 칸은 "" 입니다
// (서버 함수 push_due 가 같은 모양으로 지금 칸을 찾습니다: supabase/migrations/004_push_fixed_hours.sql)
async function upload(db: SQLiteDatabase, sub: PushSubscription) {
  // 지금 계정의 저장소일 때만(계정을 바꾸는 사이 앞 사람 단어 수를 올리지 않게)
  if (!userId || dbOwner(db) !== userId) return false;
  const now = Date.now();
  const messages: Record<string, string> = {};
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const day = new Date(now + KST_MS + i * DAY_MS).toISOString().slice(0, 10);
    for (const hour of REMINDER_HOURS) {
      const slot = `${day}T${String(hour).padStart(2, "0")}`;
      messages[slot] = await reminderText(db, new Date(`${slot}:00:00+09:00`));
    }
  }
  // 다른 계정이 이 기기 구독을 쓰고 있으면 저장되지 않아 true 가 오지 않습니다
  const { data } = await supabase.rpc("push_save", {
    sub: sub.toJSON(),
    messages,
  });
  return data === true;
}

// 구독을 서버에 처음 올린 직후 서버에서 알림을 하나 보냅니다(서버 → 푸시 서버 → 이 기기까지 되는지, 몇 시에 오는지 알려 줌).
// 구독마다 한 번만 보내고, 겹쳐 불려도 두 번 보내지 않게 보내기 전에 적어 둡니다
async function hello(sub: PushSubscription) {
  if (getSetting(GREETED_KEY) === sub.endpoint) return;
  setSetting(GREETED_KEY, sub.endpoint);
  const { data } = await supabase.auth.getSession();
  await fetch("/api/push/hello", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${data.session?.access_token ?? ""}`,
    },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  });
}
