import { router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Button } from "@/components/button";
import { SpeakButton } from "@/components/speak-button";
import { colors } from "@/components/theme";
import { WordText } from "@/components/word-text";
import { recordAnswer } from "@/db/repo";
import { buildSession, type Question } from "@/review/session";

// 한 판(최대 15문제). 틀린 문제는 판 끝에 다시 나오고, 복습 일정에는 첫 답만 반영합니다
export default function Review() {
  const db = useSQLiteContext();
  const [queue, setQueue] = useState<Question[] | null>(null);
  const [pos, setPos] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [firstTry, setFirstTry] = useState({ total: 0, correct: 0 });
  const answered = useRef(new Set<string>());
  const shownAt = useRef(Date.now());

  useEffect(() => {
    buildSession(db).then(setQueue);
  }, [db]);

  useEffect(() => {
    shownAt.current = Date.now();
  }, [pos]);

  if (!queue) return <ActivityIndicator style={styles.loading} />;

  if (!queue.length)
    return (
      <View style={styles.center}>
        <Text style={styles.big}>오늘 할 단어가 없어요</Text>
        <Text style={styles.muted}>새 단어를 넣거나 내일 다시 와 주세요.</Text>
        <Button title="처음으로" onPress={() => router.back()} />
      </View>
    );

  if (pos >= queue.length)
    return (
      <View style={styles.center}>
        <Text style={styles.big}>한 판 끝!</Text>
        <Text style={styles.line}>
          {firstTry.total}단어 중 {firstTry.correct}개를 한 번에 맞혔어요
        </Text>
        <Button title="처음으로" onPress={() => router.back()} />
      </View>
    );

  const q = queue[pos];

  const choose = (option: string) => {
    if (chosen) return;
    setChosen(option);
    const correct = option === q.answer;

    if (!answered.current.has(q.card.id)) {
      answered.current.add(q.card.id);
      setFirstTry((s) => ({
        total: s.total + 1,
        correct: s.correct + (correct ? 1 : 0),
      }));
      recordAnswer(db, q.card, {
        exerciseType: q.type,
        correct,
        durationMs: Date.now() - shownAt.current,
      });
    }
    // 틀리면 같은 문제를 판 끝에 다시 넣어 맞힐 때까지 봅니다
    if (!correct) setQueue([...queue, q]);
  };

  const next = () => {
    setChosen(null);
    setPos(pos + 1);
  };

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.progress}>
        {pos + 1} / {queue.length}
      </Text>
      <Text style={styles.hint}>
        {q.type === "choose_meaning" ? "뜻을 고르세요" : "영어 표현을 고르세요"}
      </Text>
      <View style={styles.promptRow}>
        <Text style={styles.prompt}>{q.prompt}</Text>
        {/* 뜻 고르기 문제는 문제가 영어라 바로 들을 수 있고, 단어 고르기는 답을 낸 뒤에 */}
        {(q.type === "choose_meaning" || chosen) && (
          <SpeakButton text={q.card.term} />
        )}
      </View>

      <View style={styles.options}>
        {q.options.map((option) => {
          const isAnswer = option === q.answer;
          const picked = option === chosen;
          return (
            <Pressable
              key={option}
              onPress={() => choose(option)}
              style={[
                styles.option,
                chosen && isAnswer && styles.correct,
                picked && !isAnswer && styles.wrong,
              ]}
            >
              <Text style={styles.optionText}>{option}</Text>
            </Pressable>
          );
        })}
      </View>

      {chosen && (
        <View style={styles.feedback}>
          <Text style={styles.line}>
            {chosen === q.answer ? "맞았어요" : "다시 나와요"} · {q.card.term} ={" "}
            {q.card.meaning}
          </Text>
          {q.card.note && <WordText text={q.card.note} style={styles.muted} />}
          <Button title="다음" onPress={next} />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: 40 },
  center: { flex: 1, padding: 24, gap: 12, justifyContent: "center" },
  page: { padding: 20, gap: 12 },
  progress: { color: colors.muted, fontSize: 14 },
  hint: { color: colors.muted, fontSize: 15 },
  promptRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  prompt: {
    flexShrink: 1,
    fontSize: 26,
    fontWeight: "700",
    color: colors.text,
    marginVertical: 12,
  },
  options: { gap: 10 },
  option: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 52,
    padding: 14,
    justifyContent: "center",
  },
  correct: { backgroundColor: colors.correctSoft, borderColor: colors.correct },
  wrong: { backgroundColor: colors.wrongSoft, borderColor: colors.wrong },
  optionText: { fontSize: 16, color: colors.text },
  feedback: { gap: 10, marginTop: 8 },
  big: { fontSize: 24, fontWeight: "700", color: colors.text },
  line: { fontSize: 16, color: colors.text },
  muted: { fontSize: 14, color: colors.muted },
});
