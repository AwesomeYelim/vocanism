import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { colors } from "@/components/theme";

// 단어장의 숙련도 링: 익힌 단어 비율만큼 원이 차오릅니다
export function MasteryRing({
  ratio,
  size = 48,
}: {
  ratio: number;
  size?: number;
}) {
  const stroke = 5;
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const filled = Math.max(0, Math.min(1, ratio));
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={styles.turn}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.border}
          strokeWidth={stroke}
          fill="none"
        />
        {filled > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={filled >= 1 ? colors.correct : colors.primary}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${length * filled} ${length}`}
            fill="none"
          />
        )}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Text style={styles.label}>{Math.round(filled * 100)}%</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // 12시 방향부터 채웁니다
  turn: { transform: [{ rotate: "-90deg" }] },
  center: { alignItems: "center", justifyContent: "center" },
  label: { fontSize: 11, fontWeight: "700", color: colors.text },
});
