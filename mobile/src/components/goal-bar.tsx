import { StyleSheet, Text, View } from "react-native";

import { BrandIcon } from "@/components/brand-icon";
import { ProgressBar } from "@/components/progress-bar";
import { colors } from "@/components/theme";

// 오늘 얻은 XP 와 하루 목표(첫 화면, 판 끝 화면)
export function GoalBar({ xp, goal }: { xp: number; goal: number }) {
  const reached = xp >= goal;
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <View style={styles.flag}>
          <BrandIcon
            name="flag"
            size={20}
            color={colors.text}
            accent={reached ? colors.correct : colors.accent}
          />
        </View>
        <Text style={styles.title}>
          {reached ? "오늘 목표 달성!" : "오늘 목표"}
        </Text>
        <Text style={styles.number}>
          {xp}/{goal} XP
        </Text>
      </View>
      <ProgressBar
        ratio={xp / goal}
        color={reached ? colors.correct : colors.accent}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  // 깃대가 아래 막대의 왼쪽 끝에 맞게(그림 안의 빈 폭만큼)
  flag: { marginLeft: -4 },
  title: { flex: 1, fontSize: 15, fontWeight: "600", color: colors.text },
  number: { fontSize: 15, fontWeight: "800", color: colors.text },
});
