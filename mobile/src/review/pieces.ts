// 조각을 이어 붙이는 문제(낱말 조립, 문장 만들기)의 조각을 만듭니다

// gloss 는 어근 조각의 뜻(글자로만 나눈 조각에는 없음)
export type Piece = { text: string; gloss?: string };

const MAX_PIECES = 4;
// 폰 화면의 네 칸에 한 줄로 들어가는 글자 수
const PIECE_LENGTH = 7;

// 어근 사전의 풀이 "ex(밖으로) + port(나르다) → 밖으로 실어 나르다" 에서, 이으면 바로 그 단어가 되는 조각들.
// 조각을 이어도 단어가 안 되는 풀이(사이 글자가 빠진 것 등)는 null
export function rootPieces(term: string, why: string): Piece[] | null {
  const word = term.toLowerCase();
  const pieces: Piece[] = [];
  let made = "";
  for (const [, text, gloss] of why.matchAll(/([a-z]+)\(([^()]*)\)/gi)) {
    made += text.toLowerCase();
    if (!word.startsWith(made) || text.length > PIECE_LENGTH) return null;
    // "가다 → 가게 하다" 처럼 바뀐 뜻이 적혀 있으면 지금 뜻만
    pieces.push({
      text: text.toLowerCase(),
      gloss: gloss.split("→").pop()?.trim(),
    });
    if (made === word)
      return pieces.length > 1 && pieces.length <= MAX_PIECES ? pieces : null;
  }
  return null;
}

// 소리 마디에 가깝게 나눈 글자 조각(passport → pass·port). 영어 한 낱말이 아니거나 짧으면 null
export function letterPieces(term: string): Piece[] | null {
  if (!/^[a-z]{5,16}$/i.test(term)) return null;
  const parts: string[] =
    term
      .toLowerCase()
      .match(/[^aeiouy]*[aeiouy]+(?:[^aeiouy]*$|[^aeiouy](?=[^aeiouy]))?/g) ??
    [];
  if (parts.join("") !== term.toLowerCase()) return null;
  // 소리 나지 않는 끝의 e 는 앞 마디에 붙입니다(lug·ga·ge → lug·gage)
  if (parts.length > 1 && /^[^aeiouyl]+e$/.test(parts[parts.length - 1]))
    parts.push(parts.splice(-2).join(""));
  // 한 글자짜리와 넘치는 조각은 이웃 중 짧은 쪽에 붙입니다
  while (parts.length > 1) {
    const short = parts.reduce(
      (at, p, i) => (p.length < parts[at].length ? i : at),
      0,
    );
    if (parts[short].length > 1 && parts.length <= MAX_PIECES) break;
    const left =
      short > 0 &&
      (short === parts.length - 1 ||
        parts[short - 1].length <= parts[short + 1].length);
    const at = left ? short - 1 : short;
    parts.splice(at, 2, parts[at] + parts[at + 1]);
  }
  return parts.length > 1 && parts.every((p) => p.length <= PIECE_LENGTH)
    ? parts.map((text) => ({ text }))
    : null;
}

const WORDS = { min: 4, max: 14 };
// 서버가 소리로 만들어 주는 길이(app/api/speech/route.ts 의 MAX_LENGTH). 넘으면 무음 모드의 iPhone 에서 들리지 않습니다
const SENTENCE_LENGTH = 80;
const CHUNKS = { min: 3, max: 6 };
// 한 조각에 담는 낱말 수(STARTS 는 세지 않음)와 글자 수
const CHUNK_WORDS = 2;
const CHUNK_LENGTH = 20;
// 이 낱말 앞에서는 새 조각을 시작해 뜻이 한 덩어리로 보이게 합니다
const STARTS = new Set(
  "a about after an and as at because before but by during for from how if in into my of on or our so that the their through to until what when where which while who with without your".split(
    " ",
  ),
);

const isStart = (word: string) => STARTS.has(word.toLowerCase());
const lengthOf = (words: string[]) => words.join(" ").length;

function chunksOf(sentence: string) {
  const chunks: string[][] = [];
  for (const word of sentence.split(/\s+/)) {
    const last = chunks[chunks.length - 1];
    if (
      !last ||
      // "of the" 처럼 시작하는 낱말이 이어지면 같은 조각입니다
      (isStart(word) && !isStart(last[last.length - 1])) ||
      last.filter((w) => !isStart(w)).length === CHUNK_WORDS ||
      lengthOf([...last, word]) > CHUNK_LENGTH
    )
      chunks.push([word]);
    else last.push(word);
  }
  // 많으면 이어 붙여 가장 짧은 둘부터 합칩니다
  while (chunks.length > CHUNKS.max) {
    let at = 0;
    for (let i = 1; i < chunks.length - 1; i++)
      if (
        lengthOf([...chunks[i], ...chunks[i + 1]]) <
        lengthOf([...chunks[at], ...chunks[at + 1]])
      )
        at = i;
    chunks.splice(at, 2, [...chunks[at], ...chunks[at + 1]]);
  }
  // 적으면 낱말이 가장 많은 조각을 둘로 나눕니다
  while (chunks.length < CHUNKS.min) {
    const at = chunks.reduce(
      (best, c, i) => (c.length > chunks[best].length ? i : best),
      0,
    );
    const cut = Math.ceil(chunks[at].length / 2);
    chunks.splice(at, 1, chunks[at].slice(0, cut), chunks[at].slice(cut));
  }
  return chunks.map((words) => words.join(" "));
}

export type Sentence = { english: string; korean: string; chunks: string[] };

// 메모에서 그 단어가 들어간 영어 예문과 바로 아랫줄의 한국어 번역을 찾습니다. 없으면 null
export function sentenceOf(card: {
  term: string;
  note: string | null;
}): Sentence | null {
  const term = card.term
    .replace(/\([^)]*\)|~/g, " ")
    .trim()
    .toLowerCase();
  if (!term || !card.note) return null;
  const lines = card.note.split("\n");
  for (const [i, english] of lines.entries()) {
    const korean = lines[i + 1] ?? "";
    const count = english.split(/\s+/).length;
    if (
      count >= WORDS.min &&
      count <= WORDS.max &&
      english.length <= SENTENCE_LENGTH &&
      // 한 문장이어야 순서가 하나로 정해집니다
      /^[A-Z][^가-힣:]*[.!?]$/.test(english) &&
      !/[.!?]\s/.test(english) &&
      english.toLowerCase().includes(term) &&
      /^[^a-z]*[가-힣][^a-z]*$/i.test(korean)
    )
      return { english, korean, chunks: chunksOf(english) };
  }
  return null;
}
