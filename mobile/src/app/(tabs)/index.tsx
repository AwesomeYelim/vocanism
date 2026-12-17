import { router, useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/button";
import { colors } from "@/components/theme";
import { type Deck, DAILY_NEW_LIMIT, listDecks, todayStats } from "@/db/repo";
import { type SyncResult, syncAllNotion } from "@/import/notion-sync";

// 첫 화면: 오늘 할 양, 복습 시작, 내 단어장 목록
export default function Home() {
  const db = useSQLiteContext();
  const [decks, setDecks] = useState<Deck[]>([]);
  const [stats, setStats] = useState({ answered: 0, correct: 0 });
  const [refreshing, setRefreshing] = useState(false);
  const [syncNote, setSyncNote] = useState<string | null>(null);

  const reload = useCallback(() => {
    listDecks(db).then(setDecks);
    todayStats(db).then(setStats);
  }, [db]);

  // Notion 에서 새로 적은 단어 가져오기. force 가 아니면 6시간에 한 번
  const sync = useCallback(
    async (force: boolean) => {
      try {
        const r: SyncResult = await syncAllNotion(db, force);
        if (r.added || r.updated)
          setSyncNote(`Notion 에서 새 단어 ${r.added}개 · 바뀐 단어 ${r.updated}개`);
        else if (force) setSyncNote("Notion 에 새 단어가 없어요");
      } catch (e) {
        setSyncNote(e instanceof Error ? e.message : String(e));
      }
      reload();
    },
    [db, reload],
  );

  useFocusEffect(
    useCallback(() => {
      reload();
      sync(false);
    }, [reload, sync]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await sync(true);
    setRefreshing(false);
  };

  const due = decks.reduce((n, d) => n + (d.due_count ?? 0), 0);
  const fresh = decks.reduce((n, d) => n + (d.new_count ?? 0), 0);
  const hasCards = decks.some((d) => d.card_count > 0);

  return (
    <FlatList
      contentContainerStyle={styles.page}
      data={decks}
      keyExtractor={(d) => d.id}
      refreshing={refreshing}
      onRefresh={onRefresh}
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.today}>
            <Text style={styles.todayTitle}>오늘</Text>
            <Text style={styles.todayLine}>
              복습할 단어 {due}개 · 새 단어 최대{" "}
              {Math.min(fresh, DAILY_NEW_LIMIT)}개
            </Text>
            {syncNote && <Text style={styles.muted}>{syncNote}</Text>}
            {stats.answered > 0 && (
              <Text style={styles.muted}>
                오늘 {stats.answered}문제 풀었어요 (정답 {stats.correct})
              </Text>
            )}
            <Button
              title="오늘의 복습 시작"
              onPress={() => router.push("/review")}
              disabled={!hasCards}
              style={styles.start}
            />
          </View>
          <View style={styles.row}>
            <Text style={styles.section}>내 단어장</Text>
            <Button
              title="+ 추가"
              variant="plain"
              onPress={() => router.push("/import")}
            />
          </View>
        </View>
      }
      ListEmptyComponent={
        <Text style={styles.muted}>
          아직 단어장이 없어요. "+ 추가"에서 "단어 뜻" 줄들을 붙여 넣으면
          단어장이 만들어져요.
        </Text>
      }
      renderItem={({ item }) => (
        <Pressable
          style={({ pressed }) => [styles.deck, pressed && styles.pressed]}
          onPress={() =>
            router.push({ pathname: "/deck/[id]", params: { id: item.id } })
          }
        >
          <Text style={styles.deckTitle}>{item.title}</Text>
          <Text style={styles.muted}>
            {item.card_count}단어 · 복습 {item.due_count ?? 0} · 새 단어{" "}
            {item.new_count ?? 0}
          </Text>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 10 },
  header: { gap: 20, marginBottom: 4 },
  today: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 20,
    gap: 8,
  },
  todayTitle: { fontSize: 22, fontWeight: "700", color: colors.text },
  todayLine: { fontSize: 16, color: colors.text },
  start: { marginTop: 8 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  section: { fontSize: 18, fontWeight: "700", color: colors.text },
  deck: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 16,
    gap: 4,
  },
  pressed: { opacity: 0.6 },
  deckTitle: { fontSize: 16, fontWeight: "600", color: colors.text },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
});
