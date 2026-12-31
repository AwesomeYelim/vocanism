// 화면이 우주 장면에 알려 주는 것. 화면은 무엇을 보여 줄지만 알려 주고, 카메라와 달토끼가 거기로 날아갑니다

// 별 하나 = 단어 하나
export type SpaceStar = {
  id: string;
  // 0 아직 안 배움(꺼짐), DIM 잊어 가는 중(흐려짐), 1 기억함(켜짐)
  light: number;
  label?: string;
};
export const DIM = 0.35;

export type SpaceView = {
  // home: 작은 달 위의 달토끼와 별자리. ask: 별 앞으로 날아감. finish: home 자리에서 기뻐함.
  // away: 다른 화면의 배경(하늘만)
  stage: "home" | "ask" | "finish" | "away";
  // 가까이 뜬 별자리
  stars?: SpaceStar[];
  // 먼 하늘에 뜬, 이미 배운 별자리들
  past?: SpaceStar[][];
  // ask 에서 지금 묻는 별
  focus?: string[];
  mood?: "wait" | "right" | "wrong";
  // 같은 어근에서 온 별들. 별자리 선과 다른 색으로 한 번 더 잇습니다
  kin?: string[];
  // 글과 단추에 가리지 않는 자리(화면 높이를 1 로 본 위 끝과 아래 끝)
  zone?: [number, number];
};
