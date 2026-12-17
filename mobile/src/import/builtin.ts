import type { ParsedLine } from "@/import/parse-lines";
import type { Entry } from "@/web-api";

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// 웹 단어장의 한 항목 [단어, 줄들] → 카드.
// 첫 줄이 뜻이고 나머지는 예문입니다. 숙어는 첫 줄이 "단어 : 뜻" 이라 앞의 단어를 떼고,
// 첫 줄이 단어 그 자체면(예: it-startup "D2C") 다음 줄을 뜻으로 씁니다
export const entryToLine = ([term, lines]: Entry): ParsedLine => {
  const rest = lines.map((l) => l.trim()).filter(Boolean);
  const head = new RegExp(`^${escape(term.trim())}\\s*:?\\s*`, "i");
  let meaning = (rest.shift() ?? "").replace(head, "");
  // "D2C" / "는 'Direct to Customer'로 …" 처럼 이어지는 줄은 앞의 조사를 뗍니다
  if (!meaning) meaning = (rest.shift() ?? "").replace(/^(은|는|이|가|란|이란)\s+/, "");
  return {
    term: term.trim(),
    meaning,
    note: rest.join("\n") || null,
    needsCheck: !meaning,
    raw: term,
  };
};
