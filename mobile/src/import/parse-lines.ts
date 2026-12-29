// 붙여넣은 "단어 뜻" 줄들을 카드 후보로 나눕니다.
// Notion 코드블록 형식(한 줄 = 영어 표현 + 한글 뜻)을 기준으로 하되 특정 페이지에 묶이지 않게 일반 규칙만 씁니다.

export type ParsedLine = {
  term: string;
  meaning: string;
  note: string | null;
  // 자동으로 확실히 나누지 못한 줄. 버리지 않고 사용자가 확인하게 표시합니다
  needsCheck: boolean;
  raw: string;
};

const HANGUL = /[가-힣ㄱ-ㆎ]/;

// 단어와 뜻을 가르는 위치. 괄호 밖 첫 한글 앞의, 괄호 밖 마지막 공백입니다.
// 예) "contrary ~와 반대되는" → "~와" 앞, "plays a role (어떤 것에)역할을 하다" → "(어떤" 앞
// 한글이 없으면 -1
const findSplit = (text: string) => {
  let depth = 0;
  let lastSpace = -1;
  // 괄호가 열린 자리. 괄호 속에 한글이 있고 그 바로 뒤에 뜻이 붙으면 괄호부터 뜻입니다
  let openAt = -1;
  let hangulInParen = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "(" || ch === "[") {
      if (depth === 0) {
        openAt = i;
        hangulInParen = false;
      }
      depth++;
    } else if ((ch === ")" || ch === "]") && depth > 0) {
      depth--;
    } else if (depth > 0 && HANGUL.test(ch)) {
      hangulInParen = true;
    } else if (depth === 0 && /\s/.test(ch)) {
      lastSpace = i;
    } else if (depth === 0 && HANGUL.test(ch)) {
      // "(어떤 것에)역할" 처럼 한글 괄호 바로 뒤에 붙은 뜻
      if (hangulInParen && openAt > lastSpace && text[i - 1] === ")")
        return openAt;
      return lastSpace === -1 ? i : lastSpace;
    }
  }
  return -1;
};

// 단어 쪽 괄호 안 한글은 보충 설명이라 단어에서 빼고 note 로 옮깁니다. 예) inferiority(열세) complex
const splitTermNotes = (term: string) => {
  const notes: string[] = [];
  const cleaned = term
    .replace(/\(([^)]*)\)/g, (whole, inner: string) => {
      if (!HANGUL.test(inner)) return whole;
      notes.push(inner.trim());
      return " ";
    })
    .replace(/\s+/g, " ")
    .trim();
  return { term: cleaned, notes };
};

export const normalizeTerm = (term: string) =>
  term.toLowerCase().replace(/\s+/g, " ").trim();

export const parseLine = (raw: string): ParsedLine | null => {
  const line = raw.trim();
  if (!line) return null;

  let termPart: string;
  let meaning: string;

  const tab = line.indexOf("\t");
  if (tab > 0) {
    termPart = line.slice(0, tab);
    meaning = line.slice(tab + 1).trim();
  } else {
    const cut = findSplit(line);
    if (cut === -1) {
      termPart = line;
      meaning = "";
    } else {
      termPart = line.slice(0, cut);
      meaning = line.slice(cut).trim();
    }
  }

  const { term, notes } = splitTermNotes(termPart);

  // 단어 쪽 괄호에만 한글이 있고 뜻이 비면, 그 괄호가 뜻이다. 예) peer(동료)
  if (!meaning && notes.length) {
    meaning = notes.join(", ");
    notes.length = 0;
  }

  const needsCheck =
    !term ||
    !meaning ||
    HANGUL.test(term) ||
    // "Top-down 방식: …" 같은 설명 줄
    /^[^:]{0,6}:/.test(meaning);

  return {
    term: term || line,
    meaning,
    note: notes.length ? notes.join(", ") : null,
    needsCheck,
    raw: line,
  };
};

// 표의 한 행: [단어, 뜻, 예문…]. 셋째 칸부터는 예문이라 note 로 둡니다
export const parseRow = (cells: string[]): ParsedLine | null => {
  const [rawTerm = "", meaning = "", ...rest] = cells.map((c) => c.trim());
  if (!rawTerm && !meaning) return null;
  const { term, notes } = splitTermNotes(rawTerm);
  const note = [...notes, ...rest.filter(Boolean)].join("\n") || null;
  return {
    term: term || rawTerm,
    meaning,
    note,
    needsCheck: !term || !meaning,
    raw: cells.join(" | "),
  };
};

// "ex) …", "예) …" 줄은 새 카드가 아니라 바로 위 단어의 예문입니다
const EXAMPLE_LINE = /^(ex|e\.g\.|예)\)\s*/i;

// 같은 단어가 여러 번 나오면 처음 것만 남깁니다
export const parseEntries = ({
  lines = [],
  rows = [],
}: {
  lines?: string[];
  rows?: string[][];
}): ParsedLine[] => {
  const seen = new Set<string>();
  const out: ParsedLine[] = [];
  const add = (parsed: ParsedLine | null) => {
    if (!parsed) return;
    const key = normalizeTerm(parsed.term);
    if (seen.has(key)) return;
    seen.add(key);
    out.push(parsed);
  };

  for (const raw of lines) {
    const line = raw.trim();
    const prev = out[out.length - 1];
    if (EXAMPLE_LINE.test(line) && prev) {
      const example = line.replace(EXAMPLE_LINE, "");
      prev.note = prev.note ? `${prev.note}\n${example}` : example;
      continue;
    }
    add(parseLine(raw));
  }
  rows.forEach((cells) => add(parseRow(cells)));
  return out;
};

// 붙여넣은 줄의 번호·글머리("1. ", "- ")와, 단어와 뜻 사이의 기호("apple - 사과", "apple: 사과")를 뗍니다.
// 남겨 두면 단어에 붙어 쓰기 문제에서 apple 이 오답이 됩니다.
// Notion 줄에는 쓰지 않습니다: 이미 가져온 단어의 이름이 달라져 같은 단어가 한 번 더 들어옵니다
const cleanLine = (line: string) =>
  EXAMPLE_LINE.test(line.trim())
    ? line
    : line
        .replace(/^\s*(\d+[.)]|[-•*])\s+/, "")
        .replace(
          /^([^가-힣\t]+?)(\s[-–—=]|[:,])\s+(?=[^A-Za-z\t]*[가-힣])/,
          "$1\t",
        );

export const parseLines = (text: string) =>
  parseEntries({ lines: text.split(/\r?\n/).map(cleanLine) });
