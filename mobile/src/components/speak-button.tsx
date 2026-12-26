import { MaterialCommunityIcons } from "@expo/vector-icons";
import { setAudioModeAsync } from "expo-audio";
import * as Speech from "expo-speech";
import { StyleSheet } from "react-native";

import { Pressable } from "@/components/pressable";
import { watchSpeech } from "@/components/speech-diag";
import { colors } from "@/components/theme";

// iPhone 의 무음 스위치가 켜져 있으면 기본 오디오 설정에서는 발음이 안 들려서,
// 처음 누를 때 한 번 "무음 모드에서도 재생"으로 바꿉니다. 다른 앱 소리는 멈추지 않고 줄이기만 합니다
let audioReady: Promise<void> | null = null;
export const prepareAudio = () =>
  (audioReady ??= setAudioModeAsync({
    playsInSilentMode: true,
    interruptionMode: "duckOthers",
  }).catch(() => undefined));

// 영어 발음 읽기 (기기 음성 합성, 인터넷 필요 없음). auto: 누르지 않았는데 읽는 것(듣기 문제가 나오자마자).
// watchSpeech 는 웹에서 일어난 일을 적어 두기만 합니다(speech-diag.tsx, 원인을 찾으면 지움)
export const speak = async (text: string, auto = false) => {
  await prepareAudio();
  const watch = watchSpeech(auto ? "auto" : "tap");
  Speech.stop();
  Speech.speak(text, { language: "en-US", ...watch.callbacks });
  watch.after();
};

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
      onPress={() => speak(text)}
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
