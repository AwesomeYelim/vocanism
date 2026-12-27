import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import {
  Animated,
  Easing,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Button } from "@/components/button";
import { Pressable } from "@/components/pressable";
import { colors, column, GAP, radius } from "@/components/theme";
import type { Island, Lesson } from "@/review/journey";

export const islandName = ({ title, part }: Island) =>
  part ? `${title} ${part}` : title;

const startLesson = ({ deckId }: Island, { index }: Lesson) =>
  router.push({
    pathname: "/review",
    params: { deck: deckId, lesson: String(index) },
  });

// 섬을 누르면 아래에서 올라오는 그 섬의 레슨 목록. 끝낸 레슨은 다시 눌러 연습할 수 있습니다.
// react-native 의 Modal 을 쓰지 않습니다: 웹에서 앱 바깥에 그려져 앱 글꼴이 안 먹습니다(public/index.html 의 글꼴 규칙)
export function LessonSheet({
  island,
  onClose,
}: {
  island: Island;
  onClose: () => void;
}) {
  const up = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(up, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [up]);

  const { lessons } = island;
  const next = lessons.find((l) => !l.locked && !l.crowns);
  const words = lessons.reduce((n, l) => n + l.words, 0);
  return (
    <View style={styles.cover}>
      <Animated.View style={[styles.dim, { opacity: up }]}>
        <Pressable
          sfx="open"
          onPress={onClose}
          accessibilityLabel="닫기"
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Animated.View
        style={[
          styles.sheet,
          {
            transform: [
              {
                translateY: up.interpolate({
                  inputRange: [0, 1],
                  outputRange: [320, 0],
                }),
              },
            ],
          },
        ]}
      >
        <ScrollView contentContainerStyle={styles.page}>
          <Text style={styles.title}>{islandName(island)}</Text>
          <Text style={styles.sub}>
            단어 {words}개 · 레슨 {lessons.length}개
          </Text>
          {lessons.map((lesson) => (
            <LessonRow
              key={lesson.index}
              lesson={lesson}
              now={lesson === next}
              onPress={() => startLesson(island, lesson)}
            />
          ))}
          {next && (
            <Button
              title={`레슨 ${next.index + 1} 시작`}
              icon="play"
              sfx="start"
              onPress={() => startLesson(island, next)}
              style={styles.start}
            />
          )}
          <Pressable
            sfx="open"
            hitSlop={6}
            onPress={() =>
              router.push({
                pathname: "/deck/[id]",
                params: { id: island.deckId },
              })
            }
            style={styles.link}
          >
            <Text style={styles.linkText}>단어 목록 보기</Text>
          </Pressable>
        </ScrollView>
      </Animated.View>
    </View>
  );
}

function LessonRow({
  lesson: { index, words, crowns, locked },
  now,
  onPress,
}: {
  lesson: Lesson;
  now: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      sfx="start"
      disabled={locked}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        now && styles.rowNow,
        locked && styles.rowLocked,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.name, locked && styles.lockedText]}>
        레슨 {index + 1}
      </Text>
      <Text style={[styles.words, locked && styles.lockedText]}>
        단어 {words}개
      </Text>
      {locked ? (
        <MaterialCommunityIcons name="lock" size={18} color={colors.offText} />
      ) : now ? (
        <View style={styles.chip}>
          <Text style={styles.chipText}>지금 할 차례</Text>
        </View>
      ) : (
        <View style={styles.crowns}>
          {[1, 2, 3].map((n) => (
            <MaterialCommunityIcons
              key={n}
              name="crown"
              size={16}
              color={n <= crowns ? colors.gold : colors.border}
            />
          ))}
          <MaterialCommunityIcons
            name="chevron-right"
            size={20}
            color={colors.muted}
            style={styles.chevron}
          />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, justifyContent: "flex-end" },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: "#152f4e73" },
  // 낮은 화면에서도 위에 지도가 조금 보이고, 다 못 담으면 안에서 넘겨 봅니다
  sheet: {
    ...column,
    maxHeight: "92%",
    borderTopLeftRadius: radius.box,
    borderTopRightRadius: radius.box,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  page: { paddingHorizontal: GAP, paddingTop: 20, paddingBottom: 12, gap: 8 },
  title: { fontSize: 20, fontWeight: "800", color: colors.text },
  sub: { fontSize: 14, color: colors.muted, marginTop: -4, marginBottom: 4 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 52,
    paddingHorizontal: 14,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radius.item,
  },
  rowNow: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  rowLocked: { backgroundColor: colors.background },
  pressed: { transform: [{ scale: 0.98 }] },
  name: { fontSize: 16, fontWeight: "800", color: colors.text },
  words: { flex: 1, fontSize: 13, color: colors.muted },
  lockedText: { color: colors.offText },
  crowns: { flexDirection: "row", alignItems: "center", gap: 2 },
  // 화살표 그림의 오른쪽 빈 폭만큼 밀어 줄의 끝에 맞춥니다
  chevron: { marginLeft: 4, marginRight: -6 },
  chip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    backgroundColor: colors.primary,
  },
  chipText: { fontSize: 12, fontWeight: "800", color: "#fff" },
  start: { marginTop: 4 },
  link: { alignSelf: "center", paddingHorizontal: 8, paddingVertical: 6 },
  linkText: { fontSize: 14, fontWeight: "700", color: colors.primary },
});
