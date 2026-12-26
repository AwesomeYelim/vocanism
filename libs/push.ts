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

// 구독 주소는 기기가 올린 값이라 그대로 믿지 않고, 브라우저 회사의 푸시 서비스로만 보냅니다
// (아무 주소나 받으면 로그인한 누군가 이 서버가 엉뚱한 곳으로 요청을 보내게 할 수 있음).
// Chrome 계열 fcm.googleapis.com(시험용 jmt17.google.com), Firefox updates.push.services.mozilla.com·*.mozaws.net,
// Safari·iPhone *.push.apple.com, Edge *.notify.windows.com
const PUSH_HOSTS = [
  'fcm.googleapis.com',
  'jmt17.google.com',
  'updates.push.services.mozilla.com',
];
const PUSH_HOST_ENDINGS = [
  '.push.apple.com',
  '.notify.windows.com',
  '.mozaws.net',
];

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

// 보내도 되는 주소(https, 기본 포트, 계정 정보 없음, 푸시 서비스 호스트)면 다시 적은 주소를 돌려주고, 아니면 오류를 냅니다.
// web-push 는 주소를 옛 방식(url.parse)으로 읽으므로, 여기서 읽은 대로 다시 적어 넘겨 둘이 다르게 읽는 틈이 없게 합니다
function pushUrl(endpoint: string) {
  let url: URL | undefined;
  try {
    url = new URL(endpoint);
  } catch {
    // 주소가 아니면 아래에서 같이 거절합니다
  }
  const host = url?.hostname ?? '';
  if (
    !url ||
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    !(
      PUSH_HOSTS.includes(host) ||
      PUSH_HOST_ENDINGS.some((end) => host.endsWith(end))
    )
  ) {
    // 주소 전체는 그 기기로 알림을 보낼 수 있는 값이라 적지 않고 호스트만 적습니다
    throw new Error(`푸시 서비스가 아닌 주소예요: ${host || '읽을 수 없음'}`);
  }
  return url.href;
}

// 알림 하나를 보냅니다. 받는 곳이 없어졌으면(404·410: 알림을 껐거나 아이콘을 지움) 'gone'
export async function sendPush(to: Target, message: Message) {
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!privateKey) throw new Error('VAPID_PRIVATE_KEY 가 없어요');
  const endpoint = pushUrl(to.endpoint);
  try {
    await webpush.sendNotification(
      { endpoint, keys: { p256dh: to.p256dh, auth: to.auth } },
      JSON.stringify(message),
      {
        vapidDetails: {
          subject: 'https://vocanism.vercel.app',
          publicKey: VAPID_PUBLIC_KEY,
          privateKey,
        },
        // Topic(아직 안 닿은 알림을 새 것으로 바꾸는 머리글)은 붙이지 않습니다. 'daily' 를 붙였을 때 Apple 이
        // 400 BadWebPushTopic 으로 거절해 iPhone 에 매일 알림이 하나도 안 갔습니다(2026-12-26).
        // 알림 간격(10시간)이 TTL 보다 길어 두 개가 함께 기다릴 일도 없습니다
        TTL: TTL_SECONDS,
        urgency: 'normal',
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
