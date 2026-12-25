import { useEffect, useId, useRef } from "react";
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { Friend } from "@/components/friend";
import { Pop } from "@/components/pop";
import { colors } from "@/components/theme";
import { PAD_COLORS } from "@/game/hop";

const HEIGHT = 148;
// 축하 색종이 조각 수
const PIECES = 24;

// 하늘과 언덕 위에 오늘의 친구가 서서 한마디를 건네는 그림(첫 화면의 오늘 칸, 판 끝 화면).
// 말풍선이 좁아 message 는 줄을 나눠 적습니다. party 면 친구가 세 번 뛰고 색종이가 떨어집니다
export function FriendScene({
  message,
  party,
}: {
  message: string | null;
  party?: boolean;
}) {
  // 첫 화면 위에 판 끝 화면이 뜨면 이 그림이 둘이라 색 이름을 그림마다 다르게 씁니다(같으면 숨은 쪽 것을 찾아 하늘이 빕니다)
  const sky = useId();
  return (
    <View style={styles.scene}>
      <Svg
        width="100%"
        height={HEIGHT}
        viewBox={`0 0 100 ${HEIGHT}`}
        preserveAspectRatio="none"
        style={StyleSheet.absoluteFill}
      >
        <Defs>
          <LinearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#7dd3fc" />
            <Stop offset="1" stopColor="#e0f2fe" />
          </LinearGradient>
        </Defs>
        <Rect width="100" height={HEIGHT} fill={`url(#${sky})`} />
        <Path
          d="M0 114 C 18 94, 38 96, 56 108 S 88 102, 100 106 V148 H0 Z"
          fill="#bbf7d0"
        />
        <Path
          d="M0 130 C 22 114, 48 120, 68 128 S 92 124, 100 122 V148 H0 Z"
          fill="#86efac"
        />
      </Svg>
      <View style={[styles.cloud, styles.cloudLeft]}>
        <View style={styles.cloudTop} />
      </View>
      <View style={[styles.cloud, styles.cloudRight]}>
        <View style={styles.cloudTop} />
      </View>
      <View style={styles.friend}>
        <Friend size={108} hops={party ? 3 : 1} />
      </View>
      {message && (
        <View style={styles.bubbleSpot}>
          <Pop key={message} style={styles.bubble}>
            <View style={styles.bubbleTail} />
            <Text style={styles.bubbleText}>{message}</Text>
          </Pop>
        </View>
      )}
      {party && <Confetti />}
    </View>
  );
}

// 축하 색종이: 위에서 흩날리며 한 번 떨어집니다
function Confetti() {
  const fall = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fall, {
      toValue: 1,
      duration: 2600,
      easing: Easing.linear,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [fall]);
  return (
    <View style={[StyleSheet.absoluteFill, styles.untouchable]}>
      {Array.from({ length: PIECES }, (_, i) => {
        // 조각마다 출발이 조금씩 다릅니다(0 ~ 0.4 에 출발해 0.6 동안 떨어짐)
        const start = (i % 6) * 0.08;
        const time = {
          inputRange: [start, start + 0.6],
          extrapolate: "clamp" as const,
        };
        return (
          <Animated.View
            key={i}
            style={[
              styles.piece,
              {
                left: `${(i * 37) % 100}%`,
                backgroundColor: PAD_COLORS[i % PAD_COLORS.length],
                transform: [
                  {
                    translateY: fall.interpolate({
                      ...time,
                      outputRange: [0, HEIGHT + 14],
                    }),
                  },
                  {
                    rotate: fall.interpolate({
                      ...time,
                      outputRange: ["0deg", i % 2 ? "540deg" : "-540deg"],
                    }),
                  },
                ],
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  scene: { height: HEIGHT, overflow: "hidden" },
  cloud: {
    position: "absolute",
    width: 52,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#ffffffcc",
  },
  cloudTop: {
    position: "absolute",
    left: 12,
    top: -10,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#ffffff",
  },
  cloudLeft: { left: 30, top: 14 },
  cloudRight: { right: 34, top: 14 },
  friend: { position: "absolute", left: 14, bottom: 6 },
  bubbleSpot: {
    position: "absolute",
    left: 134,
    right: 16,
    top: 0,
    bottom: 26,
    justifyContent: "center",
    alignItems: "flex-start",
  },
  bubble: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  bubbleTail: {
    position: "absolute",
    left: -5,
    bottom: 12,
    width: 14,
    height: 14,
    borderRadius: 3,
    backgroundColor: colors.surface,
    transform: [{ rotate: "45deg" }],
  },
  bubbleText: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: "700",
    color: colors.text,
  },
  untouchable: { pointerEvents: "none" },
  // 그림 바로 위에서 기다리다가 떨어집니다
  piece: {
    position: "absolute",
    top: -14,
    width: 7,
    height: 12,
    borderRadius: 2,
  },
});
