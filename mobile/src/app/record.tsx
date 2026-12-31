import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { Heatmap } from "@/components/heatmap";
import { useScreenFit } from "@/components/screen-fit";
import { colors, column, GAP, radius } from "@/components/theme";
import { dailyCounts, retentionByInterval, studyStreak } from "@/db/repo";
import { useDb } from "@/db/shared-db";
import { loadLessons } from "@/review/sky";

// 히트맵에 보여 줄 기간(약 4달)
const HEATMAP_DAYS = 18 * 7;

// 공부 기록: 켠 별과 연속 일수, 날마다 한 양, 기억률
export default function Record() {
  const db = useDb();
  const { bottom } = useScreenFit();
  const [streak, setStreak] = useState<number | null>(null);
  // 지금까지 배운 단어의 수
  const [known, setKnown] = useState<number | null>(null);
  const [days, setDays] = useState<{ day: string; count: number }[]>([]);
  const [retention, setRetention] = useState<
    { label: string; total: number; rate: number }[]
  >([]);

  useEffect(() => {
    Promise.all([
      studyStreak(db).then(setStreak),
      loadLessons(db).then((lessons) =>
        setKnown(lessons.flatMap((l) => l.words).filter((w) => w.light).length),
      ),
      dailyCounts(db, HEATMAP_DAYS).then(setDays),
      retentionByInterval(db).then(setRetention),
    ]).catch(() => undefined);
  }, [db]);

  return (
    <ScrollView
      contentContainerStyle={[styles.page, { paddingBottom: 16 + bottom }]}
    >
      <View style={styles.stats}>
        <Stat value={known} label="배운 단어" />
        <Stat value={streak} label="일 연속" />
      </View>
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
    </ScrollView>
  );
}

// 아직 세는 중이면 자리만 비워 둡니다
function Stat({ value, label }: { value: number | null; label: string }) {
  return (
    <View style={[styles.box, styles.stat]}>
      <Text style={styles.value}>{value?.toLocaleString() ?? " "}</Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { ...column, padding: GAP, gap: 14 },
  stats: { flexDirection: "row", gap: 10 },
  box: {
    backgroundColor: colors.surface,
    borderRadius: radius.box,
    padding: GAP,
    gap: 8,
  },
  section: { fontSize: 18, fontWeight: "700", color: colors.text },
  line: { fontSize: 16, color: colors.text },
  stat: { flex: 1, alignItems: "center", gap: 2 },
  value: { fontSize: 30, fontWeight: "800", color: colors.primary },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
});
