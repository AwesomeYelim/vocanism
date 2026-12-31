import type { SpaceView } from "@/game/space-view";

// 우주 장면은 아직 웹(space.web.ts)에만 있고, 이 파일은 폰 앱용 빈 자리입니다.
// 진행(다음 문제로 넘어가기 등)은 화면이 맡으므로 장면이 없어도 앱은 그대로 돌아갑니다
export const space = {
  drawn: Promise.resolve(),
  // 장면을 그릴 수 없으면 true. 그때는 그림으로 대신합니다(components/space-zone.tsx)
  failed: () => true,
  subscribe: (_changed: () => void) => () => {},
  show(_view: SpaceView) {},
};
