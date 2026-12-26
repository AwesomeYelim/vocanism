import { Platform, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// iPhone 맨 아래 홈 막대의 자리(pt). 둥근 화면 iPhone(긴 쪽 812 이상)에만 있습니다
const HOME_BAR = 34;
const ROUND_IPHONE = 812;

// 이 기기의 화면에 맞추는 값.
// zoom: iPhone 에서 Safari 의 "페이지 확대/축소"를 줄여 두면 홈 화면 앱도 같이 작아집니다(75% 면 64 로 그린 탭 줄이 48pt 로 보임).
//   줄어든 만큼의 배수(75% 면 1.33, 보통은 1)라, 작아지면 안 되는 것에 곱합니다
// bottom: 홈 막대에 가리지 않게 맨 아래에 비울 높이
export function useScreenFit() {
  const { width, height } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  if (Platform.OS !== "web") return { zoom: 1, bottom };

  const short = Math.min(window.screen.width, window.screen.height);
  const long = Math.max(window.screen.width, window.screen.height);
  const zoom = Math.min(2, Math.max(1, Math.min(width, height) / short));
  // 안전 영역 값이 0 으로 오는 홈 화면 앱에서도 홈 막대 자리는 비웁니다
  const hidden =
    (navigator as { standalone?: boolean }).standalone &&
    height > width &&
    long >= ROUND_IPHONE;
  return { zoom, bottom: bottom || (hidden ? HOME_BAR * zoom : 0) };
}
