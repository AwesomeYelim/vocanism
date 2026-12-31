import { useEffect, useRef } from "react";
import {
  Animated,
  Easing,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";

import { colors } from "@/components/theme";

// 진행 막대(ratio 0~1). 값이 바뀌면 그만큼 차오르고
export function ProgressBar({
  ratio,
  color,
  style,
}: {
  ratio: number;
  color: string;
  style?: StyleProp<ViewStyle>;
}) {
  const fill = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fill, {
      toValue: Math.min(1, ratio),
      duration: 600,
      easing: Easing.out(Easing.cubic),
      // 너비를 바꾸는 움직임이라 네이티브 드라이버를 쓸 수 없습니다
      useNativeDriver: false,
    }).start();
  }, [fill, ratio]);
  return (
    <View style={[styles.track, style]}>
      <Animated.View
        style={[
          styles.fill,
          {
            backgroundColor: color,
            width: fill.interpolate({
              inputRange: [0, 1],
              outputRange: ["0%", "100%"],
            }),
          },
        ]}
      ></Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.border,
    overflow: "hidden",
  },
  fill: { height: "100%", borderRadius: 5 },
});
