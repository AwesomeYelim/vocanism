import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  const { selectedText } = await req.json();

  // & # ? 같은 글자가 주소를 끊지 않게 인코딩합니다
  const apiUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
    selectedText,
  )}&langpair=en|ko`;

  try {
    const res = await fetch(apiUrl);
    const body = await res.json();
    const translated = body?.responseData?.translatedText;
    // MyMemory 는 오류(한도 초과 등)도 translatedText 에 담아 보내므로 responseStatus 로 거릅니다
    if (!res.ok || Number(body?.responseStatus) !== 200 || !translated) {
      throw new Error(`MyMemory ${body?.responseStatus ?? res.status}`);
    }

    return NextResponse.json({ message: '성공', res: translated });
  } catch (error) {
    console.error('Error during translation:', error);
    return NextResponse.json({ message: '실패', res: null }, { status: 502 });
  }
}
