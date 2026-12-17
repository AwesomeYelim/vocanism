import * as Speech from "expo-speech";
import { Pressable, StyleSheet, Text } from "react-native";

import { colors } from "@/components/theme";

// 영어 발음 듣기 (기기 음성 합성, 인터넷 필요 없음)
export function SpeakButton({ text }: { text: string }) {
  return (
    <Pressable
      accessibilityLabel={`${text} 발음 듣기`}
      hitSlop={8}
      onPress={() => {
        Speech.stop();
        Speech.speak(text, { language: "en-US" });
      }}
      style={styles.button}
    >
      <Text style={styles.icon}>🔊</Text>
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
    backgroundColor: colors.background,
  },
  icon: { fontSize: 18 },
});
