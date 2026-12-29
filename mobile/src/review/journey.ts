import type { SQLiteDatabase } from "expo-sqlite";

import {
  dueAt,
  journeyCards,
  lastLearnedCard,
  LESSON_SIZE,
  MASTERED_STABILITY,
  reviewedLast,
} from "@/db/repo";
import { State } from "@/review/scheduler";
import { SESSION_SIZE } from "@/review/session";

// 섬 지도의 길. 구간 → 섬 → 레슨(10단어) 순서로 묶습니다.
// 섬은 단어장 하나이고(레슨 5개까지, 더 큰 단어장은 "제목 1", "제목 2" 로 이어짐), 화산은 구간 끝에 하나씩 있습니다.
// 저장하는 것은 없고 단어장과 카드에서 그때그때 셉니다
const ISLAND_LESSONS = 5;
// 섬을 차례로 담다가 레슨이 이만큼 모이면 구간을 닫습니다
const SECTION_LESSONS = 15;

export type Lesson = {
  // 단어장 안에서의 순서(복습 화면이 이 번호로 단어를 꺼냄)
  index: number;
  words: number;
  // 왕관 0~3: 다 봄 → 다 복습 단계 → 다 익힘(3주 이상 기억)
  crowns: number;
  // 같은 단어장의 앞 레슨을 다 봐야 열립니다
  locked: boolean;
};

export type Island = {
  key: string;
  deckId: string;
  title: string;
  // 한 단어장이 여러 섬이면 몇째 섬인지, 섬 하나면 null
  part: number | null;
  lessons: Lesson[];
  // 다 본 레슨 수
  done: number;
  crowns: number;
  locked: boolean;
  finished: boolean;
};

export type Section = {
  islands: Island[];
  done: number;
  total: number;
  // 구간이 닫히려면 더 모여야 하는 레슨 수. 0 이면 끝에 화산이 있습니다.
  // 덜 찬 마지막 구간에 화산을 두면, 단어장을 더할 때 깨어난 화산이 다시 잠듭니다
  missing: number;
};

type JourneyCard = Awaited<ReturnType<typeof journeyCards>>[number];

function toLessons(cards: JourneyCard[]) {
  const lessons: Lesson[] = [];
  for (let i = 0; i < cards.length; i += LESSON_SIZE) {
    const part = cards.slice(i, i + LESSON_SIZE);
    const crowns = part.every((c) => c.state !== State.New)
      ? part.every((c) => c.state === State.Review)
        ? part.every((c) => c.stability >= MASTERED_STABILITY)
          ? 3
          : 2
        : 1
      : 0;
    const prev = lessons[lessons.length - 1];
    lessons.push({
      index: lessons.length,
      words: part.length,
      crowns,
      locked: !!prev && (prev.locked || prev.crowns === 0),
    });
  }
  return lessons;
}

function toIslands(cards: JourneyCard[]) {
  const lessons = toLessons(cards);
  const islands: Island[] = [];
  for (let i = 0; i < lessons.length; i += ISLAND_LESSONS) {
    const part = lessons.slice(i, i + ISLAND_LESSONS);
    const { locked } = part[0];
    const crowns = Math.min(...part.map((l) => l.crowns));
    islands.push({
      key: `${cards[0].deck_id}:${islands.length}`,
      deckId: cards[0].deck_id,
      title: cards[0].title,
      part: lessons.length > ISLAND_LESSONS ? islands.length + 1 : null,
      lessons: part,
      done: part.filter((l) => l.crowns > 0).length,
      crowns,
      locked,
      finished: !locked && crowns > 0,
    });
  }
  return islands;
}

export async function loadJourney(db: SQLiteDatabase, picked?: string | null) {
  const cards = await journeyCards(db);
  const decks = new Map<string, JourneyCard[]>();
  for (const card of cards) {
    const deck = decks.get(card.deck_id);
    if (deck) deck.push(card);
    else decks.set(card.deck_id, [card]);
  }
  const islands = [...decks.values()].flatMap(toIslands);

  const sections: Section[] = [];
  for (const island of islands) {
    let section = sections[sections.length - 1];
    if (!section?.missing) {
      section = { islands: [], done: 0, total: 0, missing: SECTION_LESSONS };
      sections.push(section);
    }
    section.islands.push(island);
    section.done += island.done;
    section.total += island.lessons.length;
    section.missing = Math.max(0, SECTION_LESSONS - section.total);
  }

  // 지금 할 섬: 방금 고른 단어장(picked)의 덜 끝낸 섬. 고르지 않았으면 마지막으로 새 단어를 배운 섬이고,
  // 그 섬을 끝냈으면 길에서 그다음 덜 끝낸 섬. 다 끝냈으면 null
  const learned = await lastLearnedCard(db);
  const card = cards.find((c) => c.id === learned);
  const at = card ? decks.get(card.deck_id)!.indexOf(card) : 0;
  const part = Math.floor(at / (LESSON_SIZE * ISLAND_LESSONS));
  const from = card
    ? islands.findIndex((i) => i.key === `${card.deck_id}:${part}`)
    : 0;
  const open = (i: Island) => !i.locked && !i.finished;
  const current =
    islands.find((i) => i.deckId === picked && open(i)) ??
    islands.slice(from).find(open) ??
    islands.find(open) ??
    null;
  return { sections, current, step: await nextStep(db, current) };
}

// 지금 할 것 하나. 첫 화면의 단추가 이것을 바로 시작합니다.
// 복습할 때가 된 단어가 있으면 복습부터 하고, 복습이 밀려 있어도 새 단어를 배울 수 있게 복습과 레슨을 번갈아 합니다.
// 둘 다 없으면 null
async function nextStep(db: SQLiteDatabase, current: Island | null) {
  const { due } = await dueAt(db, new Date());
  const lesson = current?.lessons.find((l) => !l.locked && !l.crowns);
  if (due && !(lesson && (await reviewedLast(db))))
    return { lesson: null, words: Math.min(due, SESSION_SIZE) };
  return current && lesson
    ? {
        lesson: { deckId: current.deckId, index: lesson.index },
        words: lesson.words,
      }
    : null;
}

export type Journey = Awaited<ReturnType<typeof loadJourney>>;
