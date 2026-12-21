import type { SQLiteDatabase } from "expo-sqlite";

import {
  type CardRow,
  deckLessons,
  distractorPool,
  todayQueue,
} from "@/db/repo";
import { State } from "@/review/scheduler";

// 카드가 익을수록 어려운 문제를 냅니다: 영→한 고르기 → 한→영 고르기 → 한→영 직접 쓰기.
// 직접 써 내는 쪽이 고르기보다 오래 기억됩니다(생성 효과)
export type ExerciseType = "choose_meaning" | "choose_term" | "type_term";

// 기억 안정도가 이 일수 이상인 카드는 직접 쓰게 합니다
const TYPE_FROM_STABILITY = 7;

export type Question = {
  card: CardRow;
  type: ExerciseType;
  prompt: string;
  answer: string;
  options: string[];
};

export const SESSION_SIZE = 15;
const OPTION_COUNT = 4;

const shuffle = <T>(items: T[]) => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

async function buildQuestion(
  db: SQLiteDatabase,
  card: CardRow,
): Promise<Question> {
  const type: ExerciseType =
    card.state !== State.Review
      ? "choose_meaning"
      : card.stability >= TYPE_FROM_STABILITY
      ? "type_term"
      : "choose_term";
  const pick = (c: { term: string; meaning: string }) =>
    type === "choose_meaning" ? c.meaning : c.term;
  const answer = pick(card);
  const prompt = type === "choose_meaning" ? card.term : card.meaning;
  if (type === "type_term") return { card, type, prompt, answer, options: [] };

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
  const questions: Question[] = [];
  for (const card of shuffle(cards))
    questions.push(await buildQuestion(db, card));
  return questions;
}

// 레슨에서 복습할 때가 아직 안 된 카드는 연습으로만 풉니다.
// 복습 일정과 XP 에 넣지 않아야 쉬운 레슨을 되풀이해 XP 를 쌓는 일이 없습니다
export const countsForReview = (card: CardRow) =>
  card.state === State.New || card.due <= new Date().toISOString();
