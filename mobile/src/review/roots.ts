import { fetchEtymology, type RootWord } from "@/web-api";

// 내 단어와 어근 사전을 잇습니다.
// 사전의 예시 단어 목록(ex)에 그대로 있거나 -s·-ed·-ing·-ly 를 뗀 형태로 있을 때만 잇습니다.
// 글자가 들어 있는지만 보면 heart→hear, least→east 처럼 틀린 어근이 붙어서 쓰지 않습니다
// (Notion 단어 2,437개 중 838개에 붙음, 2026-12 확인)

const LETTERS = Array.from({ length: 26 }, (_, i) =>
  String.fromCharCode(65 + i),
);
const SUFFIXES: [string, string][] = [
  ["ies", "y"],
  ["es", ""],
  ["s", ""],
  ["ed", ""],
  ["ed", "e"],
  ["ing", ""],
  ["ing", "e"],
  ["ily", "y"],
  ["ly", ""],
];

// "tract(tract-, treat-)" → "tract"
export const rootName = (root: RootWord) =>
  root.root.split("(")[0].trim().toLowerCase();

const lemmas = (word: string) => [
  word,
  ...SUFFIXES.filter(
    ([suffix]) => word.endsWith(suffix) && word.length - suffix.length >= 3,
  ).map(([suffix, base]) => word.slice(0, -suffix.length) + base),
];

let index: Promise<Map<string, RootWord[]>> | null = null;

// 예시 단어 → 어근들. 26글자를 한 번 받아 앱이 켜져 있는 동안 씁니다
export const loadRootIndex = () =>
  (index ??= Promise.all(LETTERS.map((l) => fetchEtymology(l)))
    .then((letters) => {
      const map = new Map<string, RootWord[]>();
      for (const root of letters.flat()) {
        // 예시가 적거나 이름이 너무 짧은 어근(be, ac 등)은 거의 모든 단어에 걸려서 뺍니다
        if (Object.keys(root.ex).length < 3 || rootName(root).length < 3)
          continue;
        for (const word of Object.keys(root.ex)) {
          const key = word.toLowerCase();
          map.set(key, [...(map.get(key) ?? []), root]);
        }
      }
      return map;
    })
    .catch((e) => {
      index = null;
      throw e;
    }));

// 단어(여러 낱말이면 5글자 이상 낱말마다)의 어근. 어근 이름과 단어가 같으면(hand → hand) 뺍니다
export const rootsOf = (index: Map<string, RootWord[]>, term: string) => {
  const found = new Map<string, RootWord>();
  const words = term
    .replace(/\(.*?\)/g, "")
    .toLowerCase()
    .match(/[a-z]+/g);
  for (const word of words ?? []) {
    if (word.length < 5) continue;
    for (const lemma of lemmas(word))
      for (const root of index.get(lemma) ?? [])
        if (rootName(root) !== lemma) found.set(root.root, root);
  }
  return [...found.values()];
};
