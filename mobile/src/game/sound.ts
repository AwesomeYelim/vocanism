// 폰 앱용 자리. 효과음은 아직 웹(sound.web.ts)에만 있고, 폰 앱은 답을 냈을 때 review/feedback.ts 의 소리와 진동만 납니다

// 누르는 소리의 종류: 보통 단추 / 시작하는 단추 / 펼치기·들어가기 / 넘기기(탭·글자·다른 단어) / 담기·저장
export type UiSound = "tap" | "start" | "open" | "flip" | "save";

export const sound = {
  load() {},
  state: () => "없음",
  idle: () => Infinity,
  ui(_name: UiSound) {},
  back() {},
  hop() {},
  rise() {},
  answer(_correct: boolean, _combo: number, _hop: boolean) {},
  strike(_correct: boolean, _combo: number) {},
  finish() {},
};
