import { MaterialCommunityIcons } from "@expo/vector-icons";
import { setAudioModeAsync } from "expo-audio";
import * as Speech from "expo-speech";
import { Platform, StyleSheet } from "react-native";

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

// 웹: 읽던 것을 멈춘(cancel) 그 순간에 곧바로 다음 것을 읽으라고 하지 않습니다.
// iPhone 기록(2026-12-26)에서, 읽는 중에 멈추고 곧바로 읽은 문장은 시작 알림 없이 4~13ms 만에 끝났습니다(소리가 났는지는 모름).
// 그래서 멈출 것이 있을 때만 멈추고, 잠깐 기다렸다가 읽습니다
const AFTER_CANCEL_MS = 200;
let canceledAt = -Infinity;
let turn = 0;

// 영어로 읽습니다(화면에서 고른 글자를 읽을 때도 씀: selection-translate.tsx).
// 기다리는 사이 다른 읽기가 오면 나중 것만 읽고, 이 읽기는 false 를 돌려줍니다
export async function say(text: string, callbacks: Speech.SpeechOptions = {}) {
  if (Platform.OS === "web") {
    const mine = ++turn;
    const synth = window.speechSynthesis;
    if (synth.speaking || synth.pending) {
      synth.cancel();
      canceledAt = performance.now();
    }
    const wait = canceledAt + AFTER_CANCEL_MS - performance.now();
    if (wait > 0) {
      await new Promise((resolve) => setTimeout(resolve, wait));
      if (mine !== turn) return false;
    }
  } else Speech.stop();
  Speech.speak(text, { language: "en-US", ...callbacks });
  return true;
}

// 영어 발음 읽기 (기기 음성 합성, 인터넷 필요 없음). auto: 누르지 않았는데 읽는 것(듣기 문제가 나오자마자).
// watchSpeech 는 웹에서 일어난 일을 적어 두기만 합니다(speech-diag.tsx, 원인을 찾으면 지움)
export const speak = async (text: string, auto = false) => {
  await prepareAudio();
  const watch = watchSpeech(auto ? "auto" : "tap", text.length);
  watch.after(await say(text, watch.callbacks));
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
