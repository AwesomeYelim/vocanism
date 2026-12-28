import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet } from "react-native";

import { Pressable } from "@/components/pressable";
import { colors } from "@/components/theme";
import { say } from "@/game/speech";

// 영어 발음 듣기 단추. 듣기 문제에서는 크게(size) 씁니다
export function SpeakButton({
  text,
  size = 20,
  label = `${text} 발음 듣기`,
}: {
  text: string;
  size?: number;
  label?: string;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      sfx={null}
      hitSlop={8}
      onPress={() => say(text)}
      style={[
        styles.button,
        size > 20 && { width: size * 2, height: size * 2, borderRadius: size },
      ]}
    >
      <MaterialCommunityIcons
        name="volume-high"
        size={size}
        color={colors.primary}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: 40,
    minHeight: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primarySoft,
  },
});
