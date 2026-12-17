import { NextResponse } from 'next/server';

// 웹(/app)에서 돌아가는 모바일 앱이 공개 Notion 페이지를 읽을 때 쓰는 중계입니다.
// 브라우저는 CORS 로 Notion 을 직접 못 부릅니다. 앱이 쓰는 두 가지만 넘겨 열린 프록시가 되지 않게 합니다
const ALLOWED = new Set(['loadPageChunk', 'syncRecordValues']);

export async function POST(
  request: Request,
  { params }: { params: Promise<{ endpoint: string }> },
) {
  const { endpoint } = await params;
  if (!ALLOWED.has(endpoint)) {
    return NextResponse.json({ message: 'not allowed' }, { status: 404 });
  }

  try {
    const res = await fetch(`https://www.notion.so/api/v3/${endpoint}`, {
      method: 'POST',
      // User-Agent 가 정확히 "node" 면 Notion 이 403 을 줍니다
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'vocanism',
      },
      body: await request.text(),
    });
    return new Response(await res.text(), {
      status: res.status,
      headers: {
        'Content-Type': res.headers.get('content-type') ?? 'application/json',
      },
    });
  } catch (error) {
    console.error('Error during notion relay:', error);
    return NextResponse.json({ message: '실패' }, { status: 502 });
  }
}
