import type { SQLiteDatabase } from "expo-sqlite";

import {
  dueAt,
  lastLearnedCard,
  LESSON_SIZE,
  reviewedLast,
  skyCards,
} from "@/db/repo";
import { DIM, type SpaceWord } from "@/game/space-view";
import { State } from "@/review/scheduler";
import { SESSION_SIZE } from "@/review/session";

// 내 하늘. 단어 하나가 구름 바다에서 낚는 동물 하나이고, 레슨 하나는 단어장을 넣은 순서대로 나눈 10단어입니다.
// 저장하는 것은 없고 단어장과 카드에서 그때그때 셉니다

// 아직 안 배운 단어는 구름 밑에, 복습할 때가 된 단어는 빛을 잃고, 나머지는 밝게 헤엄칩니다
export const lightOf = (
  card: { state: number; due: string },
  now = new Date().toISOString(),
) => (card.state === State.New ? 0 : card.due <= now ? DIM : 1);

// 이보다 긴 표현은 이름 없이 띄웁니다(판 끝의 두 줄에 다 들어가지 않음)
const LABEL_MAX = 16;
export const wordOf = (
  { id, term }: { id: string; term: string },
  light: number,
): SpaceWord => ({
  id,
  light,
  label: term.length <= LABEL_MAX ? term : undefined,
});

export type Lesson = {
  deckId: string;
  title: string;
  // 단어장 안에서의 순서(복습 화면이 이 번호로 단어를 꺼냄)
  index: number;
  words: SpaceWord[];
  // 단어를 모두 한 번씩 배웠는지
  learned: boolean;
  // 같은 단어장의 앞 레슨을 다 배워야 열립니다
  locked: boolean;
};

// 지금 할 것 하나. lesson 이 null 이면 복습. fresh 는 이번에 처음 배울 단어 수
export type Step =
  | { lesson: Lesson; fresh: number }
  | { lesson: null; words: number };

export async function loadLessons(db: SQLiteDatabase) {
  const cards = await skyCards(db);
  const now = new Date().toISOString();
  const lessons: Lesson[] = [];
  for (const card of cards) {
    let lesson = lessons[lessons.length - 1];
    if (
      lesson?.deckId !== card.deck_id ||
      lesson.words.length === LESSON_SIZE
    ) {
      const before = lesson?.deckId === card.deck_id ? lesson : null;
      lesson = {
        deckId: card.deck_id,
        title: card.title,
        index: before ? before.index + 1 : 0,
        words: [],
        learned: true,
        locked: !!before && !before.learned,
      };
      lessons.push(lesson);
    }
    const light = lightOf(card, now);
    lesson.words.push({ id: card.id, light });
    if (!light) lesson.learned = false;
  }
  return lessons;
}

const isOpen = (l: Lesson) => !l.locked && !l.learned;

// picked: 방금 고르거나 넣은 단어장. 배울 것이 남았으면 복습보다 먼저 그 단어장을 권합니다
export async function loadSky(db: SQLiteDatabase, picked?: string | null) {
  const lessons = await loadLessons(db);
  return { lessons, step: await nextStep(db, lessons, picked) };
}

// 첫 화면의 단추가 바로 시작하는 것. 할 것이 없으면 null.
// 복습할 때가 된 단어가 있으면 복습부터 하고, 복습이 밀려 있어도 새 단어를 배울 수 있게 복습과 레슨을 번갈아 합니다
async function nextStep(
  db: SQLiteDatabase,
  lessons: Lesson[],
  picked?: string | null,
): Promise<Step | null> {
  const chosen = lessons.find((l) => l.deckId === picked && isOpen(l));
  // 고르지 않았으면 마지막으로 새 단어를 배운 레슨부터 차례로 찾습니다
  const learned = await lastLearnedCard(db);
  const from = lessons.findIndex((l) => l.words.some((w) => w.id === learned));
  const lesson =
    chosen ??
    lessons.slice(Math.max(0, from)).find(isOpen) ??
    lessons.find(isOpen);
  const { due } = await dueAt(db, new Date());
  if (due && !chosen && !(lesson && (await reviewedLast(db))))
    return { lesson: null, words: Math.min(due, SESSION_SIZE) };
  return lesson
    ? { lesson, fresh: lesson.words.filter((w) => !w.light).length }
    : null;
}

export type Sky = Awaited<ReturnType<typeof loadSky>>;
