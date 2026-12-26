import { useEffect, useId, useRef } from "react";
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, {
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from "react-native-svg";

import { Pop } from "@/components/pop";
import { colors } from "@/components/theme";
import { Vocano } from "@/components/vocano";
import { PAD_COLORS } from "@/game/hop";

const HEIGHT = 164;
// 바다가 시작되는 높이와, 왼쪽에 놓인 작은 섬
const HORIZON = 96;
const ISLE = { width: 180, height: 46 };
// 축하 색종이 조각 수
const PIECES = 24;

// 새벽 바다의 작은 섬에 오늘의 보카노가 서서 한마디를 건네는 그림(첫 화면의 오늘 칸, 판 끝 화면).
// 말풍선이 좁아 message 는 줄을 나눠 적습니다. party 면 활짝 웃으며 세 번 뛰고 색종이가 떨어집니다
export function VocanoScene({
  message,
  party = false,
}: {
  message: string | null;
  party?: boolean;
}) {
  // 첫 화면 위에 판 끝 화면이 뜨면 이 그림이 둘이라 색 이름을 그림마다 다르게 씁니다(같으면 숨은 쪽 것을 찾아 하늘이 빕니다)
  const id = useId();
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
          {(["sky", "sea"] as const).map((name) => (
            <LinearGradient
              key={name}
              id={`${id}${name}`}
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <Stop offset="0" stopColor={colors[name][0]} />
              <Stop offset="1" stopColor={colors[name][1]} />
            </LinearGradient>
          ))}
        </Defs>
        <Rect width="100" height={HORIZON + 4} fill={`url(#${id}sky)`} />
        {/* 잔잔한 물결이 이는 수평선 */}
        <Path
          d={`M0 ${HORIZON} q 6 -4 12.5 0 t 12.5 0 t 12.5 0 t 12.5 0 t 12.5 0 t 12.5 0 t 12.5 0 t 12.5 0 V${HEIGHT} H0 Z`}
          fill={`url(#${id}sea)`}
        />
      </Svg>
      <Svg width={ISLE.width} height={ISLE.height} style={styles.isle}>
        <Ellipse cx={90} cy={24} rx={90} ry={21} fill="#ffffff" opacity={0.4} />
        <Ellipse cx={90} cy={22} rx={80} ry={17} fill={colors.sand} />
        <Ellipse cx={90} cy={18} rx={62} ry={12} fill={colors.grass} />
      </Svg>
      <View style={styles.vocano}>
        <Vocano size={122} hops={party ? 3 : 1} joy={party} />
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
  isle: { position: "absolute", left: -8, bottom: 2 },
  vocano: { position: "absolute", left: 21, bottom: 20 },
  bubbleSpot: {
    position: "absolute",
    left: 154,
    right: 16,
    top: 0,
    bottom: 34,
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
