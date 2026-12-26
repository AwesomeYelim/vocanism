import { useFocusEffect } from "expo-router";
import { useCallback, useRef } from "react";
import {
  Animated,
  Easing,
  Image,
  type ImageSourcePropType,
  Platform,
  StyleSheet,
} from "react-native";

import { Pressable } from "@/components/pressable";
import { petOfDay } from "@/game/hop";
import { sound } from "@/game/sound";

// 캐릭터(Kenney Cube Pets, CC0)의 그림. public/pets 의 3D 모델을 복습 장면과 같은 빛으로 미리 그려 둔 것이라,
// 3D 장면을 띄우지 않는 화면에서도 같은 친구를 보여 줄 수 있습니다
const PICTURES: Record<string, ImageSourcePropType> = {
  bunny: require("../../assets/images/pets/bunny.webp"),
  cat: require("../../assets/images/pets/cat.webp"),
  chick: require("../../assets/images/pets/chick.webp"),
  cow: require("../../assets/images/pets/cow.webp"),
  dog: require("../../assets/images/pets/dog.webp"),
  elephant: require("../../assets/images/pets/elephant.webp"),
  giraffe: require("../../assets/images/pets/giraffe.webp"),
  hog: require("../../assets/images/pets/hog.webp"),
  lion: require("../../assets/images/pets/lion.webp"),
  monkey: require("../../assets/images/pets/monkey.webp"),
  parrot: require("../../assets/images/pets/parrot.webp"),
  pig: require("../../assets/images/pets/pig.webp"),
  tiger: require("../../assets/images/pets/tiger.webp"),
};

// 폴짝 뛰는 움직임의 마디: 움츠렸다가(0.2) 뛰어올라(0.52) 내려앉고(0.84) 살짝 눌렸다 돌아옵니다
const HOP_STEPS = [0, 0.2, 0.3, 0.41, 0.52, 0.63, 0.74, 0.84, 0.92, 1];

// 오늘의 친구. 화면에 들어올 때와 누를 때 hops 번 폴짝 뜁니다(쉬지 않고 움직이지는 않아 배터리를 쓰지 않습니다)
export function Friend({ size, hops = 1 }: { size: number; hops?: number }) {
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
        jump();
      }}
      accessibilityLabel="오늘의 친구"
      style={[styles.box, { width: size }]}
    >
      <Animated.View
        style={[
          styles.shadow,
          {
            width: size * 0.63,
            height: size * 0.11,
            borderRadius: size * 0.055,
            transform: [
              {
                scale: at([1, 1.06, 0.86, 0.74, 0.7, 0.74, 0.86, 1, 1.06, 1]),
              },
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
        <Image
          source={PICTURES[petOfDay()]}
          style={{ width: size, height: size }}
          accessibilityIgnoresInvertColors
        />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center" },
  // 발밑 그림자. 뛰어오르면 작아집니다
  shadow: {
    position: "absolute",
    bottom: 0,
    backgroundColor: "#15803d40",
  },
});
