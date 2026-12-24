import { NextResponse } from 'next/server';

import { sendPush, supabase, type Target } from '~/libs/push';

// 이 시각 문구가 없을 때(앱을 7일 넘게 안 열어 올려 둔 문구가 다 지남)
const FALLBACK = '오늘 복습할 단어를 확인해 볼까요';

// 매일 알림 보내기. Vercel 예약 작업(vercel.json 의 crons)이 알림 시각(한국 9시·19시, 세계 표준시 0시·10시)마다
// Authorization: Bearer <CRON_SECRET> 를 붙여 부릅니다. 무료 요금제라 그 시각 1시간 안 아무 때나 불립니다.
// 어느 줄에 무슨 문구를 보낼지는 DB 함수 push_due 가 지금 한국 시각으로 고르고, 같은 시각에 두 번 불려도 한 번만 줍니다
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ message: '권한 없음' }, { status: 401 });
  }

  try {
    const due = await supabase<(Target & { body: string | null })[]>(
      'rpc/push_due',
      { method: 'POST', body: JSON.stringify({ secret }) },
    );
    const results = await Promise.allSettled(
      due.map((to) =>
        sendPush(to, {
          title: '오늘의 복습',
          body: to.body ?? FALLBACK,
          tag: 'daily',
        }),
      ),
    );
    const gone = due
      .filter((_, i) => {
        const r = results[i];
        return r.status === 'fulfilled' && r.value === 'gone';
      })
      .map((to) => to.endpoint);
    const failed = results.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );
    failed.forEach((r) => console.error('push failed:', r.reason));
    if (gone.length) {
      await supabase('rpc/push_forget', {
        method: 'POST',
        body: JSON.stringify({ secret, endpoints: gone }),
      });
    }

    return NextResponse.json({
      sent: due.length - gone.length - failed.length,
      gone: gone.length,
      failed: failed.length,
    });
  } catch (error) {
    console.error('Error during push tick:', error);
    return NextResponse.json({ message: '실패' }, { status: 502 });
  }
}
