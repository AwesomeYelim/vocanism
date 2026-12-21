import { type ReactNode, useEffect, useRef } from "react";
import { Animated, Platform, StyleSheet, View } from "react-native";

import { colors } from "@/components/theme";

// 문제 카드. 답을 내면 원근감 있게 뒤집혀 뒷면(정답)을 보여 줍니다.
// 맞으면 초록, 틀리면 빨강 테두리에 살짝 흔들립니다
export function FlipCard({
  front,
  back,
  result,
  strong,
}: {
  front: ReactNode;
  back: ReactNode;
  result: "correct" | "wrong" | null;
  // 확신했는데 틀렸을 때 더 크게 흔듭니다
  strong?: boolean;
}) {
  const turn = useRef(new Animated.Value(0)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const native = Platform.OS !== "web";

  useEffect(() => {
    Animated.spring(turn, {
      toValue: result ? 1 : 0,
      friction: 7,
      tension: 40,
      useNativeDriver: native,
    }).start();
    if (result === "wrong")
      Animated.sequence(
        (strong ? [20, -20, 16, -16, 10, -10, 0] : [8, -8, 6, -6, 0]).map((x) =>
          Animated.timing(shake, {
            toValue: x,
            duration: 50,
            useNativeDriver: native,
          }),
        ),
      ).start();
  }, [result, strong, turn, shake, native]);

  const face = (from: string, to: string) => ({
    transform: [
      { perspective: 1000 },
      { translateX: shake },
      {
        rotateY: turn.interpolate({
          inputRange: [0, 1],
          outputRange: [from, to],
        }),
      },
    ],
  });
  const tone =
    result === "correct"
      ? styles.correct
      : result === "wrong"
      ? styles.wrong
      : null;

  return (
    <View style={styles.box}>
      <Animated.View style={[styles.face, face("0deg", "180deg")]}>
        {front}
      </Animated.View>
      <Animated.View style={[styles.face, tone, face("180deg", "360deg")]}>
        {back}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { minHeight: 170 },
  face: {
    ...StyleSheet.absoluteFill,
    backfaceVisibility: "hidden",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 2,
    borderRadius: 20,
    padding: 20,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  correct: { borderColor: colors.correct, backgroundColor: colors.correctSoft },
  wrong: { borderColor: colors.wrong, backgroundColor: colors.wrongSoft },
});
