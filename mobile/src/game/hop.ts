import type { VocanoItem } from "@/game/models";

// 복습 화면 위쪽의 3D 건너기 장면: 문제 하나가 바다 한 줄이고, 뜻이 적힌 발판(또는 다리)으로 건넙니다.
// 복습 화면(app/review.tsx)과 3D 장면이 같이 쓰는 값

// 발판 색. 아래 보기 버튼도 같은 순서·같은 색이라 어느 발판인지 알 수 있습니다
export const PAD_COLORS = ["#f4735a", "#e9a93a", "#4e8cc0", "#9479bd"];

// 보카노는 날마다 다른 소품을 하고 나옵니다(기기 시간대의 날짜 기준). 첫 화면에서 말을 걸고 복습에서 같이 건넙니다
// (models.js 의 ITEMS 를 그대로 쓰면 첫 화면까지 3D 라이브러리를 받게 되어 이름만 따로 적습니다)
const ITEMS: VocanoItem[] = [
  "plain",
  "scarf",
  "glasses",
  "tube",
  "flower",
  "bow",
];
export const itemOfDay = () => {
  const now = new Date();
  const localMs = now.getTime() - now.getTimezoneOffset() * 60000;
  return ITEMS[Math.floor(localMs / 86400000) % ITEMS.length];
};

// 화면이 장면에 시키는 한 번의 뛰기: 지금 줄의 pad 번 발판으로, 맞았는지, 정답 발판은 어디인지(없으면 -1)
export type HopMove = {
  id: number;
  pad: number;
  correct: boolean;
  answerPad: number;
};

export type HopSceneProps = {
  item: VocanoItem;
  // 지금 서 있는 줄(지금까지 지나온 문제 수)
  lane: number;
  // 줄마다 발판 수. 1 이면 다리(쓰기·짝 맞추기 문제)
  padCounts: number[];
  move: HopMove | null;
  // 맞혀서 다음 풀밭에 내려섰을 때. 틀리면 부르지 않고, lane 이 바뀔 때 다음 풀밭에 다시 나옵니다
  onArrive: () => void;
  onPickPad: (pad: number) => void;
  // 3D 를 그리지 못했을 때(WebGL 없음). 복습 화면은 장면 없는 화면으로 바꿉니다
  onFail: () => void;
};
