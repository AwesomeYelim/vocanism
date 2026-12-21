import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { colors } from "@/components/theme";
import { type Deck, listDecks } from "@/db/repo";

// 단어장마다 섬 하나. 단어를 익힐수록 새싹(배우는 중) → 나무(익힘)가 늘고,
// 절반을 익히면 집, 다 익히면 성이 생깁니다. 바다 위에 살짝 떠서 흔들립니다
const SPOTS = 12;
type Item = "sprout" | "pine-tree" | "home" | "castle";
const ITEM_COLORS: Record<Item, string> = {
  sprout: "#22c55e",
  "pine-tree": "#15803d",
  home: "#b45309",
  castle: "#7c3aed",
};
const LEGEND: [Item, string][] = [
  ["sprout", "배우는 중"],
  ["pine-tree", "익힘(3주 이상 기억)"],
  ["home", "절반 익힘"],
  ["castle", "모두 익힘"],
];
// 섬 위 자리(가로·세로 %). 타원 안에 고르게 놓습니다
const POSITIONS: [number, number][] = [
  [50, 38],
  [30, 44],
  [70, 44],
  [40, 58],
  [60, 58],
  [20, 56],
  [80, 56],
  [50, 70],
  [30, 68],
  [70, 68],
  [12, 48],
  [88, 48],
];

export default function IslandMap() {
  const db = useSQLiteContext();
  const [decks, setDecks] = useState<Deck[]>([]);

  useFocusEffect(
    useCallback(() => {
      listDecks(db)
        .then(setDecks)
        .catch(() => undefined);
    }, [db]),
  );

  const total = decks.reduce((n, d) => n + d.card_count, 0);
  const mastered = decks.reduce((n, d) => n + (d.mastered_count ?? 0), 0);

  return (
    <ScrollView style={styles.sea} contentContainerStyle={styles.page}>
      <Text style={styles.title}>나의 섬들</Text>
      <Text style={styles.sub}>
        {decks.length
          ? `${total}단어 중 ${mastered}개를 익혔어요`
          : "단어장을 만들면 섬이 생겨요"}
      </Text>
      <View style={styles.grid}>
        {decks.map((deck, i) => (
          <Island key={deck.id} deck={deck} delay={i * 300} />
        ))}
      </View>
      <View style={styles.legend}>
        {LEGEND.map(([kind, label]) => (
          <View key={kind} style={styles.legendItem}>
            <MaterialCommunityIcons
              name={kind}
              size={16}
              color={ITEM_COLORS[kind]}
            />
            <Text style={styles.legendText}>{label}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function Island({ deck, delay }: { deck: Deck; delay: number }) {
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const native = Platform.OS !== "web";
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: native,
        }),
        Animated.timing(bob, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: native,
        }),
      ]),
    );
    const timer = setTimeout(() => loop.start(), delay);
    return () => {
      clearTimeout(timer);
      loop.stop();
    };
  }, [bob, delay]);

  const count = deck.card_count || 1;
  const masteredCount = deck.mastered_count ?? 0;
  const learning = Math.max(
    0,
    deck.card_count - (deck.new_count ?? 0) - masteredCount,
  );
  const ratio = masteredCount / count;
  const trees = Math.round((SPOTS * masteredCount) / count);
  const sprouts = Math.min(
    SPOTS - trees,
    Math.ceil((SPOTS * learning) / count),
  );
  const items: Item[] = [
    ...(ratio >= 1
      ? ["castle" as const]
      : ratio >= 0.5
      ? ["home" as const]
      : []),
    ...Array<Item>(trees).fill("pine-tree"),
    ...Array<Item>(sprouts).fill("sprout"),
  ].slice(0, SPOTS);

  return (
    <Pressable
      style={({ pressed }) => [styles.island, pressed && styles.pressed]}
      onPress={() =>
        router.push({ pathname: "/path/[id]", params: { id: deck.id } })
      }
    >
      <Animated.View
        style={[
          styles.land,
          {
            transform: [
              {
                translateY: bob.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, -6],
                }),
              },
            ],
          },
        ]}
      >
        {/* 비스듬히 눕힌 타원 두 겹(모래·풀)으로 입체감을 냅니다. 풀은 익힌 만큼 넓어집니다 */}
        <View style={styles.tilt}>
          <View style={styles.shadow} />
          <View style={styles.sand} />
          <View
            style={[
              styles.grass,
              {
                transform: [
                  { scale: 0.35 + 0.6 * Math.max(ratio, learning / count / 2) },
                ],
              },
            ]}
          />
        </View>
        {items.map((item, i) => (
          <MaterialCommunityIcons
            key={i}
            name={item}
            size={24}
            color={ITEM_COLORS[item]}
            style={[
              styles.item,
              { left: `${POSITIONS[i][0]}%`, top: `${POSITIONS[i][1]}%` },
            ]}
          />
        ))}
      </Animated.View>
      <Text style={styles.name} numberOfLines={1}>
        {deck.title}
      </Text>
      <Text style={styles.count}>
        {masteredCount}/{deck.card_count} 익힘
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sea: { backgroundColor: "#dbeafe" },
  page: { padding: 16, gap: 8 },
  title: { fontSize: 24, fontWeight: "800", color: "#1e3a8a" },
  sub: { fontSize: 14, color: "#1e40af" },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 12,
  },
  island: { width: "48%", alignItems: "center" },
  pressed: { opacity: 0.7 },
  land: { width: "100%", aspectRatio: 1.3 },
  tilt: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ perspective: 400 }, { rotateX: "55deg" }],
  },
  shadow: {
    position: "absolute",
    width: "92%",
    height: "92%",
    borderRadius: 999,
    backgroundColor: "#93c5fd",
    top: "10%",
  },
  sand: {
    position: "absolute",
    width: "88%",
    height: "88%",
    borderRadius: 999,
    backgroundColor: "#fde68a",
  },
  grass: {
    position: "absolute",
    width: "80%",
    height: "80%",
    borderRadius: 999,
    backgroundColor: "#86efac",
  },
  item: { position: "absolute", marginLeft: -12, marginTop: -12 },
  name: { fontSize: 14, fontWeight: "700", color: "#1e3a8a", maxWidth: "100%" },
  count: { fontSize: 12, color: "#1e40af" },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 12,
    marginTop: 8,
  },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  legendText: { fontSize: 12, color: "#1e40af" },
});
