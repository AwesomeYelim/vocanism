import { type AudioPlayer, createAudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

import { prepareAudio } from "@/components/speak-button";
import { sound } from "@/game/sound";

// 3D 건너기 화면이 아닌 곳에서 답을 낸 순간의 소리·진동.
// 웹은 앱의 효과음(game/sound.web.ts)을 쓰고, 폰 앱은 아래 소리 파일과 진동을 씁니다(iPhone Safari 는 진동 API 가 없음)
const SOURCES = {
  correct: require("../../assets/sounds/correct.wav"),
  wrong: require("../../assets/sounds/wrong.wav"),
};
const players: Partial<Record<keyof typeof SOURCES, AudioPlayer>> = {};

async function play(name: keyof typeof SOURCES) {
  await prepareAudio();
  const player = (players[name] ??= createAudioPlayer(SOURCES[name]));
  player.seekTo(0);
  player.play();
}

export function answerFeedback(correct: boolean, combo: number) {
  if (Platform.OS === "web") return sound.strike(correct, combo);
  play(correct ? "correct" : "wrong").catch(() => undefined);
  Haptics.notificationAsync(
    correct
      ? Haptics.NotificationFeedbackType.Success
      : Haptics.NotificationFeedbackType.Error,
  ).catch(() => undefined);
}
