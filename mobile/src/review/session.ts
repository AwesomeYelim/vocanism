import type { SQLiteDatabase } from "expo-sqlite";

import {
  type CardRow,
  distractorPool,
  dueCards,
  leechCards,
  lessonCards,
  sameMeaningTerms,
} from "@/db/repo";
import { State } from "@/review/scheduler";

// 카드가 익을수록 어려운 문제를 냅니다: 영→한 고르기 → 한→영 고르기 → 한→영 직접 쓰기.
// 직접 써 내는 쪽이 고르기보다 오래 기억됩니다(생성 효과).
// 같은 단계 안에서는 듣기·예문 빈칸·짝 맞추기를 섞어 같은 모양만 되풀이하지 않게 합니다
export type ExerciseType =
  | "choose_meaning"
  | "listen_meaning"
  | "choose_term"
  | "cloze"
  | "match"
  | "type_term"
  | "listen_type";

// 기억 안정도가 이 일수 이상인 카드는 직접 쓰게 합니다
const TYPE_FROM_STABILITY = 7;
// 이보다 긴 표현(문장)은 폰에서 다 쓰기 어려워 고르기로만 냅니다
const TYPE_MAX_LENGTH = 30;
// 영어가 한 글자도 없는 단어는 무엇을 써도 틀려서 판이 끝나지 않으므로 쓰게 하지 않습니다
const canType = ({ term }: CardRow) =>
  term.length <= TYPE_MAX_LENGTH && normalize(term) !== "";

// learn 은 문제가 아니라 처음 보는 단어를 먼저 보여 주는 화면입니다(답이 없고 기록하지 않음)
export type Question = {
  card: CardRow;
  type: ExerciseType | "learn";
  prompt: string;
  answer: string;
  options: string[];
  // 짝 맞추기에 묶인 카드들, 또는 먼저 보여 줄 새 단어들(card 는 그 첫 장)
  cards?: CardRow[];
  // 쓰기 문제에서 맞다고 볼 답들
  answers?: string[];
};

export const SESSION_SIZE = 15;
const OPTION_COUNT = 4;
// 짝 맞추기 한 문제에 묶는 카드 수
const MATCH_SIZE = 4;
// 새 단어를 한 번에 이만큼 보여 주고 바로 문제로 냅니다
const LEARN_SIZE = 5;

const shuffle = <T>(items: T[]) => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const pickOne = <T>(items: T[]) =>
  items[Math.floor(Math.random() * items.length)];

// 이보다 긴 예문은 문제 카드에 다 들어가지 않습니다
const CLOZE_MAX_LENGTH = 120;

// 예문 중 그 단어가 들어간 문장에서 단어를 빈칸으로 바꿉니다. 없으면 null
export function clozeOf(card: CardRow) {
  const term = card.term.replace(/\([^)]*\)|~/g, " ").trim();
  if (!term || !card.note) return null;
  const lower = term.toLowerCase();
  for (const line of card.note.split("\n")) {
    const at = line.toLowerCase().indexOf(lower);
    if (at < 0) continue;
    const rest = line.slice(at + term.length);
    const blanked = `${line.slice(0, at)}____${rest}`.trim();
    // 빈칸 말고도 영어 낱말이 셋 이상이고 한글이 더 많지 않은 줄만 예문으로 봅니다(한글 설명 줄 제외)
    const english = blanked.match(/[a-z]{2,}/gi) ?? [];
    const korean = blanked.match(/[가-힣]/g) ?? [];
    if (
      english.length >= 3 &&
      english.join("").length > korean.length &&
      blanked.length <= CLOZE_MAX_LENGTH
    )
      return blanked;
  }
  return null;
}

function exerciseFor(card: CardRow): ExerciseType {
  if (card.state !== State.Review)
    return card.reps > 0 && Math.random() < 0.5
      ? "listen_meaning"
      : "choose_meaning";
  if (card.stability >= TYPE_FROM_STABILITY && canType(card))
    return Math.random() < 0.5 ? "type_term" : "listen_type";
  return pickOne<ExerciseType>(
    clozeOf(card)
      ? ["choose_term", "listen_meaning", "cloze"]
      : ["choose_term", "listen_meaning"],
  );
}

// 한 판 안에서 연달아 맞히면 다음 문제를 이 사다리로 한두 칸 올립니다.
// 아직 복습 단계가 아닌 단어는 고르기까지만 올립니다(처음부터 쓰게 하면 철자를 오히려 덜 기억함).
// exerciseFor 처럼 한 번도 안 본 단어에는 듣기를 내지 않습니다
const LADDER: ExerciseType[][] = [
  ["choose_meaning"],
  ["listen_meaning", "choose_term"],
  ["cloze"],
  ["type_term"],
  ["listen_type"],
];
const CHOICE_MAX_STEP = 1;
const TYPE_STEP = 3;
const stepOf = (type: Question["type"]) =>
  LADDER.findIndex((types) => types.some((t) => t === type));

// type 보다 steps 칸 어려운 문제 종류. 그 칸을 못 내면(예문이 없어 빈칸 불가 등) 한 칸씩 내려 봅니다.
// 더 올릴 수 없으면(짝 맞추기, 새 단어 보기도) null
export function harderType(
  card: CardRow,
  type: Question["type"],
  steps: number,
): ExerciseType | null {
  const from = stepOf(type);
  if (from < 0 || steps <= 0) return null;
  const max =
    card.state !== State.Review
      ? CHOICE_MAX_STEP
      : canType(card)
      ? LADDER.length - 1
      : TYPE_STEP - 1;
  for (let step = Math.min(from + steps, max); step > from; step--) {
    const types = LADDER[step].filter(
      (t) =>
        (t !== "cloze" || clozeOf(card)) &&
        (t !== "listen_meaning" || card.reps > 0),
    );
    if (types.length) return pickOne(types);
  }
  return null;
}

