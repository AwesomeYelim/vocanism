import type { SQLiteDatabase } from "expo-sqlite";

import { type CardRow, distractorPool, todayQueue } from "@/db/repo";
import { State } from "@/review/scheduler";

// 카드가 익을수록 어려운 문제를 냅니다. M1 은 두 단계(영→한, 한→영 고르기)
export type ExerciseType = "choose_meaning" | "choose_term";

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
    card.state === State.Review ? "choose_term" : "choose_meaning";
  const pick = (c: { term: string; meaning: string }) =>
    type === "choose_meaning" ? c.meaning : c.term;
  const answer = pick(card);

  const wrong: string[] = [];
  for (const other of await distractorPool(db, card)) {
    const value = pick(other);
    if (value !== answer && !wrong.includes(value)) wrong.push(value);
    if (wrong.length === OPTION_COUNT - 1) break;
  }

  return {
    card,
    type,
    prompt: type === "choose_meaning" ? card.term : card.meaning,
    answer,
    options: shuffle([answer, ...wrong]),
  };
}

export async function buildSession(db: SQLiteDatabase) {
  const cards = await todayQueue(db, SESSION_SIZE);
  const questions: Question[] = [];
  for (const card of shuffle(cards)) questions.push(await buildQuestion(db, card));
  return questions;
}
