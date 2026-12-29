import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { Heatmap } from "@/components/heatmap";
import { Pressable } from "@/components/pressable";
import { useScreenFit } from "@/components/screen-fit";
import { StatTile } from "@/components/stat-tile";
import { colors, column, GAP, radius } from "@/components/theme";
import {
  DAILY_GOALS,
  dailyCounts,
  getDailyGoal,
  retentionByInterval,
  setDailyGoal,
  studyStreak,
  XP_PER_CORRECT,
  xpStats,
} from "@/db/repo";
import { useDb } from "@/db/shared-db";

// 히트맵에 보여 줄 기간(약 4달)
const HEATMAP_DAYS = 18 * 7;

// 공부 기록: 연속 일수·레벨·연속 보호권, 날마다 한 양, 기억률, 하루 목표
export default function Record() {
  const db = useDb();
  const { bottom } = useScreenFit();
  const [streak, setStreak] = useState<Awaited<
    ReturnType<typeof studyStreak>
  > | null>(null);
  const [level, setLevel] = useState<Awaited<
    ReturnType<typeof xpStats>
  > | null>(null);
  const [days, setDays] = useState<{ day: string; count: number }[]>([]);
  const [retention, setRetention] = useState<
    { label: string; total: number; rate: number }[]
  >([]);
  const [goal, setGoal] = useState(getDailyGoal);

  useEffect(() => {
    Promise.all([
      studyStreak(db).then(setStreak),
      xpStats(db).then(setLevel),
      dailyCounts(db, HEATMAP_DAYS).then(setDays),
      retentionByInterval(db).then(setRetention),
    ]).catch(() => undefined);
  }, [db]);

  return (
    <ScrollView
      contentContainerStyle={[styles.page, { paddingBottom: 16 + bottom }]}
    >
      <View style={styles.stats}>
        <StatTile
          icon="spark"
          off={!streak?.streak}
          value={streak ? String(streak.streak) : " "}
          label="일 연속"
        />
        <StatTile
          icon="star"
          value={level ? `Lv ${level.level}` : " "}
          label={level ? `${level.xp.toLocaleString()} XP` : " "}
          progress={level?.progress ?? 0}
        />
        <StatTile
          icon="buoy"
          off={!streak?.freezes}
          value={streak ? String(streak.freezes) : " "}
          label="연속 보호권"
        />
      </View>
      {!!streak?.frozenDays.length && (
        <Text style={styles.muted}>
          빠진 {streak.frozenDays.length}일을 연속 보호권으로 이었어요
        </Text>
      )}
      <View style={styles.box}>
        <Text style={styles.section}>날마다 한 복습</Text>
        <Heatmap days={days} />
      </View>
      {retention.length > 0 && (
        <View style={styles.box}>
          <Text style={styles.section}>얼마나 기억하나</Text>
          <Text style={styles.muted}>
            익힌 단어를 다시 봤을 때 바로 맞힌 비율 (다시 보기까지 걸린 날)
          </Text>
          {retention.map((r) => (
            <Text key={r.label} style={styles.line}>
              {r.label}: {r.rate}% ({r.total}번)
            </Text>
          ))}
        </View>
      )}
      <View style={styles.box}>
        <Text style={styles.section}>하루 목표</Text>
        <Text style={styles.muted}>
          하루에 맞힐 문제 수예요. 하나 맞힐 때마다 {XP_PER_CORRECT} XP 를 받고,
          공부한 날 7일마다 연속 보호권이 1개 생겨요(최대 2개).
        </Text>
        <View style={styles.chips}>
          {DAILY_GOALS.map((value) => (
            <Pressable
              key={value}
              onPress={() => {
                setDailyGoal(value);
                setGoal(value);
              }}
              style={[styles.chip, value === goal && styles.chipOn]}
            >
              <Text
                style={[styles.chipText, value === goal && styles.chipTextOn]}
              >
                {value / XP_PER_CORRECT}문제
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { ...column, padding: GAP, gap: 14 },
  stats: { flexDirection: "row", gap: 8 },
  box: {
    backgroundColor: colors.surface,
    borderRadius: radius.box,
    borderWidth: 2,
    borderColor: colors.border,
    padding: GAP,
    gap: 8,
  },
  section: { fontSize: 18, fontWeight: "700", color: colors.text },
  line: { fontSize: 16, color: colors.text },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    minHeight: 40,
    minWidth: 52,
    paddingHorizontal: 12,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 15, fontWeight: "600", color: colors.text },
  chipTextOn: { color: colors.surface },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
});
