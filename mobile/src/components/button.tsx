import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, type ViewStyle } from "react-native";

import { colors } from "@/components/theme";

type Props = {
  title: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  onPress: () => void;
  variant?: "primary" | "plain" | "danger";
  disabled?: boolean;
  style?: ViewStyle;
};

// 손가락으로 누르기 쉬운 높이(44pt 이상)의 공통 버튼
export function Button({
  title,
  icon,
  onPress,
  variant = "primary",
  disabled,
  style,
}: Props) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        (pressed || disabled) && styles.dim,
        style,
      ]}
    >
      {icon && (
        <MaterialCommunityIcons
          name={icon}
          size={20}
          color={variant === "primary" ? "#fff" : colors.text}
        />
      )}
      <Text style={[styles.text, variant !== "primary" && styles.textDark]}>
        {title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: 16,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  primary: { backgroundColor: colors.primary },
  plain: { backgroundColor: colors.surface },
  danger: { backgroundColor: colors.dangerSoft },
  dim: { opacity: 0.5 },
  text: { color: "#fff", fontSize: 17, fontWeight: "600" },
  textDark: { color: colors.text },
});
