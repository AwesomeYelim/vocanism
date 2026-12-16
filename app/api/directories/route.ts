import fs from 'fs';
import path from 'path';

export const dynamic = 'force-static';

export async function GET() {
  const directoryPath = path.join(process.cwd(), 'data'); // data 폴더 경로
  const items = fs.readdirSync(directoryPath);

  // 단어장(data.json)이 있는 폴더만 돌려줍니다 (etymology 는 A~Z 파일이라 제외)
  const directories = items.filter((item) =>
    fs.existsSync(path.join(directoryPath, item, 'data.json')),
  );

  return new Response(JSON.stringify(directories), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
