import path from 'path';
import fs from 'fs';

// 어근 한 개(data/etymology/<알파벳>.json 의 항목)
export type T_Word = {
  rank: number;
  root: string;
  meaning: string[];
  origin: string[];
  from: string;
  ex: { [key: string]: string };
  // 예시 단어가 왜 이 어근인지: "con(함께) + struct(세우다) → 쌓아 세우다"
  why?: { [key: string]: string };
  // 어원은 맞지만 지금 뜻이 어근 뜻에서 멀어진 단어
  far?: string[];
};

export const readFile = (...arg: string[]) => {
  if (arg.length > 1) {
    const last = arg.pop();
    const thePath = path.join(process.cwd(), 'data', ...arg, `${last}.json`);
    const words = fs.readFileSync(thePath, 'utf-8');
    return JSON.parse(words);
  }
};

// data/ 아래 폴더 이름. 경로를 변수로 받으면 빌드가 저장소 전체(음성 모델까지)를 함수에 넣어 크기 한도를 넘습니다
export const readDirectories = () => {
  const fullPath = path.join(process.cwd(), 'data');
  const items = fs.readdirSync(fullPath);

  return items.filter((item) => {
    const itemPath = path.join(fullPath, item);
    return fs.statSync(itemPath).isDirectory();
  });
};

// 어근 파일은 data/etymology/A.json ~ Z.json 뿐이라 알파벳 한 글자만 받습니다
export const getEtymology = (letter: string): T_Word[] | null =>
  /^[A-Z]$/.test(letter) ? readFile('etymology', letter) : null;
