// 화면이 우주 장면에 알려 주는 것. 화면은 무엇을 보여 줄지만 알려 주고, 카메라와 달토끼가 거기에 맞춰 움직입니다

// 단어 하나 = 구름 바다에서 낚는 동물 하나
export type SpaceWord = {
  id: string;
  // 0 아직 안 배움(구름 밑에 있음), DIM 잊어 가는 중(빛을 잃음), 1 기억함(하늘에서 헤엄침)
  light: number;
  label?: string;
};
export const DIM = 0.35;

export type SpaceView = {
  // home: 달에 앉아 낚시하는 달토끼. ask: 지금 묻는 단어가 찌 밑에 옴. finish: 낚은 것들이 이름과 함께 하늘에서 헤엄침.
  // away: 다른 화면의 배경(하늘만)
  stage: "home" | "ask" | "finish" | "away";
  // 이번 판의 단어들
  words?: SpaceWord[];
  // 그동안 배운 단어들. 먼 하늘의 별빛 하나씩으로 뜹니다
  past?: SpaceWord[];
  // ask 에서 지금 묻는 단어
  focus?: string[];
  // 맞혔지만 이번 판에 또 물을 단어. 찌를 물기만 하고 아직 안 낚입니다
  bites?: string[];
  mood?: "wait" | "right" | "wrong";
  // 같은 어근에서 온 단어들. 이름을 다른 색으로 씁니다
  kin?: string[];
  // 글과 단추에 가리지 않는 자리(화면 높이를 1 로 본 위 끝과 아래 끝)
  zone?: [number, number];
};
