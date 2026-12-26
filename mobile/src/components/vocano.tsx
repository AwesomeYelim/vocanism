import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Image,
  type ImageSourcePropType,
  Platform,
  StyleSheet,
} from "react-native";

import { Pressable } from "@/components/pressable";
import { itemOfDay } from "@/game/hop";
import type { VocanoItem } from "@/game/models";
import { sound } from "@/game/sound";

// 보카노의 그림(웃는 얼굴, 활짝 웃는 얼굴). 복습 장면의 3D 모양을 미리 그려 둔 것이라(art/index.html),
// 3D 장면을 띄우지 않는 화면에서도 같은 모습입니다
type Faces = [smile: ImageSourcePropType, joy: ImageSourcePropType];
const PICTURES: Record<VocanoItem, Faces> = {
  plain: [
    require("../../assets/images/vocano/plain.webp"),
    require("../../assets/images/vocano/plain-joy.webp"),
  ],
  scarf: [
    require("../../assets/images/vocano/scarf.webp"),
    require("../../assets/images/vocano/scarf-joy.webp"),
  ],
  glasses: [
    require("../../assets/images/vocano/glasses.webp"),
    require("../../assets/images/vocano/glasses-joy.webp"),
  ],
  tube: [
    require("../../assets/images/vocano/tube.webp"),
    require("../../assets/images/vocano/tube-joy.webp"),
  ],
  flower: [
    require("../../assets/images/vocano/flower.webp"),
    require("../../assets/images/vocano/flower-joy.webp"),
  ],
  bow: [
    require("../../assets/images/vocano/bow.webp"),
    require("../../assets/images/vocano/bow-joy.webp"),
  ],
};

// 폴짝 뛰는 움직임의 마디: 움츠렸다가(0.2) 뛰어올라(0.52) 내려앉고(0.84) 살짝 눌렸다 돌아옵니다
const HOP_STEPS = [0, 0.2, 0.3, 0.41, 0.52, 0.63, 0.74, 0.84, 0.92, 1];
// 누른 뒤 활짝 웃고 있는 시간(ms)
const JOY_MS = 1200;

// 오늘의 보카노. 화면에 들어올 때와 누를 때 hops 번 폴짝 뜁니다(쉬지 않고 움직이지는 않아 배터리를 쓰지 않습니다).
// joy 면 늘 활짝 웃고, 아니면 눌러 줬을 때 잠깐 활짝 웃습니다
export function Vocano({
  size,
  hops = 1,
  joy = false,
}: {
  size: number;
  hops?: number;
  joy?: boolean;
}) {
  const [poked, setPoked] = useState(0);
  useEffect(() => {
    if (!poked) return;
    const timer = setTimeout(() => setPoked(0), JOY_MS);
    return () => clearTimeout(timer);
  }, [poked]);
  const hop = useRef(new Animated.Value(0)).current;
  const jump = useCallback(() => {
    Animated.loop(
      Animated.timing(hop, {
        toValue: 1,
        duration: 620,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== "web",
      }),
      { iterations: hops },
    ).start();
  }, [hop, hops]);
  useFocusEffect(jump);

  const at = (outputRange: number[]) =>
    hop.interpolate({ inputRange: HOP_STEPS, outputRange });
  const height = -0.26 * size;
  return (
    <Pressable
      sfx={null}
      onPress={() => {
        sound.hop();
        setPoked((n) => n + 1);
        jump();
      }}
      accessibilityLabel="보카노"
      style={[styles.box, { width: size }]}
    >
      <Animated.View
        style={[
          styles.shadow,
          {
            width: size * 0.16,
            height: size * 0.16,
            borderRadius: size * 0.08,
            bottom: size * 0.03,
            transform: [
              {
                scale: at([1, 1.06, 0.86, 0.74, 0.7, 0.74, 0.86, 1, 1.06, 1]),
              },
              // 동그라미를 옆으로 늘여 밑면보다 조금 큰 타원으로
              { scaleX: 5.2 },
            ],
          },
        ]}
      />
      <Animated.View
        style={{
          transformOrigin: "bottom",
          transform: [
            {
              translateY: at(
                [0, 0, 0.5, 0.86, 1, 0.86, 0.5, 0, 0, 0].map((k) => k * height),
              ),
            },
            { scaleX: at([1, 1.1, 1, 0.96, 0.96, 0.96, 1, 1, 1.08, 1]) },
            { scaleY: at([1, 0.86, 1, 1.05, 1.05, 1.05, 1, 1, 0.9, 1]) },
          ],
        }}
      >
        {/* 표정을 바꿀 때 깜빡이지 않게 두 그림을 겹쳐 두고 하나만 보입니다 */}
        {PICTURES[itemOfDay()].map((source, i) => (
          <Image
            key={i}
            source={source}
            style={[
              { width: size, height: size },
              i === 1 && StyleSheet.absoluteFill,
              { opacity: (i === 1) === (joy || !!poked) ? 1 : 0 },
            ]}
            accessibilityIgnoresInvertColors
          />
        ))}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center" },
  // 발밑 그림자. 뛰어오르면 작아집니다
  shadow: {
    position: "absolute",
    backgroundColor: "#1c2a4026",
  },
});
