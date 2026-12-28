import { NextResponse } from 'next/server';
import { getEtymology } from '~/service/words';

// 어근 사전 한 글자분(data/etymology/A.json ~ Z.json). 모바일 앱의 어근 사전이 씁니다
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const letter = (searchParams.get('letter') || 'A').toUpperCase();

  const res = getEtymology(letter);
  if (!res) {
    return NextResponse.json({ status: 404, res: [] }, { status: 404 });
  }

  return NextResponse.json({ status: 200, res });
}
