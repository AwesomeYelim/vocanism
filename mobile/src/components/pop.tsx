import { type ReactNode, useEffect, useRef } from "react";
import {
  Animated,
  Platform,
  type StyleProp,
  type ViewStyle,
} from "react-native";

// 나타날 때 톡 튀어나오는 상자. 내용이 바뀔 때 다시 튀게 하려면 key 를 바꿉니다
export function Pop({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(pop, {
      toValue: 1,
      friction: 4,
      tension: 90,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [pop]);
  return (
    <Animated.View
      style={[style, { opacity: pop, transform: [{ scale: pop }] }]}
    >
      {children}
    </Animated.View>
  );
}
