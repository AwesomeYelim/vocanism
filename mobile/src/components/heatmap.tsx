import { StyleSheet, Text, View } from "react-native";

import { colors } from "@/components/theme";

// 복습 히트맵: 한 칸이 하루, 한 열이 한 주(위가 일요일). 많이 복습한 날일수록 깊은 바다색
const SHADES = [colors.border, "#c3d7e9", "#8fb3d4", "#5585b3", colors.primary];

const shade = (count: number) =>
  SHADES[
    count === 0 ? 0 : count < 10 ? 1 : count < 30 ? 2 : count < 60 ? 3 : 4
  ];

export function Heatmap({ days }: { days: { day: string; count: number }[] }) {
  if (!days.length) return null;
  // 첫 열이 일요일부터 시작하도록 앞을 빈칸으로 채웁니다
  const lead = new Date(`${days[0].day}T00:00:00`).getDay();
  const cells = [...Array(lead).fill(null), ...days];
  const weeks: ({ day: string; count: number } | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const active = days.filter((d) => d.count > 0).length;

  return (
    <View style={styles.box}>
      <View style={styles.grid}>
        {weeks.map((week, w) => (
          <View key={w} style={styles.week}>
            {week.map((cell, d) => (
              <View
                key={d}
                style={[
                  styles.cell,
                  { backgroundColor: cell ? shade(cell.count) : "transparent" },
                ]}
              />
            ))}
          </View>
        ))}
      </View>
      <Text style={styles.caption}>
        최근 {days.length}일 중 {active}일 복습
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 6 },
  grid: { flexDirection: "row", gap: 3 },
  // 폰에서는 상자 폭을 다 채우고, 넓은 화면에서는 한 칸이 너무 커지지 않게 합니다
  week: { flex: 1, maxWidth: 20, gap: 3 },
  cell: { width: "100%", aspectRatio: 1, borderRadius: 3 },
  caption: { fontSize: 13, color: colors.muted },
});
