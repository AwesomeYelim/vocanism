import { router, Stack, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";

import { Button } from "@/components/button";
import { FlipCard } from "@/components/flip-card";
import { SpeakButton } from "@/components/speak-button";
import { colors } from "@/components/theme";
import { WordText } from "@/components/word-text";
import {
  getDailyGoal,
  recordAnswer,
  todayStats,
  XP_PER_CORRECT,
  xpStats,
} from "@/db/repo";
import { answerFeedback } from "@/review/feedback";
import {
  buildSession,
  countsForReview,
  isTypedCorrect,
  type Question,
} from "@/review/session";

type Level = Awaited<ReturnType<typeof xpStats>>;
// due 가 null 이면 연습으로 푼 카드(복습 일정·XP 에 안 들어감)
type Result = { term: string; correct: boolean; due: string | null };

const HINTS: Record<Question["type"], string> = {
  choose_meaning: "뜻을 고르세요",
  choose_term: "영어 표현을 고르세요",
  type_term: "영어로 직접 써 보세요",
};

// 한 판(최대 15문제, 레슨이면 그 레슨 10단어). 틀린 문제는 판 끝에 다시 나오고, 복습 일정에는 첫 답만 반영합니다.
// 답을 내면 카드가 뒤집혀 정답을 보여 주고, 연속으로 맞히면 콤보가 쌓입니다
export default function Review() {
  const db = useSQLiteContext();
  const { deck, lesson } = useLocalSearchParams<{
    deck?: string;
    lesson?: string;
  }>();
  const [queue, setQueue] = useState<Question[] | null>(null);
  const [pos, setPos] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [results, setResults] = useState<Result[]>([]);
  const [levels, setLevels] = useState<{ before: Level; after?: Level } | null>(
    null,
  );
  const answered = useRef(new Set<string>());
  const shownAt = useRef(Date.now());

  useEffect(() => {
    buildSession(
      db,
      deck ? { deckId: deck, index: Number(lesson) } : undefined,
    ).then(setQueue);
    xpStats(db).then((before) => setLevels({ before }));
  }, [db, deck, lesson]);

  useEffect(() => {
    shownAt.current = Date.now();
  }, [pos]);

  const finished = !!queue && queue.length > 0 && pos >= queue.length;
  const [todayXp, setTodayXp] = useState<number | null>(null);
  useEffect(() => {
    if (!finished) return;
    xpStats(db).then((after) => setLevels((l) => l && { ...l, after }));
    todayStats(db).then((t) => setTodayXp(t.correct * XP_PER_CORRECT));
  }, [finished, db]);

  // 레슨이면 머리 제목을 레슨 번호로
  const header = deck ? (
    <Stack.Screen options={{ title: `레슨 ${Number(lesson) + 1}` }} />
  ) : null;

  if (!queue) return <ActivityIndicator style={styles.loading} />;

  if (!queue.length)
    return (
      <View style={styles.center}>
        <Text style={styles.big}>오늘 할 단어가 없어요</Text>
        <Text style={styles.muted}>새 단어를 넣거나 내일 다시 와 주세요.</Text>
        <Button title="처음으로" onPress={() => router.back()} />
      </View>
    );

  if (finished)
    return (
      <>
        {header}
        <Finished
        results={results}
        bestCombo={bestCombo}
        before={levels?.before}
        after={levels?.after}
          todayXp={todayXp}
        />
      </>
    );

  const q = queue[pos];
  const result =
    chosen === null ? null : correctOf(q, chosen) ? "correct" : "wrong";

  const answer = (given: string) => {
    if (chosen !== null) return;
    setChosen(given);
    const correct = correctOf(q, given);
    answerFeedback(correct);
    const nextCombo = correct ? combo + 1 : 0;
    setCombo(nextCombo);
    setBestCombo((b) => Math.max(b, nextCombo));

    if (!answered.current.has(q.card.id)) {
      answered.current.add(q.card.id);
      if (!countsForReview(q.card))
        setResults((r) => [...r, { term: q.card.term, correct, due: null }]);
      else
        recordAnswer(db, q.card, {
        exerciseType: q.type,
        correct,
          durationMs: Date.now() - shownAt.current,
        }).then((next) =>
          setResults((r) => [
            ...r,
            { term: q.card.term, correct, due: next.due },
          ]),
        );
    }
    // 틀리면 같은 문제를 판 끝에 다시 넣어 맞힐 때까지 봅니다
    if (!correct) setQueue([...queue, q]);
  };

  const next = () => {
    setChosen(null);
    setTyped("");
    setPos(pos + 1);
  };

  return (
    <ScrollView
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
    >
      {header}
      <View style={styles.top}>
        <View style={styles.bar}>
          <View
            style={[
              styles.barFill,
              { width: `${(pos / queue.length) * 100}%` },
            ]}
          />
        </View>
        <View style={[styles.iconLine, combo < 2 && styles.hidden]}>
          <MaterialCommunityIcons name="fire" size={18} color="#ea580c" />
          <Text style={styles.combo}>{combo} 콤보</Text>
        </View>
      </View>

      <FlipCard
        result={result}
        front={
          <>
            <Text style={styles.hint}>{HINTS[q.type]}</Text>
            <Text style={styles.prompt}>{q.prompt}</Text>
            {/* 뜻 고르기는 문제가 영어라 바로 들을 수 있고, 나머지는 답을 낸 뒤 뒷면에서 */}
            {q.type === "choose_meaning" && <SpeakButton text={q.card.term} />}
          </>
        }
        back={
          <>
            <Text style={styles.hint}>
              {result === "correct" ? "맞았어요" : "다시 나와요"}
            </Text>
            <View style={styles.row}>
              <Text style={styles.prompt}>{q.card.term}</Text>
              <SpeakButton text={q.card.term} />
            </View>
            <Text style={styles.line}>{q.card.meaning}</Text>
          </>
        }
      />

      {q.type === "type_term" ? (
        <View style={styles.options}>
          <TextInput
            style={[styles.input, result && styles[result]]}
            value={chosen ?? typed}
            onChangeText={setTyped}
            onSubmitEditing={() => typed.trim() && answer(typed)}
            editable={chosen === null}
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            placeholder="영어로 쓰고 Enter"
          />
          {chosen === null && (
            <>
              <Button
                title="확인"
                onPress={() => answer(typed)}
                disabled={!typed.trim()}
              />
              <Button
                title="모르겠어요"
                variant="plain"
                onPress={() => answer("")}
              />
            </>
          )}
        </View>
      ) : (
        <View style={styles.options}>
          {q.options.map((option) => {
            const isAnswer = option === q.answer;
            const picked = option === chosen;
            return (
              <Pressable
                key={option}
                onPress={() => answer(option)}
                style={({ pressed }) => [
                  styles.option,
                  pressed && styles.pressed,
                  chosen !== null && isAnswer && styles.correct,
                  picked && !isAnswer && styles.wrong,
                ]}
              >
                <Text style={styles.optionText}>{option}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {chosen !== null && (
        <View style={styles.feedback}>
          {q.card.note && <WordText text={q.card.note} style={styles.muted} />}
          <Button title="다음" onPress={next} />
        </View>
      )}
    </ScrollView>
  );
}

const correctOf = (q: Question, given: string) =>
  q.type === "type_term" ? isTypedCorrect(given, q.answer) : given === q.answer;

// 판 끝: 얻은 XP·레벨 진행, 하루 목표, 최고 콤보, 단어마다 다음 복습까지 며칠 늘었는지
function Finished({
  results,
  bestCombo,
  before,
  after,
  todayXp,
}: {
  results: Result[];
  bestCombo: number;
  before?: Level;
  after?: Level;
  todayXp: number | null;
}) {
  const correct = results.filter((r) => r.correct).length;
  const earned = results.filter((r) => r.correct && r.due).length;
  const goal = getDailyGoal();
  const levelUp = before && after && after.level > before.level;
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.big}>
        {levelUp ? `레벨 ${after.level} 달성!` : "한 판 끝!"}
      </Text>
      <View style={styles.statsRow}>
        <Stat value={`+${earned * XP_PER_CORRECT}`} label="XP" />
        <Stat value={`${correct}/${results.length}`} label="한 번에 맞힘" />
        <Stat value={`${bestCombo}`} label="최고 콤보" icon="fire" />
      </View>
      {after && (
        <View style={styles.levelBox}>
          <Text style={styles.line}>
            레벨 {after.level} · 다음 레벨까지 {after.toNext} XP
          </Text>
          <View style={styles.levelBar}>
            <View
              style={[styles.barFill, { width: `${after.progress * 100}%` }]}
            />
          </View>
        </View>
      )}
      {todayXp !== null && (
        <View style={styles.levelBox}>
          <View style={styles.row}>
            <MaterialCommunityIcons
              name={todayXp >= goal ? "flag-checkered" : "flag-outline"}
              size={18}
              color={colors.primary}
            />
            <Text style={styles.line}>
              {todayXp >= goal
                ? `오늘 목표 ${goal} XP 달성!`
                : `오늘 목표까지 ${goal - todayXp} XP`}
            </Text>
          </View>
          <View style={styles.levelBar}>
            <View
              style={[
                styles.barFill,
                { width: `${Math.min(1, todayXp / goal) * 100}%` },
              ]}
            />
          </View>
        </View>
      )}
      <Text style={styles.section}>다음 복습</Text>
      {[...results]
        .sort((a, b) => (b.due ?? "").localeCompare(a.due ?? ""))
        .map((r, i) => (
          <View key={`${r.term}-${i}`} style={styles.resultRow}>
            <MaterialCommunityIcons
              name={r.correct ? "check-bold" : "close-thick"}
              size={18}
              color={r.correct ? colors.correct : colors.wrong}
            />
            <Text style={[styles.line, styles.flex]}>{r.term}</Text>
            <Text style={styles.up}>{r.due ? untilText(r.due) : "연습"}</Text>
          </View>
        ))}
      <Button title="처음으로" onPress={() => router.back()} />
    </ScrollView>
  );
}

// 다음 복습까지: "10분 뒤", "5시간 뒤", "3일 뒤"
const untilText = (due: string) => {
  const minutes = Math.max(
    1,
    Math.round((Date.parse(due) - Date.now()) / 60000),
  );
  if (minutes < 60) return `${minutes}분 뒤`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}시간 뒤`;
  return `${Math.round(minutes / (60 * 24))}일 뒤`;
};

const Stat = ({
  value,
  label,
  icon,
}: {
  value: string;
  label: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
}) => (
  <View style={styles.stat}>
    <View style={styles.iconLine}>
      {icon && <MaterialCommunityIcons name={icon} size={22} color="#ea580c" />}
      <Text style={styles.statValue}>{value}</Text>
    </View>
    <Text style={styles.muted}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  iconLine: { flexDirection: "row", alignItems: "center", gap: 6 },
  loading: { marginTop: 40 },
  center: { flex: 1, padding: 24, gap: 12, justifyContent: "center" },
  page: { padding: 20, gap: 14 },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  bar: {
    flex: 1,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.border,
    overflow: "hidden",
  },
  levelBar: {
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.border,
    overflow: "hidden",
  },
  barFill: { height: "100%", borderRadius: 5, backgroundColor: colors.correct },
  combo: { fontSize: 15, fontWeight: "700", color: "#ea580c" },
  hidden: { opacity: 0 },
  hint: { color: colors.muted, fontSize: 15 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  prompt: {
    flexShrink: 1,
    fontSize: 26,
    fontWeight: "700",
    color: colors.text,
    textAlign: "center",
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
  pressed: { transform: [{ scale: 0.98 }] },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 2,
    borderRadius: 12,
    padding: 14,
    fontSize: 18,
    color: colors.text,
  },
  correct: { backgroundColor: colors.correctSoft, borderColor: colors.correct },
  wrong: { backgroundColor: colors.wrongSoft, borderColor: colors.wrong },
  optionText: { fontSize: 16, color: colors.text },
  feedback: { gap: 10 },
  big: {
    fontSize: 28,
    fontWeight: "800",
    color: colors.text,
    textAlign: "center",
  },
  statsRow: { flexDirection: "row", gap: 10 },
  stat: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    alignItems: "center",
    gap: 4,
  },
  statValue: { fontSize: 22, fontWeight: "800", color: colors.text },
  levelBox: { gap: 8 },
  section: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.text,
    marginTop: 6,
  },
  resultRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  flex: { flex: 1 },
  up: { fontSize: 14, fontWeight: "700", color: colors.correct },
  line: { fontSize: 16, color: colors.text },
  muted: { fontSize: 14, color: colors.muted },
});
