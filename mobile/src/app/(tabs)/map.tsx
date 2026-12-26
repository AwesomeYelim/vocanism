import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Button } from "@/components/button";
import { Pressable } from "@/components/pressable";
import { Sea } from "@/components/sea";
import { colors, column, GAP, radius } from "@/components/theme";
import { type Deck, listDecks } from "@/db/repo";
import { useDb, useOtherTabWrites } from "@/db/shared-db";

// 단어장마다 섬 하나. 레슨 길(app/path)과 같은 그림이고, 단어를 익힐수록 섬이 자랍니다. 바다 위에 살짝 떠서 흔들립니다
const STAGES = [
  {
    label: "아직 안 배움",
    source: require("../../../assets/images/map/sunken.webp"),
  },
  {
    label: "배우는 중",
    source: require("../../../assets/images/map/island-0.webp"),
  },
  {
    label: "익히기 시작",
    source: require("../../../assets/images/map/island-1.webp"),
  },
  {
    label: "1/4 익힘",
    source: require("../../../assets/images/map/island-2.webp"),
  },
  {
    label: "절반 익힘",
    source: require("../../../assets/images/map/island-3.webp"),
  },
  {
    label: "모두 익힘",
    source: require("../../../assets/images/map/volcano-party.webp"),
  },
];

// 단어장의 섬이 몇째 단계인지(STAGES 의 순서). "익힘"은 3주 이상 기억한 단어입니다
function stageOf(deck: Deck) {
  const mastered = deck.mastered_count ?? 0;
  if (!mastered) return deck.learning_count ? 1 : 0;
  const ratio = mastered / deck.card_count;
  return ratio >= 1 ? 5 : ratio >= 0.5 ? 4 : ratio >= 0.25 ? 3 : 2;
}

export default function IslandMap() {
  const db = useDb();
  const [decks, setDecks] = useState<Deck[]>([]);

  const reload = useCallback(() => {
    listDecks(db)
      .then(setDecks)
      .catch(() => undefined);
  }, [db]);
  useFocusEffect(reload);
  useOtherTabWrites(reload);

  const total = decks.reduce((n, d) => n + d.card_count, 0);
  const mastered = decks.reduce((n, d) => n + (d.mastered_count ?? 0), 0);

  return (
    <View style={styles.screen}>
      <Sea />
      <ScrollView contentContainerStyle={styles.page}>
        <Text style={styles.title}>나의 섬들</Text>
        <Text style={styles.sub}>
          {decks.length
            ? `${total}단어 중 ${mastered}개를 익혔어요`
            : "단어장을 만들면 섬이 생겨요"}
        </Text>
        {!decks.length && (
          <Button
            title="준비된 단어장 고르기"
            onPress={() => router.push("/words")}
          />
        )}
        <View style={styles.grid}>
          {decks.map((deck, i) => (
            <Island key={deck.id} deck={deck} delay={i * 300} />
          ))}
        </View>
        {/* 섬이 자라는 순서 */}
        <View style={styles.legend}>
          <Text style={styles.legendTitle}>단어를 익히면 섬이 자라요</Text>
          <View style={styles.legendRow}>
            {STAGES.map(({ label, source }) => (
              <View key={label} style={styles.legendItem}>
                <Image
                  source={source}
                  style={styles.legendPicture}
                  resizeMode="contain"
                />
                <Text style={styles.legendText}>{label}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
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

  return (
    <Pressable
      sfx="open"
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
        <Image
          source={STAGES[stageOf(deck)].source}
          style={styles.picture}
          resizeMode="contain"
        />
      </Animated.View>
      <View style={styles.sign}>
        <Text style={styles.name} numberOfLines={2}>
          {deck.title}
        </Text>
        <Text style={styles.count}>
          배우는 중 {deck.learning_count ?? 0} · 익힘 {deck.mastered_count ?? 0}
          /{deck.card_count}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { ...column, maxWidth: 960, padding: GAP, gap: 8 },
  title: { fontSize: 24, fontWeight: "800", color: colors.primaryEdge },
  sub: { fontSize: 15, fontWeight: "600", color: colors.primaryEdge },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-evenly",
    rowGap: 16,
  },
  // 폰에서는 한 줄에 둘, 넓은 화면에서는 커지지 않고 더 많이
  island: { width: "48%", maxWidth: 220, alignItems: "center" },
  pressed: { transform: [{ scale: 0.96 }] },
  land: { width: "100%", aspectRatio: 1.05 },
  picture: { width: "100%", height: "100%" },
  // 섬 앞의 이름표(레슨 길의 이름표와 같은 모양)
  sign: {
    maxWidth: "100%",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  name: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.text,
    textAlign: "center",
  },
  count: { fontSize: 12, color: colors.muted, textAlign: "center" },
  legend: {
    marginTop: 16,
    padding: GAP,
    gap: 8,
    borderRadius: radius.box,
    backgroundColor: "#ffffff99",
  },
  legendTitle: { fontSize: 15, fontWeight: "800", color: colors.primaryEdge },
  legendRow: { flexDirection: "row", flexWrap: "wrap", rowGap: 8 },
  legendItem: { width: "33.3%", alignItems: "center", gap: 2 },
  legendPicture: { width: 72, height: 72 },
  legendText: { fontSize: 12, fontWeight: "600", color: colors.primaryEdge },
});
