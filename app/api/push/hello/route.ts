import { NextResponse } from 'next/server';

import { sendPush, supabase, type Target } from '~/libs/push';

// 앱이 이 기기의 알림 구독을 서버에 처음 올린 직후 한 번 보내 봅니다(서버 → 푸시 서버 → 이 기기까지 되는지).
// 로그인한 사용자 토큰으로 그 사람 줄만 읽으므로(RLS) 남의 기기에는 보낼 수 없습니다
export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer /, '');
  const { endpoint } = await req.json().catch(() => ({}));
  if (!token || typeof endpoint !== 'string') {
    return NextResponse.json({ message: '잘못된 요청' }, { status: 400 });
  }

  try {
    const [to] = await supabase<Target[]>(
      `push_subscriptions?select=endpoint,p256dh,auth&endpoint=eq.${encodeURIComponent(
        endpoint,
      )}`,
      {},
      token,
    );
    if (!to) {
      return NextResponse.json(
        { message: '저장된 알림 주소가 없어요' },
        { status: 404 },
      );
    }

    const result = await sendPush(to, {
      title: '알림을 켰어요',
      // 시각은 vercel.json 의 crons(한국 9시·19시)와 같게 적습니다
      body: '매일 오전 9시쯤과 저녁 7시쯤, 복습할 단어가 있으면 알려 드릴게요',
      tag: 'test',
    });
    if (result === 'gone') {
      return NextResponse.json(
        { message: '이 기기 알림 주소가 없어졌어요' },
        { status: 410 },
      );
    }
    return NextResponse.json({ message: '성공' });
  } catch (error) {
    console.error('Error during push hello:', error);
    return NextResponse.json(
      { message: error instanceof Error ? error.message : String(error) },
      { status: 502 },
    );
  }
}
