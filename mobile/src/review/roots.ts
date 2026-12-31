import { type Piece, rootPieces } from "@/review/pieces";
import { fetchAllRoots, type RootWord } from "@/web-api";

// 내 단어와 어근 사전을 잇습니다.
// 사전의 예시 단어 목록(ex)에 그대로 있거나 -s·-ed·-ing·-ly 를 뗀 형태로 있을 때만 잇습니다.
// 글자가 들어 있는지만 보면 heart→hear, least→east 처럼 틀린 어근이 붙어서 쓰지 않습니다
// (Notion 단어 2,437개 중 838개에 붙음, 2026-12 확인)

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
  (index ??= fetchAllRoots()
    .then((roots) => {
      const map = new Map<string, RootWord[]>();
      for (const root of roots) {
        // 이름이 너무 짧은 어근(be, ac 등)은 거의 모든 단어에 걸려서 뺍니다.
        // 예시가 적은 어근은 까닭(why)이 적힌 단어만 잇습니다
        if (rootName(root).length < 3) continue;
        const many = Object.keys(root.ex).length >= 3;
        for (const word of Object.keys(root.ex)) {
          const key = word.toLowerCase();
          if (many || root.why?.[key])
            map.set(key, [...(map.get(key) ?? []), root]);
        }
      }
      return map;
    })
    .catch((e) => {
      index = null;
      throw e;
    }));

// 이 단어가 왜 이 어근인지(사전에 풀이가 있을 때만). far 는 어원은 맞지만 지금 뜻이 멀어진 단어
export const whyOf = (root: RootWord, term: string) => {
  const words = term.toLowerCase().match(/[a-z]+/g) ?? [];
  for (const word of words.flatMap(lemmas)) {
    const why = root.why?.[word];
    if (why) return { why, far: !!root.far?.includes(word) };
  }
  return null;
};

// 이으면 그 단어가 되는 어근 조각들(export → ex·port). 사전의 풀이로 나눌 수 없으면 null
export const rootPiecesOf = (
  index: Map<string, RootWord[]>,
  term: string,
): Piece[] | null => {
  const word = term.toLowerCase();
  for (const root of index.get(word) ?? []) {
    const pieces = root.why?.[word] && rootPieces(word, root.why[word]);
    if (pieces) return pieces;
  }
  return null;
};

// 단어(여러 낱말이면 낱말마다)의 어근. 어근 이름과 단어가 같으면(hand → hand) 뺍니다.
// 5글자보다 짧은 낱말은 사전에 까닭(why)이 적힌 것만 잇습니다
export const rootsOf = (index: Map<string, RootWord[]>, term: string) => {
  const found = new Map<string, RootWord>();
  const words = term
    .replace(/\(.*?\)/g, "")
    .toLowerCase()
    .match(/[a-z]+/g);
  for (const word of words ?? [])
    for (const lemma of lemmas(word))
      for (const root of index.get(lemma) ?? [])
        if (rootName(root) !== lemma && (word.length >= 5 || root.why?.[lemma]))
          found.set(root.root, root);
  // 뜻이 바로 이어지는 어근을 앞에, 뜻이 멀어진 어근을 뒤에
  return [...found.values()].sort(
    (a, b) => Number(!!whyOf(a, term)?.far) - Number(!!whyOf(b, term)?.far),
  );
};
