import { NextResponse } from 'next/server';
import { type T_Word } from '~/app/main/[[...slug]]/page';
import { readDirectories, readFile } from '~/service/words';

type Entry = { meanings: string[]; source: string };

let index: Map<string, Entry> | null = null;

// data 의 단어장(data.json)과 어원(ex) 을 소문자 단어 → 뜻 으로 한 번만 묶어 둡니다
const buildIndex = () => {
  const map = new Map<string, Entry>();

  readDirectories('data')
    .filter((dir) => dir !== 'etymology')
    .forEach((dir) => {
      const words = readFile(dir, 'data') as { [key: string]: string[] };
      Object.entries(words).forEach(([word, values]) => {
        const key = word.toLowerCase();
        if (!map.has(key)) map.set(key, { meanings: [values[0]], source: dir });
      });
    });

  'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach((letter) => {
    (readFile('etymology', letter) as T_Word[]).forEach(({ ex }) => {
      Object.entries(ex).forEach(([word, meaning]) => {
        const key = word.toLowerCase();
        if (!map.has(key))
          map.set(key, { meanings: [meaning], source: 'etymology' });
      });
    });
  });

  return map;
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const word = (searchParams.get('word') || '').trim();

  if (!word) {
    return NextResponse.json(
      { word, meanings: [], source: null },
      { status: 400 },
    );
  }

  index = index || buildIndex();
  const found = index.get(word.toLowerCase());
  if (found) {
    return NextResponse.json({ word, ...found });
  }

  // data 에 없으면 MyMemory 번역으로 찾습니다
  try {
    const res = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
        word,
      )}&langpair=en|ko`,
    );
    const body = await res.json();
    const translated = body?.responseData?.translatedText;
    // MyMemory 는 오류(한도 초과 등)도 translatedText 에 담아 보내므로 responseStatus 로 거릅니다
    if (!res.ok || Number(body?.responseStatus) !== 200 || !translated) {
      throw new Error(`MyMemory ${body?.responseStatus ?? res.status}`);
    }

    return NextResponse.json({
      word,
      meanings: [translated],
      source: 'mymemory',
    });
  } catch (error) {
    console.error('Error during lookup:', error);
    return NextResponse.json(
      { word, meanings: [], source: null },
      { status: 502 },
    );
  }
}
