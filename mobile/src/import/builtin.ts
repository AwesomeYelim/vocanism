import type { ParsedLine } from "@/import/parse-lines";
import type { Entry } from "@/web-api";

// 웹 단어장(data/<폴더>)의 화면 이름. 적힌 순서대로 보여 주고, 여기 없는 폴더는 이름 그대로 뒤에 붙입니다
const NAMES: Record<string, string> = {
  "high-school": "고등 필수",
  csat: "수능 심화",
  TOEIC_TOFLE: "토익·토플",
  opic: "오픽",
  TEPS: "텝스",
  SAT: "SAT",
  native: "원어민 표현",
  idioms: "숙어",
  "meta-discourse": "글의 흐름 표현",
  "it-startup": "IT·스타트업",
  programmer: "프로그래머",
  "niv-bible": "성경 단어",
};
export const nameOf = (dir: string) => NAMES[dir] ?? dir;
export const sortDirectories = (dirs: string[]) => {
  const order = Object.keys(NAMES);
  const at = (dir: string) => order.indexOf(dir) + 1 || order.length + 1;
  return [...dirs].sort((a, b) => at(a) - at(b));
};

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// 웹 단어장의 한 항목 [단어, 줄들] → 카드.
// 첫 줄이 뜻이고 나머지는 예문입니다. 숙어는 첫 줄이 "단어 : 뜻" 이라 앞의 단어를 떼고,
// 첫 줄이 단어 그 자체면(예: it-startup "D2C") 다음 줄을 뜻으로 씁니다
export const entryToLine = ([term, lines]: Entry): ParsedLine => {
  const rest = lines.map((l) => l.trim()).filter(Boolean);
  const head = new RegExp(`^${escape(term.trim())}\\s*:?\\s*`, "i");
  let meaning = (rest.shift() ?? "").replace(head, "");
  // "D2C" / "는 'Direct to Customer'로 …" 처럼 이어지는 줄은 앞의 조사를 뗍니다
  if (!meaning)
    meaning = (rest.shift() ?? "").replace(/^(은|는|이|가|란|이란)\s+/, "");
  return {
    term: term.trim(),
    meaning,
    note: rest.join("\n") || null,
    needsCheck: !meaning,
    raw: term,
  };
};
