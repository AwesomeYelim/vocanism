import { Platform, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// iPhone 맨 아래 홈 막대(끝에서 13pt 까지)에 닿지 않게 비우는 높이(pt).
// 애플이 알려 주는 안전 영역(34pt)을 다 비우면 맨 아래 단추 밑에 빈자리가 크게 남습니다
const HOME_BAR = 20;
// 홈 막대가 있는 둥근 화면 iPhone 의 긴 쪽은 812pt 이상이고, 맨 위 상태 표시줄은 높아도 62pt 입니다
const ROUND_IPHONE = 812;
const STATUS_BAR_MAX = 70;

// 이 기기의 화면에 맞추는 값.
// zoom: iPhone 의 Safari 에서 "페이지 확대/축소"를 줄여 두면 홈 화면 앱도 작아집니다. public/index.html 이 원래 크기로
//   되돌리지만 되돌리지 못한 기기에서는 줄어든 만큼의 배수(75% 면 1.33, 보통은 1)라, 작아지면 안 되는 것에 곱합니다
// bottom: 홈 막대에 가리지 않게 맨 아래에 비울 높이
export function useScreenFit() {
  // 화면 크기가 바뀌면 다시 셉니다. 줄여 본 iPhone 에서 이 값은 실제 폭(520)이 아니라 줄인 비율을 곱한 폭(390)이라 직접 잽니다
  useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  if (Platform.OS !== "web")
    return { zoom: 1, bottom: Math.min(bottom, HOME_BAR) };

  const { clientWidth: width, clientHeight: height } = document.documentElement;
  const short = Math.min(window.screen.width, window.screen.height);
  const long = Math.max(window.screen.width, window.screen.height);
  const zoom = Math.min(2, Math.max(1, Math.min(width, height) / short));
  // 홈 화면 앱은 안전 영역 값이 0 으로 오거나 창이 홈 막대 위에서 끝나는데도 34 로 올 수 있어, 창이 화면 끝까지 닿는지로 봅니다
  const app =
    (navigator as { standalone?: boolean }).standalone &&
    height > width &&
    long >= ROUND_IPHONE;
  const covered = app ? long - height / zoom < STATUS_BAR_MAX : bottom > 0;
  return { zoom, bottom: covered ? HOME_BAR * zoom : 0 };
}
