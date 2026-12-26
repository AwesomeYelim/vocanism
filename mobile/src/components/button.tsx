import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, Text, View, type ViewStyle } from "react-native";

import { Pressable } from "@/components/pressable";
import { colors } from "@/components/theme";
import type { UiSound } from "@/game/sound";

type Props = {
  title: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  onPress: () => void;
  variant?: "primary" | "plain" | "danger";
  // 누르는 소리(components/pressable.tsx)
  sfx?: UiSound | null;
  disabled?: boolean;
  style?: ViewStyle;
};

// 앞면 아래로 보이는 옆면의 두께. 누르면 앞면이 이만큼 내려앉습니다
const EDGE = 4;
const EDGE_COLORS = {
  primary: colors.primaryEdge,
  plain: colors.border,
  danger: colors.dangerEdge,
};

// 손가락으로 누르기 쉬운 높이(44pt 이상)의 공통 버튼.
// 옆면이 보이는 도톰한 단추라 글자만 있을 때보다 누를 수 있다는 것이 잘 보입니다
export function Button({
  title,
  icon,
  onPress,
  variant = "primary",
  sfx,
  disabled,
  style,
}: Props) {
  return (
    <Pressable
      sfx={sfx}
      onPress={onPress}
      disabled={disabled}
      style={[styles.base, disabled && styles.dim, style]}
    >
      {({ pressed }) => (
        <>
          <View
            style={[styles.edge, { backgroundColor: EDGE_COLORS[variant] }]}
          />
          <View
            style={[styles.face, styles[variant], pressed && styles.pressed]}
          >
            {icon && (
              <MaterialCommunityIcons
                name={icon}
                size={20}
                color={variant === "primary" ? "#fff" : colors.text}
              />
            )}
            <Text
              style={[styles.text, variant !== "primary" && styles.textDark]}
            >
              {title}
            </Text>
          </View>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { paddingBottom: EDGE },
  // 옆면은 앞면과 같은 크기로 EDGE 만큼 아래에 깔려 있어, 앞면이 내려앉으면 딱 가려집니다
  edge: {
    position: "absolute",
    top: EDGE,
    bottom: 0,
    left: 0,
    right: 0,
    borderRadius: 14,
  },
  face: {
    flexGrow: 1,
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: 16,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  primary: { backgroundColor: colors.primary },
  plain: {
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
  },
  danger: { backgroundColor: colors.dangerSoft },
  pressed: { transform: [{ translateY: EDGE }] },
  dim: { opacity: 0.5 },
  text: { color: "#fff", fontSize: 17, fontWeight: "700" },
  textDark: { color: colors.text },
});
