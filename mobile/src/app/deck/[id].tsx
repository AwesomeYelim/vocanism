import { router, Stack, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { Button } from "@/components/button";
import { colors } from "@/components/theme";
import {
  type CardRow,
  deleteDeck,
  getDeck,
  listCards,
  updateCard,
} from "@/db/repo";

// 단어장 안 카드 목록. "확인 필요" 카드는 위에 모아 두고 눌러서 고칩니다
export default function DeckScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const [title, setTitle] = useState("");
  const [cards, setCards] = useState<CardRow[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ term: "", meaning: "" });

  const load = useCallback(async () => {
    const deck = await getDeck(db, id);
    setTitle(deck?.title ?? "");
    setCards(await listCards(db, id));
  }, [db, id]);

  useEffect(() => {
    load();
  }, [load]);

  const startEdit = (card: CardRow) => {
    setEditing(card.id);
    setDraft({ term: card.term, meaning: card.meaning });
  };

  const saveEdit = async () => {
    if (!editing || !draft.term.trim() || !draft.meaning.trim()) return;
    await updateCard(db, editing, draft);
    setEditing(null);
    load();
  };

  const confirmDelete = () =>
    Alert.alert("단어장 삭제", `"${title}"을(를) 지울까요?`, [
      { text: "취소", style: "cancel" },
      {
        text: "삭제",
        style: "destructive",
        onPress: async () => {
          await deleteDeck(db, id);
          router.back();
        },
      },
    ]);

  return (
    <>
      <Stack.Screen options={{ title: title || "단어장" }} />
      <FlatList
        contentContainerStyle={styles.page}
        data={cards}
        keyExtractor={(c) => c.id}
        renderItem={({ item }) =>
          editing === item.id ? (
            <View style={styles.card}>
              <TextInput
                style={styles.input}
                value={draft.term}
                onChangeText={(term) => setDraft((d) => ({ ...d, term }))}
                autoCapitalize="none"
              />
              <TextInput
                style={styles.input}
                value={draft.meaning}
                onChangeText={(meaning) => setDraft((d) => ({ ...d, meaning }))}
                placeholder="뜻"
              />
              <View style={styles.row}>
                <Button
                  title="취소"
                  variant="plain"
                  onPress={() => setEditing(null)}
                  style={styles.flex}
                />
                <Button title="저장" onPress={saveEdit} style={styles.flex} />
              </View>
            </View>
          ) : (
            <Pressable
              onPress={() => startEdit(item)}
              style={[styles.card, item.needs_check === 1 && styles.unsure]}
            >
              <Text style={styles.term}>{item.term}</Text>
              <Text style={styles.meaning}>{item.meaning || "(뜻 없음)"}</Text>
              {item.note && <Text style={styles.note}>{item.note}</Text>}
              {item.needs_check === 1 && (
                <Text style={styles.note}>확인 필요 · 눌러서 고치기</Text>
              )}
            </Pressable>
          )
        }
        ListFooterComponent={
          <Button
            title="단어장 삭제"
            variant="danger"
            onPress={confirmDelete}
            style={styles.delete}
          />
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 8 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    gap: 4,
  },
  unsure: { backgroundColor: colors.warnSoft },
  term: { fontSize: 17, fontWeight: "600", color: colors.text },
  meaning: { fontSize: 15, color: colors.text },
  note: { fontSize: 13, color: colors.muted },
  input: {
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    fontSize: 16,
    color: colors.text,
  },
  row: { flexDirection: "row", gap: 8, marginTop: 4 },
  flex: { flex: 1 },
  delete: { marginTop: 24 },
});
