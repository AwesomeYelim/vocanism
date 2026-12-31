import { type ReactNode, useEffect, useRef } from "react";
import {
  Animated,
  Easing,
  Platform,
  type StyleProp,
  type ViewStyle,
} from "react-native";

// 나타날 때 아래에서 살짝 떠오르는 상자. 내용이 바뀔 때 다시 떠오르게 하려면 key 를 바꿉니다
export function FadeIn({
  children,
  delay = 0,
  style,
}: {
  children: ReactNode;
  delay?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const shown = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(shown, {
      toValue: 1,
      duration: 320,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [shown, delay]);
  const translateY = shown.interpolate({
    inputRange: [0, 1],
    outputRange: [10, 0],
  });
  return (
    <Animated.View
      style={[style, { opacity: shown, transform: [{ translateY }] }]}
    >
      {children}
    </Animated.View>
  );
}
