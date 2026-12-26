import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  FlatList,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { Button } from "@/components/button";
import { Pressable } from "@/components/pressable";
import { colors } from "@/components/theme";
import { WordText } from "@/components/word-text";
import { lookupMeaning } from "@/web-api";

// 뜻을 찾아볼 수 있는 카드: 영어 단어는 있는데 뜻이 빈 것
const canLookUp = (card: CardRow) =>
  !card.meaning && !!card.term && !/[가-힣]/.test(card.term);
import {
  type CardRow,
  deleteDeck,
  fillMeaning,
  getDeck,
  listCards,
  updateCard,
} from "@/db/repo";
import { useDb } from "@/db/shared-db";

// 단어장 안 카드 목록. "확인 필요" 카드는 위에 모아 두고 눌러서 고칩니다
export default function DeckScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useDb();
  const [title, setTitle] = useState("");
  const [cards, setCards] = useState<CardRow[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ term: "", meaning: "" });
  const [filling, setFilling] = useState<string | null>(null);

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

  // 뜻이 빈 카드를 사전(웹 단어장·어근 사전, 없으면 번역)에서 찾아 채웁니다
  const fillEmpty = async () => {
    const targets = cards.filter(canLookUp);
    let found = 0;
    for (const [i, card] of targets.entries()) {
      setFilling(`뜻 찾는 중 ${i + 1}/${targets.length}`);
      const meaning = await lookupMeaning(card.term);
      if (meaning) {
        await fillMeaning(db, card.id, meaning);
        found++;
      }
    }
    setFilling(
      `${targets.length}개 중 ${found}개를 채웠어요. 자동으로 찾은 뜻이라 한 번 봐 주세요`,
    );
    load();
  };

  const emptyCount = cards.filter(canLookUp).length;

  const remove = async () => {
    await deleteDeck(db, id);
    router.back();
  };

  // 웹의 Alert 는 버튼을 띄우지 못해 브라우저 확인 창을 씁니다
  const confirmDelete = () => {
    const message = `"${title}"을(를) 지울까요? 안의 단어도 함께 지워집니다.`;
    if (Platform.OS === "web") {
      if (window.confirm(message)) remove();
      return;
    }
    Alert.alert("단어장 삭제", message, [
      { text: "취소", style: "cancel" },
      { text: "삭제", style: "destructive", onPress: remove },
    ]);
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: title || "단어장",
          headerRight: () => (
            <Pressable
              onPress={confirmDelete}
              accessibilityLabel="단어장 삭제"
              hitSlop={10}
              style={styles.trash}
            >
              <MaterialCommunityIcons
                name="trash-can-outline"
                size={22}
                color={colors.wrong}
              />
            </Pressable>
          ),
        }}
      />
      <FlatList
        contentContainerStyle={styles.page}
        data={cards}
        keyExtractor={(c) => c.id}
        ListHeaderComponent={
          emptyCount > 0 || filling ? (
            <View style={styles.fill}>
              {emptyCount > 0 && (
                <Button
                  title={`빈 뜻 ${emptyCount}개 채우기`}
                  variant="plain"
                  onPress={fillEmpty}
                  disabled={!!filling?.startsWith("뜻 찾는 중")}
                />
              )}
              {filling && <Text style={styles.note}>{filling}</Text>}
            </View>
          ) : undefined
        }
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
                placeholderTextColor={colors.muted}
              />
              <View style={styles.row}>
                <Button
                  title="취소"
                  variant="plain"
                  onPress={() => setEditing(null)}
                  style={styles.flex}
                />
                <Button
                  title="저장"
                  sfx="save"
                  onPress={saveEdit}
                  style={styles.flex}
                />
              </View>
            </View>
          ) : (
            <Pressable
              onPress={() => startEdit(item)}
              style={[styles.card, item.needs_check === 1 && styles.unsure]}
            >
              {/* 길게 눌러 고르면 뜻과 발음이 나옵니다(components/selection-translate.tsx) */}
              <Text selectable style={styles.term}>
                {item.term}
              </Text>
              <Text style={styles.meaning}>{item.meaning || "(뜻 없음)"}</Text>
              {item.note && <WordText text={item.note} style={styles.note} />}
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
  trash: { paddingHorizontal: 12 },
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
  fill: { gap: 6, marginBottom: 4 },
});
