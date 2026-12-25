import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

import { ProgressBar } from "@/components/progress-bar";
import { colors } from "@/components/theme";

// 오늘 얻은 XP 와 하루 목표(첫 화면, 판 끝 화면)
export function GoalBar({ xp, goal }: { xp: number; goal: number }) {
  const reached = xp >= goal;
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <MaterialCommunityIcons
          name={reached ? "flag-checkered" : "flag-outline"}
          size={18}
          color={reached ? colors.correct : colors.text}
        />
        <Text style={styles.title}>
          {reached ? "오늘 목표 달성!" : "오늘 목표"}
        </Text>
        <Text style={styles.number}>
          {xp}/{goal} XP
        </Text>
      </View>
      <ProgressBar
        ratio={xp / goal}
        color={reached ? colors.correct : colors.gold}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  title: { flex: 1, fontSize: 15, fontWeight: "600", color: colors.text },
  number: { fontSize: 15, fontWeight: "800", color: colors.text },
});
