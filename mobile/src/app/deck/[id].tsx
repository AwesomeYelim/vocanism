import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  router,
  Stack,
  useFocusEffect,
  useLocalSearchParams,
} from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, StyleSheet, Text, TextInput, View } from "react-native";

import { Button } from "@/components/button";
import { ChipBar } from "@/components/chip-bar";
import { confirm } from "@/components/confirm";
import { Footer } from "@/components/footer";
import { Pressable } from "@/components/pressable";
import { SpeakButton } from "@/components/speak-button";
import { colors, column, GAP, radius } from "@/components/theme";
import { WordText } from "@/components/word-text";
import { lookupMeaning } from "@/web-api";
import {
  type CardRow,
  deleteDeck,
  fillMeaning,
  getDeck,
  listCards,
  updateCard,
} from "@/db/repo";
import { useDb } from "@/db/shared-db";
import { DIM } from "@/game/space-view";
import { type Lesson, loadLessons } from "@/review/sky";

// 뜻을 찾아볼 수 있는 카드: 영어 단어는 있는데 뜻이 빈 것
const canLookUp = (card: CardRow) =>
  !card.meaning && !!card.term && !/[가-힣]/.test(card.term);

// 흐려지거나 꺼진 별이 가장 많은 레슨
const faintest = (lessons: Lesson[]) => {
  const light = (l: Lesson) =>
    l.stars.reduce((sum, s) => sum + s.light, 0) / l.stars.length;
  return lessons.reduce((a, b) => (light(b) < light(a) ? b : a));
};

// 단어장 하나: 맨 위에 배운 별자리(눌러서 다시 연습), 그 아래 단어 목록, 맨 아래에 다음 별자리를 배우는 단추.
// 단어를 누르면 고칩니다("확인 필요" 카드는 위에 모아 둠)
export default function DeckScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useDb();
  const [title, setTitle] = useState("");
  const [cards, setCards] = useState<CardRow[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ term: "", meaning: "" });
  const [filling, setFilling] = useState<string | null>(null);
  // 이 단어장의 별자리들(뜻이 없는 단어뿐이면 비어 있음)
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const next = lessons.find((l) => !l.locked && !l.learned);
  const learned = lessons.filter((l) => l.learned);

  const load = useCallback(async () => {
    const deck = await getDeck(db, id);
    setTitle(deck?.title ?? "");
    setCards(await listCards(db, id));
    setLessons((await loadLessons(db)).filter((l) => l.deckId === id));
  }, [db, id]);

  // 레슨을 하고 돌아오면 다음 레슨으로 바뀌어 있게 다시 읽습니다
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const startEdit = (card: CardRow) => {
    setEditing(card.id);
    setDraft({ term: card.term, meaning: card.meaning });
  };

  const saveEdit = async () => {
    if (!editing) return;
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

  const confirmDelete = () =>
    confirm(
      "단어장 삭제",
      `"${title}" 단어장과 그 안의 단어 ${cards.length}개를 지울까요? 되돌릴 수 없습니다.`,
      "삭제",
      remove,
    );

  const start = (lesson: Lesson) =>
    router.push({
      pathname: "/review",
      params: { deck: id, lesson: String(lesson.index) },
    });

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
                color={colors.text}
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
          <View style={styles.header}>
            {learned.length > 0 && (
              <>
                <Text style={styles.note}>배운 별자리를 눌러 다시 연습</Text>
                <ChipBar contentContainerStyle={styles.chips}>
                  {learned.map((l) => (
                    <Pressable
                      key={l.index}
                      sfx="start"
                      onPress={() => start(l)}
                      accessibilityLabel={`${l.index + 1}번째 별자리`}
                      style={styles.chip}
                    >
                      <MaterialCommunityIcons
                        name="star-four-points"
                        size={18}
                        color={
                          l.stars.every((s) => s.light > DIM)
                            ? colors.primary
                            : colors.idle
                        }
                      />
                      <Text style={styles.chipText}>{l.index + 1}</Text>
                    </Pressable>
                  ))}
                </ChipBar>
              </>
            )}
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
                  disabled={!draft.term.trim() || !draft.meaning.trim()}
                  style={styles.flex}
                />
              </View>
            </View>
          ) : (
            <Pressable
              onPress={() => startEdit(item)}
              style={[
                styles.card,
                styles.word,
                item.needs_check === 1 && styles.unsure,
              ]}
            >
              <SpeakButton text={item.term} />
              <View style={styles.text}>
                {/* 길게 눌러 고르면 뜻과 발음이 나옵니다(components/selection-translate.tsx) */}
                <Text selectable style={styles.term}>
                  {item.term}
                </Text>
                <Text style={styles.meaning}>
                  {item.meaning || "(뜻 없음)"}
                </Text>
                {item.note && <WordText text={item.note} style={styles.note} />}
                {item.needs_check === 1 && (
                  <Text style={styles.note}>확인 필요 · 눌러서 고치기</Text>
                )}
              </View>
              <MaterialCommunityIcons
                name="pencil-outline"
                size={18}
                color={colors.idle}
                style={styles.pencil}
              />
            </Pressable>
          )
        }
      />
      {lessons.length > 0 && (
        <Footer>
          <Button
            title={
              next ? `${next.index + 1}번째 별자리 배우기` : "다시 연습하기"
            }
            sfx="start"
            onPress={() => start(next ?? faintest(lessons))}
          />
        </Footer>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  trash: { paddingHorizontal: 12 },
  page: { ...column, padding: GAP, gap: 8 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.item,
    padding: GAP,
    gap: 4,
  },
  word: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  text: { flex: 1, gap: 4 },
  // 왼쪽 스피커 단추(40)의 가운데 높이에 맞춥니다
  pencil: { marginTop: 11 },
  unsure: { backgroundColor: colors.warnSoft },
  term: { fontSize: 17, fontWeight: "700", color: colors.text },
  meaning: { fontSize: 15, color: colors.text },
  note: { fontSize: 13, color: colors.muted },
  input: {
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.input,
    padding: 10,
    fontSize: 16,
    color: colors.text,
  },
  row: { flexDirection: "row", gap: 8, marginTop: 4 },
  flex: { flex: 1 },
  header: { gap: 10 },
  chips: { gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: colors.surface,
  },
  chipText: { fontSize: 16, fontWeight: "700", color: colors.text },
});