export async function buildQuestion(
  db: SQLiteDatabase,
  card: CardRow,
  type: ExerciseType = exerciseFor(card),
): Promise<Question> {
  const toMeaning = type === "choose_meaning" || type === "listen_meaning";
  const pick = (c: { term: string; meaning: string }) =>
    toMeaning ? c.meaning : c.term;
  const answer = pick(card);
  const prompt =
    type === "cloze"
      ? (clozeOf(card) as string)
      : toMeaning || type === "listen_type"
      ? card.term
      : card.meaning;
  if (type === "listen_type")
    return { card, type, prompt, answer, options: [], answers: [answer] };
  if (type === "type_term") {
    const answers = [answer, ...(await sameMeaningTerms(db, card.meaning))];
    return { card, type, prompt, answer, options: [], answers };
  }

  const wrong: string[] = [];
  for (const other of await distractorPool(db, card)) {
    const value = pick(other);
    // 뜻이 같은 단어(refuse·reject)는 영어를 고르는 문제에서 정답이 둘이 되므로 뺍니다
    if (
      value !== answer &&
      other.meaning !== card.meaning &&
      !wrong.includes(value)
    )
      wrong.push(value);
    if (wrong.length === OPTION_COUNT - 1) break;
  }

  return {
    card,
    type,
    prompt,
    answer,
    options: shuffle([answer, ...wrong]),
  };
}

// 영어와 뜻을 짝짓는 한 문제. 보기는 영어·뜻을 따로 섞습니다
const matchQuestion = (cards: CardRow[]): Question => ({
  card: cards[0],
  type: "match",
  prompt: "",
  answer: "",
  options: shuffle(cards.map((c) => c.meaning)),
  cards: shuffle(cards),
});

const learnQuestion = (cards: CardRow[]): Question => ({
  card: cards[0],
  type: "learn",
  prompt: "",
  answer: "",
  options: [],
  cards,
});

// 직접 쓴 답 비교: 대소문자·띄어쓰기·하이픈·악센트·문장부호, 괄호 속 설명(sb, sth 등)과 ~ 는 무시합니다.
// iPhone 자판은 ' 대신 ’ 를 넣으므로 같은 것으로 봅니다
const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/’/g, "'")
    .replace(/\([^)]*\)|~/g, " ")
    .replace(/[^a-z0-9' ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// "(bargaining) chip" 은 chip 과 bargaining chip 둘 다 맞습니다
export const isTypedCorrect = (typed: string, answers: string[]) =>
  normalize(typed) !== "" &&
  answers
    .flatMap((answer) => [answer, answer.replace(/[()]/g, "")])
    .some((right) => normalize(right) === normalize(typed));

// 보스전에서 쓸 단어와 맞다고 볼 답들. 쓰기 문제처럼 긴 문장과 영어가 없는 단어는 뺍니다
export const bossCards = async (db: SQLiteDatabase) =>
  Promise.all(
    (await leechCards(db)).filter(canType).map(async (card) => ({
      ...card,
      answers: [card.term, ...(await sameMeaningTerms(db, card.meaning))],
    })),
  );

// 복습(lesson 없음) 또는 단어장의 레슨 하나에서 볼 카드
export const sessionCards = (
  db: SQLiteDatabase,
  lesson?: { deckId: string; index: number },
) =>
  lesson
    ? lessonCards(db, lesson.deckId, lesson.index)
    : dueCards(db, SESSION_SIZE);

export async function buildSession(db: SQLiteDatabase, cards: CardRow[]) {
  // 막 복습 단계에 들어선 카드(단어와 뜻이 서로 다른 것)가 넉넉하면 몇 장을 짝 맞추기 한 문제로 묶습니다
  const matchable = shuffle(cards).filter(
    (c, i, all) =>
      c.state === State.Review &&
      c.stability < TYPE_FROM_STABILITY &&
      all.findIndex((o) => o.meaning === c.meaning || o.term === c.term) === i,
  );
  const grouped =
    matchable.length >= MATCH_SIZE ? matchable.slice(0, MATCH_SIZE) : [];
  const questions: Question[] = [];
  for (const card of shuffle(cards))
    if (card.state !== State.New && !grouped.includes(card))
      questions.push(await buildQuestion(db, card));
  if (grouped.length)
    questions.splice(
      Math.floor(Math.random() * (questions.length + 1)),
      0,
      matchQuestion(grouped),
    );
  // 처음 보는 단어는 몇 개씩 뜻을 먼저 보여 준 뒤 묻습니다(모르는 단어를 찍게 하지 않음)
  const fresh = cards.filter((c) => c.state === State.New);
  for (let i = 0; i < fresh.length; i += LEARN_SIZE) {
    const part = fresh.slice(i, i + LEARN_SIZE);
    questions.push(learnQuestion(part));
    for (const card of shuffle(part))
      questions.push(await buildQuestion(db, card));
  }
  return questions;
}

// 레슨에서 복습할 때가 아직 안 된 카드는 연습으로만 풉니다.
// 복습 일정과 XP 에 넣지 않아야 쉬운 레슨을 되풀이해 XP 를 쌓는 일이 없습니다
export const countsForReview = (card: CardRow) =>
  card.state === State.New || card.due <= new Date().toISOString();
