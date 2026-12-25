// 폰 앱용 자리. 건너기 화면의 효과음은 아직 웹(hop-sound.web.ts)에만 있고, 폰 앱은 review/feedback.ts 의 소리를 씁니다
export const hopSound = {
  load() {},
  state: () => "없음",
  answer(_correct: boolean, _combo: number, _hop: boolean) {},
  finish() {},
};
