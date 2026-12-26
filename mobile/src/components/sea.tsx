import { useId } from "react";
import { StyleSheet } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { colors } from "@/components/theme";

// 바다 배경(섬 지도, 레슨 길). 먼 쪽인 위가 밝고 아래로 갈수록 짙어집니다
export function Sea() {
  // 두 화면이 함께 떠 있을 수 있어 색 이름을 그림마다 다르게 씁니다(friend-scene.tsx 의 하늘과 같은 이유)
  const water = useId();
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={water} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.sea[0]} />
          <Stop offset="1" stopColor={colors.sea[1]} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${water})`} />
    </Svg>
  );
}
