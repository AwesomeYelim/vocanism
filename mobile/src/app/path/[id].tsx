import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  router,
  Stack,
  useFocusEffect,
  useLocalSearchParams,
} from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { colors } from "@/components/theme";
import { deckLessons, getDeck, type Lesson } from "@/db/repo";

// 레슨 동그라미를 좌우로 굽이치게 놓는 거리(px)
const SWAY = 70;
const CROWN_COLOR = "#f59e0b";

// 단어장 하나의 레슨 길. 10단어씩 한 레슨이고, 앞 레슨을 다 봐야 다음 레슨이 열립니다.
// 끝낸 레슨은 다시 눌러 연습할 수 있고, 왕관(최대 3개)은 그 레슨 단어를 얼마나 익혔는지입니다
export default function LessonPath() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const [title, setTitle] = useState("");
  const [lessons, setLessons] = useState<Lesson[]>([]);

  useFocusEffect(
    useCallback(() => {
      getDeck(db, id).then((d) => setTitle(d?.title ?? ""));
      deckLessons(db, id).then(setLessons);
    }, [db, id]),
  );

  const current = lessons.findIndex((l) => !l.locked && l.crowns === 0);

  return (
    <>
      <Stack.Screen
        options={{
          title: title || "레슨",
          headerRight: () => (
            <Pressable
              onPress={() =>
                router.push({ pathname: "/deck/[id]", params: { id } })
              }
              accessibilityLabel="단어 목록"
              hitSlop={10}
            >
              <MaterialCommunityIcons
                name="format-list-bulleted"
                size={22}
                color={colors.text}
              />
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={styles.page}>
        {!lessons.length && (
          <Text style={styles.muted}>
            이 단어장에는 레슨으로 풀 단어가 없어요
          </Text>
        )}
        {lessons.map((lesson) => (
          <LessonNode
            key={lesson.index}
            lesson={lesson}
            current={lesson.index === current}
            onPress={() =>
              router.push({
                pathname: "/review",
                params: { deck: id, lesson: String(lesson.index) },
              })
            }
          />
        ))}
      </ScrollView>
    </>
  );
}

function LessonNode({
  lesson,
  current,
  onPress,
}: {
  lesson: Lesson;
  current: boolean;
  onPress: () => void;
}) {
  const offset = Math.sin(lesson.index * 1.2) * SWAY;
  const done = lesson.crowns > 0;
  return (
    <View style={[styles.node, { transform: [{ translateX: offset }] }]}>
      {current && <Text style={styles.start}>시작</Text>}
      <Pressable
        disabled={lesson.locked}
        onPress={onPress}
        accessibilityLabel={`레슨 ${lesson.index + 1}`}
        style={({ pressed }) => [
          styles.circle,
          done && styles.done,
          current && styles.current,
          lesson.locked && styles.locked,
          pressed && styles.pressed,
        ]}
      >
        <MaterialCommunityIcons
          name={lesson.locked ? "lock" : done ? "crown" : "star"}
          size={32}
          color={lesson.locked ? colors.muted : "#fff"}
        />
      </Pressable>
      <Text style={styles.label}>
        레슨 {lesson.index + 1} · {lesson.cards.length}단어
      </Text>
      <View style={styles.crowns}>
        {[1, 2, 3].map((n) => (
          <MaterialCommunityIcons
            key={n}
            name="crown"
            size={14}
            color={n <= lesson.crowns ? CROWN_COLOR : colors.border}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingVertical: 24, alignItems: "center", gap: 18 },
  muted: { color: colors.muted, fontSize: 14 },
  node: { alignItems: "center", gap: 4 },
  start: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.primary,
  },
  circle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
    // 아래쪽 두꺼운 테두리로 눌리는 단추처럼 보이게 합니다
    borderBottomWidth: 6,
    borderBottomColor: "#1d4ed8",
  },
  done: { backgroundColor: CROWN_COLOR, borderBottomColor: "#b45309" },
  current: { width: 84, height: 84, borderRadius: 42 },
  locked: { backgroundColor: colors.border, borderBottomColor: "#d4d4d8" },
  pressed: { opacity: 0.7, borderBottomWidth: 2 },
  label: { fontSize: 13, fontWeight: "600", color: colors.text },
  crowns: { flexDirection: "row", gap: 2 },
});
