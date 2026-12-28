import { NextResponse } from 'next/server';
import { readAloud } from '~/libs/voice';

// 처음 부를 때 모델을 여느라 오래 걸립니다(기본 10초에 끊긴 적이 있음)
export const maxDuration = 60;

// 앱이 읽는 것은 단어와 짧은 표현이라 이보다 긴 글은 받지 않습니다(그런 글은 기기의 음성 합성으로 읽음)
const MAX_LENGTH = 80;

// 단어장에 적는 줄임말과 기호는 말로 풀거나 뺍니다
const toWords = (text: string) =>
  text
    .replace(/\bsb\b/g, 'somebody')
    .replace(/\bsth\b/g, 'something')
    .replace(/[~…/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// 영어 단어를 읽은 소리 파일. 같은 단어는 다시 만들지 않게 서버 앞단(CDN)과 기기에 오래 둡니다
export async function GET(req: Request) {
  const text = toWords(new URL(req.url).searchParams.get('text') ?? '');
  if (!/[a-z]/i.test(text) || text.length > MAX_LENGTH)
    return NextResponse.json({ message: '실패' }, { status: 400 });
  try {
    return new NextResponse(new Uint8Array(await readAloud(text)), {
      headers: {
        'Content-Type': 'audio/wav',
        'Cache-Control':
          'public, max-age=31536000, s-maxage=31536000, immutable',
      },
    });
  } catch (error) {
    console.error('Error during speech:', error);
    return NextResponse.json({ message: '실패' }, { status: 500 });
  }
}
