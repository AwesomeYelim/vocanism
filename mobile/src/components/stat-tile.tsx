import { StyleSheet, Text, View } from "react-native";

import { BrandIcon } from "@/components/brand-icon";
import { colors, radius } from "@/components/theme";

// 불씨는 연속 일수와 콤보, 별은 레벨과 XP, 튜브는 연속 보호권
const TONES = {
  spark: [colors.accent, colors.cream],
  star: [colors.gold, colors.warnSoft],
  buoy: [colors.freeze, colors.surface],
  check: [colors.correct, colors.surface],
} as const;

// 숫자 칸(첫 화면 맨 위, 판 끝 화면): 아이콘과 숫자, 그 아래 이름.
// progress 를 주면 다음 단계까지 찬 만큼 막대로 보이고, off 면 아직 없는 것이라 회색입니다
export function StatTile({
  icon,
  off,
  value,
  label,
  progress,
}: {
  icon: keyof typeof TONES;
  off?: boolean;
  value: string;
  label: string;
  progress?: number;
}) {
  const [color, accent] = off ? [colors.idle, colors.idleSoft] : TONES[icon];
  return (
    <View style={styles.tile}>
      <View style={styles.top}>
        <BrandIcon name={icon} size={22} color={color} accent={accent} />
        <Text style={styles.value}>{value}</Text>
      </View>
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
      {progress !== undefined && (
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${progress * 100}%` }]} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    backgroundColor: colors.surface,
    borderRadius: radius.box,
    borderWidth: 2,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 14,
  },
  top: { flexDirection: "row", alignItems: "center", gap: 4 },
  value: { fontSize: 20, fontWeight: "800", color: colors.text },
  label: { fontSize: 12, fontWeight: "600", color: colors.muted },
  // 막대가 있는 칸만 글자가 위로 밀리지 않게 아래 여백 위에 겹쳐 둡니다
  track: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: 5,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.border,
    overflow: "hidden",
  },
  fill: { height: "100%", borderRadius: 3, backgroundColor: colors.accent },
});
