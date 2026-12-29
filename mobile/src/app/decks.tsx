import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, Stack, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/button";
import { confirm } from "@/components/confirm";
import { Footer } from "@/components/footer";
import { MasteryRing } from "@/components/mastery-ring";
import { Pressable } from "@/components/pressable";
import { useScreenFit } from "@/components/screen-fit";
import { colors, column, GAP, radius } from "@/components/theme";
import { type Deck, deleteDeck, listDecks } from "@/db/repo";
import { useDb } from "@/db/shared-db";
import { useSync } from "@/sync/use-sync";

// 내 단어장 목록(최근에 넣거나 공부한 것부터). 누르면 그 단어장의 단어와 시작 단추가 나옵니다.
// 당기면 다른 기기, Notion 과 바로 맞춥니다. 오른쪽 위 "선택"을 누르면 여러 개를 골라 한 번에 지웁니다
export default function Decks() {
  const db = useDb();
  const { bottom } = useScreenFit();
  const [decks, setDecks] = useState<Deck[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // 선택한 단어장(고르는 중이 아니면 null)
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const reload = useCallback(() => {
    listDecks(db).then(
      (found) => {
        setDecks(found);
        setLoaded(true);
      },
      () => undefined,
    );
  }, [db]);
  useFocusEffect(reload);
  const { notes, sync } = useSync(reload);

  const onRefresh = async () => {
    setRefreshing(true);
    await sync(true);
    setRefreshing(false);
  };

  const chosen = decks.filter((d) => picked?.has(d.id));
  const toggle = (id: string) => {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    setPicked(next);
  };
  const confirmDelete = () => {
    const words = chosen.reduce((n, d) => n + d.card_count, 0);
    const notion = chosen.some((d) => d.source_type === "notion")
      ? " Notion 에 남아 있어도 다시 가져오지 않습니다."
      : "";
    confirm(
      "단어장 삭제",
      `단어장 ${chosen.length}개와 그 안의 단어 ${words}개를 지울까요? 되돌릴 수 없습니다.${notion}`,
      "삭제",
      async () => {
        for (const deck of chosen) await deleteDeck(db, deck.id);
        setPicked(null);
        reload();
        sync(false);
      },
    );
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: picked ? "단어장 선택" : "내 단어장",
          headerRight: () =>
            decks.length > 0 && (
              <Pressable
                onPress={() => setPicked(picked ? null : new Set())}
                hitSlop={4}
                style={styles.edit}
              >
                <Text style={styles.editText}>{picked ? "취소" : "선택"}</Text>
              </Pressable>
            ),
        }}
      />
      <FlatList
        contentContainerStyle={[
          styles.page,
          { paddingBottom: 16 + (picked ? 0 : bottom) },
        ]}
        data={decks}
        extraData={picked}
        keyExtractor={(d) => d.id}
        refreshing={refreshing}
        onRefresh={onRefresh}
        ListHeaderComponent={
          <View style={styles.header}>
            {picked ? (
              <Button
                title={chosen.length < decks.length ? "모두 선택" : "모두 해제"}
                variant="plain"
                onPress={() =>
                  setPicked(
                    new Set(
                      chosen.length < decks.length
                        ? decks.map((d) => d.id)
                        : [],
                    ),
                  )
                }
              />
            ) : (
              <Button
                title="단어 넣기"
                icon="plus"
                variant="plain"
                onPress={() => router.push("/import")}
              />
            )}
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
        ListEmptyComponent={
          loaded ? (
            <Text style={styles.empty}>아직 단어장이 없어요</Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <Pressable
            sfx={picked ? "tap" : "open"}
            style={({ pressed }) => [
              styles.deck,
              picked?.has(item.id) && styles.deckPicked,
              pressed && styles.deckPressed,
            ]}
            onPress={() =>
              picked
                ? toggle(item.id)
                : router.push({
                    pathname: "/deck/[id]",
                    params: { id: item.id },
                  })
            }
          >
            {picked ? (
              <MaterialCommunityIcons
                name={picked.has(item.id) ? "check-circle" : "circle-outline"}
                size={32}
                color={picked.has(item.id) ? colors.primary : colors.idle}
                style={styles.check}
              />
            ) : (
              <MasteryRing
                ratio={item.card_count ? learned(item) / item.card_count : 0}
              />
            )}
            <View style={styles.deckText}>
              <Text style={styles.deckTitle}>{item.title}</Text>
              <Text style={styles.muted}>
                단어 {item.card_count}개 중 {learned(item)}개 배움
              </Text>
            </View>
          </Pressable>
        )}
      />
      {picked && (
        <Footer>
          <Button
            title={chosen.length ? `${chosen.length}개 삭제` : "삭제"}
            variant="danger"
            disabled={!chosen.length}
            onPress={confirmDelete}
          />
        </Footer>
      )}
    </>
  );
}

// 한 번이라도 배운 단어 수(단어가 없는 단어장은 합계가 null)
const learned = (deck: Deck) =>
  (deck.learning_count ?? 0) + (deck.mastered_count ?? 0);

const styles = StyleSheet.create({
  edit: { minHeight: 44, justifyContent: "center", paddingHorizontal: GAP },
  editText: { fontSize: 16, fontWeight: "700", color: colors.text },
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
  deckPicked: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  // 숙련도 링과 같은 폭이라 고르는 중에도 제목이 움직이지 않습니다
  check: { width: 48, height: 48, lineHeight: 48, textAlign: "center" },
  deckText: { flex: 1, gap: 2 },
  empty: { marginTop: 24, textAlign: "center", color: colors.muted },
  deckTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
});
