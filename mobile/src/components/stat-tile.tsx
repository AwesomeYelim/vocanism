import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

import { colors } from "@/components/theme";

// 숫자 칸(첫 화면 맨 위, 판 끝 화면): 아이콘과 숫자, 그 아래 이름.
// progress 를 주면 다음 단계까지 찬 만큼 막대로 보입니다
export function StatTile({
  icon,
  color,
  value,
  label,
  progress,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  color: string;
  value: string;
  label: string;
  progress?: number;
}) {
  return (
    <View style={styles.tile}>
      <View style={styles.top}>
        <MaterialCommunityIcons name={icon} size={22} color={color} />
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
    borderRadius: 16,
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
  fill: { height: "100%", borderRadius: 3, backgroundColor: colors.gold },
});
