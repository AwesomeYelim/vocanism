import webpush from 'web-push';

// 웹 매일 알림(웹 푸시)의 서버 쪽. 구독은 Supabase 표 push_subscriptions(supabase/migrations/003_push.sql)에
// 있고, 서버는 Supabase 비밀 키 없이 공개 키로 부릅니다(보낼 곳 받기는 함수가 CRON_SECRET 을 확인)
const SUPABASE_URL = 'https://psbetvimhdordxdvftes.supabase.co';
const SUPABASE_KEY = 'sb_publishable_BNpXkcfWr4ZAc3eJXVRQLA_bkNxeI0B';

// 앱(mobile/src/review/reminder.web.ts)이 구독할 때 쓴 공개 키와 같아야 합니다.
// 개인 키는 Vercel 환경 변수 VAPID_PRIVATE_KEY 에만 둡니다
const VAPID_PUBLIC_KEY =
  'BBmZMAU9_g1knZQNWKZa3YPlHZfAcRw1E9gpNeQDyWSNU4O3okel5tf3Ilkip_kcCT3lytuv132ogq2MiE6sq0g';

// 기기가 꺼져 있으면 푸시 서버가 이만큼만 들고 있다가 버립니다(늦은 밤에 한참 지난 알림이 오지 않게)
const TTL_SECONDS = 4 * 3600;

export type Target = { endpoint: string; p256dh: string; auth: string };
type Message = { title: string; body: string; tag: string };

// Supabase 표·함수(rpc/…) 부르기. token 을 주면 그 사용자로(RLS), 없으면 공개 키(anon)로
export async function supabase<T>(
  path: string,
  init: RequestInit = {},
  token?: string,
): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SUPABASE_KEY,
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    cache: 'no-store',
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${text}`);
  return (text ? JSON.parse(text) : null) as T;
}

// 알림 하나를 보냅니다. 받는 곳이 없어졌으면(404·410: 알림을 껐거나 아이콘을 지움) 'gone'
export async function sendPush(to: Target, message: Message) {
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!privateKey) throw new Error('VAPID_PRIVATE_KEY 가 없어요');
  try {
    await webpush.sendNotification(
      { endpoint: to.endpoint, keys: { p256dh: to.p256dh, auth: to.auth } },
      JSON.stringify(message),
      {
        vapidDetails: {
          subject: 'https://vocanism.vercel.app',
          publicKey: VAPID_PUBLIC_KEY,
          privateKey,
        },
        TTL: TTL_SECONDS,
        urgency: 'normal',
        // 같은 종류 알림이 아직 안 닿았으면 새 것으로 바꿔 둡니다
        topic: message.tag,
      },
    );
    return 'sent';
  } catch (error) {
    if (!(error instanceof webpush.WebPushError)) throw error;
    if (error.statusCode === 404 || error.statusCode === 410) return 'gone';
    // 오류 글은 "Received unexpected response code" 뿐이라, 화면 안내·로그에 이유가 보이게 상태와 답을 붙입니다
    const reply = String(error.body ?? '').slice(0, 200);
    throw new Error(`푸시 서버 ${error.statusCode}: ${reply}`);
  }
}
