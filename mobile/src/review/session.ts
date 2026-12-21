import type { SQLiteDatabase } from "expo-sqlite";

import {
  type CardRow,
  deckLessons,
  distractorPool,
  todayQueue,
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

export type Question = {
  card: CardRow;
  type: ExerciseType;
  prompt: string;
  answer: string;
  options: string[];
  // 짝 맞추기에 묶인 카드들(card 는 그 첫 장)
  cards?: CardRow[];
};

export const SESSION_SIZE = 15;
const OPTION_COUNT = 4;
// 짝 맞추기 한 문제에 묶는 카드 수
const MATCH_SIZE = 4;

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

// 예문 중 그 단어가 들어간 문장에서 단어를 빈칸으로 바꿉니다. 없으면 null
export function clozeOf(card: CardRow) {
  const term = card.term.replace(/\([^)]*\)|~/g, " ").trim();
  if (!term || !card.note) return null;
  const lower = term.toLowerCase();
  for (const line of card.note.split("\n")) {
    const at = line.toLowerCase().indexOf(lower);
    // 영어 낱말이 셋 이상 있는 줄만 문장으로 봅니다(한글 설명 줄 제외)
    if (at < 0 || (line.match(/[a-z]{2,}/gi) ?? []).length < 3) continue;
    return `${line.slice(0, at)}____${line.slice(at + term.length)}`.trim();
  }
  return null;
}

function exerciseFor(card: CardRow): ExerciseType {
  if (card.state !== State.Review)
    return card.reps > 0 && Math.random() < 0.5
      ? "listen_meaning"
      : "choose_meaning";
  if (card.stability >= TYPE_FROM_STABILITY)
    return Math.random() < 0.5 ? "type_term" : "listen_type";
  return pickOne<ExerciseType>(
    clozeOf(card)
      ? ["choose_term", "listen_meaning", "cloze"]
      : ["choose_term", "listen_meaning"],
  );
}

async function buildQuestion(
  db: SQLiteDatabase,
  card: CardRow,
): Promise<Question> {
  const type = exerciseFor(card);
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
  if (type === "type_term" || type === "listen_type")
    return { card, type, prompt, answer, options: [] };

  const wrong: string[] = [];
  for (const other of await distractorPool(db, card)) {
    const value = pick(other);
    if (value !== answer && !wrong.includes(value)) wrong.push(value);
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

// 직접 쓴 답 비교: 대소문자·띄어쓰기·문장부호, 괄호 속 설명(sb, sth 등)과 ~ 는 무시합니다
const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/\([^)]*\)|~/g, " ")
    .replace(/[^a-z0-9' -]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const isTypedCorrect = (typed: string, answer: string) =>
  normalize(typed) !== "" && normalize(typed) === normalize(answer);

// 오늘의 복습(lesson 없음) 또는 단어장의 레슨 하나
export async function buildSession(
  db: SQLiteDatabase,
  lesson?: { deckId: string; index: number },
) {
  const cards = lesson
    ? (await deckLessons(db, lesson.deckId))[lesson.index]?.cards ?? []
    : await todayQueue(db, SESSION_SIZE);
  // 막 복습 단계에 들어선 카드(뜻이 서로 다른 것)가 넉넉하면 몇 장을 짝 맞추기 한 문제로 묶습니다
  const matchable = shuffle(cards).filter(
    (c, i, all) =>
      c.state === State.Review &&
      c.stability < TYPE_FROM_STABILITY &&
      all.findIndex((o) => o.meaning === c.meaning) === i,
  );
  const grouped =
    matchable.length >= MATCH_SIZE ? matchable.slice(0, MATCH_SIZE) : [];
  const questions: Question[] = [];
  for (const card of shuffle(cards))
    if (!grouped.includes(card)) questions.push(await buildQuestion(db, card));
  if (grouped.length)
    questions.splice(
      Math.floor(Math.random() * (questions.length + 1)),
      0,
      matchQuestion(grouped),
    );
  return questions;
}

// 레슨에서 복습할 때가 아직 안 된 카드는 연습으로만 풉니다.
// 복습 일정과 XP 에 넣지 않아야 쉬운 레슨을 되풀이해 XP 를 쌓는 일이 없습니다
export const countsForReview = (card: CardRow) =>
  card.state === State.New || card.due <= new Date().toISOString();
