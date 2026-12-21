import { type Card, fsrs, type Grade, Rating, State } from "ts-fsrs";

// 복습 일정 규칙은 이 파일에만 둡니다. FSRS 를 다른 방식으로 바꿔도 여기만 고치면 됩니다.
const scheduler = fsrs();

export type ScheduleColumns = {
  due: string;
  stability: number;
  difficulty: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review: string | null;
};

const toCard = (row: ScheduleColumns): Card => ({
  due: new Date(row.due),
  stability: row.stability,
  difficulty: row.difficulty,
  scheduled_days: row.scheduled_days,
  learning_steps: row.learning_steps,
  reps: row.reps,
  lapses: row.lapses,
  state: row.state as State,
  last_review: row.last_review ? new Date(row.last_review) : undefined,
});

const toColumns = (card: Card): ScheduleColumns => ({
  due: card.due.toISOString(),
  stability: card.stability,
  difficulty: card.difficulty,
  scheduled_days: card.scheduled_days,
  learning_steps: card.learning_steps,
  reps: card.reps,
  lapses: card.lapses,
  state: card.state,
  last_review: card.last_review ? card.last_review.toISOString() : null,
});

// 답하기 전에 고른 확신도. 고르지 않은 문제(짝 맞추기)는 걸린 시간으로 등급을 정합니다
export type Confidence = "sure" | "unsure";
const SLOW_MS = 8000;
export const gradeAnswer = (
  correct: boolean,
  durationMs: number,
  confidence?: Confidence,
) => {
  if (!correct) return Rating.Again;
  if (confidence) return confidence === "sure" ? Rating.Good : Rating.Hard;
  return durationMs > SLOW_MS ? Rating.Hard : Rating.Good;
};

export const nextSchedule = (
  row: ScheduleColumns,
  rating: Grade,
  now: Date,
) => toColumns(scheduler.next(toCard(row), now, rating).card);

export { State };
