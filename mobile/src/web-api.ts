// 웹(vocanism.vercel.app)에 있는 어근 사전·숙어·단어장 데이터를 받아 옵니다.
// 브라우저에서는 앱이 웹과 같은 사이트(/app)에 있어서 /api 를 바로 부릅니다 (개발 중에는 metro.config.js 가 중계)
const API =
  typeof document === "undefined"
    ? "https://vocanism.vercel.app/api"
    : "/api";

export type RootWord = {
  rank: number;
  root: string;
  meaning: string[];
  origin: string[];
  from: string;
  ex: Record<string, string>;
  // 예시 단어가 왜 이 어근인지: "con(함께) + struct(세우다) → 쌓아 세우다"
  why?: Record<string, string>;
  // 어원은 맞지만 지금 뜻이 어근 뜻에서 멀어진 단어
  far?: string[];
};

// [단어, 뜻·예문 줄들]
export type Entry = [string, string[]];

// 파일이 바뀌지 않는 데이터라 앱이 켜져 있는 동안은 한 번만 받습니다
const cache = new Map<string, Promise<unknown>>();

const getJson = <T>(path: string): Promise<T> => {
  const hit = cache.get(path);
  if (hit) return hit as Promise<T>;
  const request = fetch(`${API}${path}`).then(async (res) => {
    if (!res.ok) throw new Error(`불러오지 못했어요 (${res.status})`);
    return res.json();
  });
  // 실패한 요청은 다음에 다시 시도하도록 지웁니다
  request.catch(() => cache.delete(path));
  cache.set(path, request);
  return request as Promise<T>;
};

// 사전 파일에는 뜻·유래가 목록이 아니라 글자 하나이거나 비어 있는 어근이 있어(1,248개 중 110개) 목록으로 맞춥니다
const asList = (value: unknown) =>
  Array.isArray(value) ? value.map(String) : value ? [String(value)] : [];

export const fetchEtymology = async (letter: string) =>
  (await getJson<{ res: RootWord[] }>(`/etymology?letter=${letter}`)).res.map(
    (root) => ({
      ...root,
      meaning: asList(root.meaning),
      origin: asList(root.origin),
    }),
  );

export const LETTERS = Array.from({ length: 26 }, (_, i) =>
  String.fromCharCode(65 + i),
);
// 26글자 전부
export const fetchAllRoots = async () =>
  (await Promise.all(LETTERS.map(fetchEtymology))).flat();

export const fetchDirectories = () => getJson<string[]>("/directories");

export const fetchEntries = async (dir: string) =>
  Object.entries(
    (await getJson<{ res: Record<string, string[]> }>(`/words?dir=${dir}`))
      .res,
  ) as Entry[];

// 웹과 같은 규칙: 날짜마다 하나씩 돌아가며 고릅니다
export const indexOfToday = (length: number) => {
  const now = new Date();
  const dayOfYear = Math.floor(
    (+now - +new Date(now.getFullYear(), 0, 0)) / 86400000,
  );
  return dayOfYear % length;
};

// 단어 뜻 찾기: 웹 단어장·어근 사전에서 먼저, 없으면 번역(MyMemory). 못 찾으면 null
export const lookupMeaning = async (word: string) => {
  try {
    const body = await getJson<{ meanings: string[] }>(
      `/lookup?word=${encodeURIComponent(word)}`,
    );
    const meaning = body.meanings?.[0]?.trim();
    // 번역이 못 하면 단어를 그대로 돌려줄 때가 있어 그건 뜻으로 치지 않습니다
    return meaning && meaning.toLowerCase() !== word.toLowerCase()
      ? meaning
      : null;
  } catch {
    return null;
  }
};

// 고른 문장·구절 번역 (웹의 드래그 번역과 같은 /api/trans). 못 하면 null
export const translate = async (text: string) => {
  try {
    const res = await fetch(`${API}/trans`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ selectedText: text }),
    });
    const body = await res.json();
    return (body.res as string | null) || null;
  } catch {
    return null;
  }
};
