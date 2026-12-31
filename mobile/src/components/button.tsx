import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, Text, type ViewStyle } from "react-native";

import { Pressable } from "@/components/pressable";
import { colors } from "@/components/theme";
import type { UiSound } from "@/game/sound";

type Props = {
  title: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  onPress: () => void;
  // primary 는 한 화면에 하나뿐인 큰 단추
  variant?: "primary" | "plain" | "danger";
  // 누르는 소리(components/pressable.tsx)
  sfx?: UiSound | null;
  disabled?: boolean;
  style?: ViewStyle;
};

// 손가락으로 누르기 쉬운 높이(44pt 이상)의 공통 버튼
export function Button({
  title,
  icon,
  onPress,
  variant = "primary",
  sfx,
  disabled,
  style,
}: Props) {
  const color = disabled
    ? colors.offText
    : variant === "primary"
    ? colors.onPrimary
    : colors.text;
  return (
    <Pressable
      sfx={sfx}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        disabled && styles.off,
        pressed && styles.pressed,
        style,
      ]}
    >
      {icon && <MaterialCommunityIcons name={icon} size={20} color={color} />}
      <Text
        style={[styles.text, variant === "primary" && styles.big, { color }]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: 28,
    paddingHorizontal: 18,
    paddingVertical: 8,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  primary: { minHeight: 56, backgroundColor: colors.primary },
  plain: { backgroundColor: colors.glass },
  danger: { minHeight: 56, backgroundColor: colors.dangerSoft },
  off: { backgroundColor: colors.off },
  pressed: { transform: [{ scale: 0.97 }] },
  text: { fontSize: 17, fontWeight: "700", textAlign: "center" },
  big: { fontSize: 19, fontWeight: "800" },
});
