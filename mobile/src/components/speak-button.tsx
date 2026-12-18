import { MaterialCommunityIcons } from "@expo/vector-icons";
import { setAudioModeAsync } from "expo-audio";
import * as Speech from "expo-speech";
import { Pressable, StyleSheet } from "react-native";

import { colors } from "@/components/theme";

// iPhone 의 무음 스위치가 켜져 있으면 기본 오디오 설정에서는 발음이 안 들려서,
// 처음 누를 때 한 번 "무음 모드에서도 재생"으로 바꿉니다. 다른 앱 소리는 멈추지 않고 줄이기만 합니다
let audioReady: Promise<void> | null = null;
export const prepareAudio = () =>
  (audioReady ??= setAudioModeAsync({
    playsInSilentMode: true,
    interruptionMode: "duckOthers",
  }).catch(() => undefined));

// 영어 발음 듣기 (기기 음성 합성, 인터넷 필요 없음)
export function SpeakButton({ text }: { text: string }) {
  return (
    <Pressable
      accessibilityLabel={`${text} 발음 듣기`}
      hitSlop={8}
      onPress={async () => {
        await prepareAudio();
        Speech.stop();
        Speech.speak(text, { language: "en-US" });
      }}
      style={styles.button}
    >
      <MaterialCommunityIcons
        name="volume-high"
        size={20}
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
    backgroundColor: colors.background,
  },
});
