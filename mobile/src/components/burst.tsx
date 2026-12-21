import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useRef } from "react";
import { Animated, Platform, StyleSheet, Text, View } from "react-native";

const COUNT = 12;
const COLORS = ["#f59e0b", "#22c55e", "#3b82f6", "#ec4899"];

// 확신하고 맞혔을 때 카드 가운데서 별이 사방으로 터지고 "적중!" 이 튀어 오릅니다.
// 부모가 key 를 바꿔 다시 그리면 다시 터집니다
export function Burst({ label }: { label: string }) {
  const t = useRef(new Animated.Value(0)).current;
  const native = Platform.OS !== "web";

  useEffect(() => {
    Animated.timing(t, {
      toValue: 1,
      duration: 900,
      useNativeDriver: native,
    }).start();
  }, [t, native]);

  const fade = t.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [1, 1, 0],
  });
  return (
    <View pointerEvents="none" style={styles.box}>
      {Array.from({ length: COUNT }, (_, i) => {
        const angle = (2 * Math.PI * i) / COUNT;
        const reach = 110 + (i % 3) * 25;
        return (
          <Animated.View
            key={i}
            style={[
              styles.particle,
              {
                opacity: fade,
                transform: [
                  {
                    translateX: t.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, Math.cos(angle) * reach],
                    }),
                  },
                  {
                    translateY: t.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, Math.sin(angle) * reach],
                    }),
                  },
                  {
                    rotate: t.interpolate({
                      inputRange: [0, 1],
                      outputRange: ["0deg", `${i % 2 ? 180 : -180}deg`],
                    }),
                  },
                ],
              },
            ]}
          >
            <MaterialCommunityIcons
              name="star-four-points"
              size={18 + (i % 3) * 4}
              color={COLORS[i % COLORS.length]}
            />
          </Animated.View>
        );
      })}
      <Animated.View
        style={{
          opacity: fade,
          transform: [
            {
              scale: t.interpolate({
                inputRange: [0, 0.25, 1],
                outputRange: [0.3, 1.3, 1],
              }),
            },
            {
              translateY: t.interpolate({
                inputRange: [0, 1],
                outputRange: [-60, -110],
              }),
            },
          ],
        }}
      >
        <Text style={styles.label}>{label}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  particle: { position: "absolute" },
  label: {
    fontSize: 30,
    fontWeight: "900",
    color: "#f59e0b",
    textShadowColor: "rgba(0,0,0,0.15)",
    textShadowRadius: 6,
    textShadowOffset: { width: 0, height: 2 },
  },
});
