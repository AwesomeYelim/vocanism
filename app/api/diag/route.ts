import { NextResponse } from 'next/server';

// 앱이 발음을 어떤 방법으로 틀었는지(mobile/src/game/speech.web.ts), 여는 데 얼마나 걸렸는지(space.web.ts) 서버 기록에 남깁니다.
// 실제 iPhone 에서 어떤지 화면을 받아 보지 않고 알기 위한 것이고, 확인하면 지웁니다.
// 단어와 누구인지는 받지 않습니다. 보기: vercel logs -q "diag"
export async function POST(req: Request) {
  const text = (await req.text()).slice(0, 800).replace(/\s*\n\s*/g, ' | ');
  console.log(`[diag] ${text}`);
  return new NextResponse(null, { status: 204 });
}
