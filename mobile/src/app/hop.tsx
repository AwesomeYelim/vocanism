import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/button";
import { HopScene } from "@/components/hop-scene";
import { colors } from "@/components/theme";
import { listAllCards, recordAnswer, todayQueue } from "@/db/repo";
import { useDb } from "@/db/shared-db";
import { type HopMove, PAD_COLORS } from "@/game/hop";
import { buildQuestion, type Question, SESSION_SIZE } from "@/review/session";
import { getSetting, setSetting } from "@/settings";

const BEST_KEY = "hop:best";
// 틀린 단어는 이만큼 뒤에 다시 나옵니다
const AGAIN_AFTER = 3;

// 한 판에 나오는 문제. again 은 틀려서 다시 나온 것(복습 기록은 처음 답만 남깁니다)
type HopQuestion = Question & { again?: boolean };

// 건너기 게임(시험판): 영어 단어의 뜻이 적힌 발판을 골라 강을 건넙니다.
// 오늘 복습할 단어로 하고(답은 복습 기록에 남음), 복습할 게 없으면 내 단어로 연습만 합니다(기록 안 함)
export default function HopScreen() {
  const db = useDb();
  const [questions, setQuestions] = useState<HopQuestion[] | null>(null);
  const [practice, setPractice] = useState(false);
  const [index, setIndex] = useState(0);
  const [move, setMove] = useState<HopMove | null>(null);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(() => Number(getSetting(BEST_KEY) ?? 0));
  const [correct, setCorrect] = useState(0);
  const [missed, setMissed] = useState<string | null>(null);
  const shownAt = useRef(Date.now());
  const moveId = useRef(0);
  // 새 판마다 장면을 처음부터 다시 그립니다
  const [run, setRun] = useState(0);

  const load = useCallback(async () => {
    let cards = await todayQueue(db, SESSION_SIZE);
    const free = cards.length === 0;
    if (free)
      cards = (await listAllCards(db))
        .filter((c) => c.meaning && !c.needs_check)
        .sort(() => Math.random() - 0.5)
        .slice(0, SESSION_SIZE);
    const built: HopQuestion[] = [];
    for (const card of cards) {
      const q = await buildQuestion(db, card, "choose_meaning");
      if (q.options.length > 1) built.push(q);
    }
    setPractice(free);
    setQuestions(built);
    setIndex(0);
    setMove(null);
    setStreak(0);
    setCorrect(0);
    setMissed(null);
    setRun((n) => n + 1);
    shownAt.current = Date.now();
  }, [db]);
  useEffect(() => {
    load();
  }, [load]);

  const question = questions?.[index];
  const busy = move !== null;

  const pick = (pad: number) => {
    if (!question || !questions || busy) return;
    const right = question.options[pad] === question.answer;
    setMove({
      id: ++moveId.current,
      pad,
      correct: right,
      answerPad: question.options.indexOf(question.answer),
    });
    if (!practice && !question.again)
      recordAnswer(db, question.card, {
        exerciseType: "choose_meaning",
        correct: right,
        durationMs: Date.now() - shownAt.current,
      });
    if (right) {
      const next = streak + 1;
      setStreak(next);
      setCorrect((n) => n + 1);
      if (next > best) {
        setBest(next);
        setSetting(BEST_KEY, String(next));
      }
    } else {
      setStreak(0);
      setMissed(`${question.prompt} = ${question.answer}`);
      const later = [...questions];
      later.splice(Math.min(index + AGAIN_AFTER, later.length), 0, {
        ...question,
        again: true,
      });
      setQuestions(later);
    }
  };

  const arrive = useCallback(() => {
    setMove(null);
    setMissed(null);
    setIndex((i) => i + 1);
    shownAt.current = Date.now();
  }, []);

  if (!questions)
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>준비 중…</Text>
      </View>
    );
  if (questions.length === 0)
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>뜻이 있는 단어가 2개 이상 있어야 해요.</Text>
        <Button title="돌아가기" onPress={() => router.back()} />
      </View>
    );

  const done = index >= questions.length;
  return (
    <View style={styles.screen}>
      <View style={styles.scene}>
        <HopScene
          key={run}
          lane={index}
          padCounts={questions.map((q) => q.options.length)}
          move={move}
          onArrive={arrive}
          onPickPad={pick}
        />
        <View style={styles.hud} pointerEvents="none">
          <Text style={styles.score}>{streak}</Text>
          <Text style={styles.best}>
            최고 {best}
            {practice ? " · 연습(기록 안 함)" : ""}
          </Text>
        </View>
      </View>
      {done ? (
        <View style={styles.panel}>
          <Text style={styles.term}>다 건넜어요!</Text>
          <Text style={styles.muted}>
            맞힌 발판 {correct}개 · 연속 최고 {best}칸
          </Text>
          <Button title="한 판 더" onPress={load} />
          <Button
            title="돌아가기"
            variant="plain"
            onPress={() => router.back()}
          />
        </View>
      ) : (
        <View style={styles.panel}>
          <Text style={styles.term}>{question?.prompt}</Text>
          <Text style={[styles.muted, missed ? styles.missed : null]}>
            {missed ?? "뜻이 맞는 발판으로 뛰어요"}
          </Text>
          <View style={styles.options}>
            {question?.options.map((option, pad) => (
              <Pressable
                key={`${index}:${pad}`}
                onPress={() => pick(pad)}
                disabled={busy}
                style={({ pressed }) => [
                  styles.option,
                  { borderColor: PAD_COLORS[pad] },
                  (pressed || busy) && styles.dim,
                ]}
              >
                <View
                  style={[styles.dot, { backgroundColor: PAD_COLORS[pad] }]}
                />
                <Text style={styles.optionText} numberOfLines={2}>
                  {option}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scene: { flex: 1, minHeight: 240 },
  hud: {
    position: "absolute",
    top: 12,
    left: 0,
    right: 0,
    alignItems: "center",
  },
  score: {
    fontSize: 44,
    fontWeight: "800",
    color: "#fff",
    textShadowColor: "rgba(0,0,0,0.35)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  best: { fontSize: 13, fontWeight: "600", color: "#0c4a6e" },
  panel: {
    padding: 16,
    gap: 10,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  term: {
    fontSize: 26,
    fontWeight: "700",
    color: colors.text,
    textAlign: "center",
  },
  muted: { fontSize: 14, color: colors.muted, textAlign: "center" },
  missed: { color: colors.wrong, fontWeight: "600" },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  option: {
    flexBasis: "48%",
    flexGrow: 1,
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 2,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  dot: { width: 14, height: 14, borderRadius: 4 },
  optionText: { flex: 1, fontSize: 15, color: colors.text },
  dim: { opacity: 0.6 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 24,
  },
});
