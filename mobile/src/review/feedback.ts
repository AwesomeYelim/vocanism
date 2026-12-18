import { type AudioPlayer, createAudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

import { prepareAudio } from "@/components/speak-button";

// 답을 낸 순간의 소리·진동. 진동은 폰 앱에서만(iPhone Safari 는 진동 API 가 없음)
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

export function answerFeedback(correct: boolean) {
  play(correct ? "correct" : "wrong").catch(() => undefined);
  if (Platform.OS === "web") return;
  Haptics.notificationAsync(
    correct
      ? Haptics.NotificationFeedbackType.Success
      : Haptics.NotificationFeedbackType.Error,
  ).catch(() => undefined);
}
