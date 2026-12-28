import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/button";
import { MasteryRing } from "@/components/mastery-ring";
import { Pressable } from "@/components/pressable";
import { useScreenFit } from "@/components/screen-fit";
import { colors, column, GAP, radius } from "@/components/theme";
import { type Deck, listDecks } from "@/db/repo";
import { useDb } from "@/db/shared-db";
import { useSync } from "@/sync/use-sync";

// 내 단어장 목록. 누르면 첫 화면의 길에서 그 단어장의 섬으로 갑니다.
// 당기면 다른 기기, Notion 과 바로 맞춥니다
export default function Decks() {
  const db = useDb();
  const { bottom } = useScreenFit();
  const [decks, setDecks] = useState<Deck[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const reload = useCallback(() => {
    listDecks(db).then(setDecks, () => undefined);
  }, [db]);
  useFocusEffect(reload);
  const { notes, sync } = useSync(reload);

  const onRefresh = async () => {
    setRefreshing(true);
    await sync(true);
    setRefreshing(false);
  };

  return (
    <FlatList
      contentContainerStyle={[styles.page, { paddingBottom: 16 + bottom }]}
      data={decks}
      keyExtractor={(d) => d.id}
      refreshing={refreshing}
      onRefresh={onRefresh}
      ListHeaderComponent={
        <View style={styles.header}>
          <Button
            title="단어 넣기"
            icon="plus"
            variant="plain"
            onPress={() => router.push("/import")}
          />
          {[notes.cloud, notes.notion].map(
            (note, i) =>
              note && (
                <Text key={i} style={styles.muted}>
                  {note}
                </Text>
              ),
          )}
        </View>
      }
      renderItem={({ item }) => (
        <Pressable
          sfx="open"
          style={({ pressed }) => [styles.deck, pressed && styles.deckPressed]}
          onPress={() =>
            router.dismissTo({ pathname: "/", params: { deck: item.id } })
          }
        >
          <MasteryRing
            ratio={
              item.card_count ? (item.mastered_count ?? 0) / item.card_count : 0
            }
          />
          <View style={styles.deckText}>
            <Text style={styles.deckTitle}>{item.title}</Text>
            <Text style={styles.muted}>
              단어 {item.card_count}개 · 익힘 {item.mastered_count ?? 0}
            </Text>
          </View>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  page: { ...column, padding: GAP, gap: 10 },
  header: { gap: 6, marginBottom: 4 },
  // 누를 수 있는 칸은 아래 테두리를 두껍게 해 도톰하게 보이고, 누르면 그만큼 내려앉습니다
  deck: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.box,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderColor: colors.border,
    padding: GAP,
  },
  deckPressed: {
    borderBottomWidth: 2,
    marginBottom: 3,
    transform: [{ translateY: 3 }],
  },
  deckText: { flex: 1, gap: 2 },
  deckTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
});
