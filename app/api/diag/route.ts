import { NextResponse } from 'next/server';

// 앱이 보낸 발음 진단 글을 서버 기록에 남깁니다(잠시 넣음. mobile/src/components/speech-diag.tsx).
// 실제 iPhone 에서 듣기 문제의 소리가 안 나는 까닭을 화면을 받아 보지 않고 알기 위한 것이고, 원인을 찾으면 지웁니다.
// 기기 종류와 소리 상태만 오고, 누구인지는 받지 않습니다. 보기: vercel logs -q "diag"
export async function POST(req: Request) {
  const text = (await req.text()).slice(0, 800).replace(/\s*\n\s*/g, ' | ');
  console.log(`[diag] ${text}`);
  return new NextResponse(null, { status: 204 });
}
