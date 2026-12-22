// 건너기 게임(시험판): 뜻이 적힌 발판을 골라 강을 건넙니다. 화면(app/hop.tsx)과 3D 장면이 같이 쓰는 값

// 발판 색. 아래 보기 버튼도 같은 순서·같은 색이라 어느 발판인지 알 수 있습니다
export const PAD_COLORS = ["#ef4444", "#f59e0b", "#3b82f6", "#a855f7"];

// 화면이 장면에 시키는 한 번의 뛰기: 지금 줄의 pad 번 발판으로, 맞았는지, 정답 발판은 어디인지
export type HopMove = {
  id: number;
  pad: number;
  correct: boolean;
  answerPad: number;
};

export type HopSceneProps = {
  // 지금 서 있는 줄(지금까지 건넌 강 수)
  lane: number;
  // 줄마다 발판 수(보기 수)
  padCounts: number[];
  move: HopMove | null;
  // 뛰기(또는 빠졌다가 다시 나오기)가 끝나 다음 줄에 섰을 때
  onArrive: () => void;
  onPickPad: (pad: number) => void;
};
