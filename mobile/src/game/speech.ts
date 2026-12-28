import { setAudioModeAsync } from "expo-audio";
import * as Speech from "expo-speech";

// 폰 앱의 영어 발음(기기 음성 합성). 웹은 speech.web.ts
// iPhone 의 무음 스위치가 켜져 있으면 기본 오디오 설정에서는 안 들려서,
// 처음 한 번 "무음 모드에서도 재생"으로 바꿉니다. 다른 앱 소리는 멈추지 않고 줄이기만 합니다
let audioReady: Promise<void> | null = null;
export const prepareAudio = () =>
  (audioReady ??= setAudioModeAsync({
    playsInSilentMode: true,
    interruptionMode: "duckOthers",
  }).catch(() => undefined));

export async function say(text: string) {
  await prepareAudio();
  Speech.stop();
  Speech.speak(text, { language: "en-US" });
}

export async function preload(_texts: string[]) {}

export function unlock() {}
