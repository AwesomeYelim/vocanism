import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { ChipBar } from "@/components/chip-bar";
import { Pressable } from "@/components/pressable";
import { colors, column, GAP, radius } from "@/components/theme";
import { messageOf } from "@/error-message";
import { rootName } from "@/review/roots";
import {
  fetchAllRoots,
  fetchEtymology,
  LETTERS,
  type RootWord,
} from "@/web-api";

// 어근 사전: 글자를 고르거나 검색(모든 글자에서 찾음) → 어근 목록 → 눌러서 뜻·유래·예시 단어 보기
export default function Roots() {
  const [letter, setLetter] = useState("A");
  const [words, setWords] = useState<RootWord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<RootWord | null>(null);
  const searching = !!query.trim();

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    setOpen(null);
    (searching ? fetchAllRoots() : fetchEtymology(letter))
      .then((res) => alive && setWords(res))
      .catch((e) => alive && setError(messageOf(e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [letter, searching]);

  // 어근이나 예시 단어에 검색어가 들어 있으면 보여 줍니다(대소문자 무시). 어근 이름이 맞는 것이 먼저입니다
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return words;
    const named = words.filter((w) => w.root?.toLowerCase().includes(q));
    const inExamples = words.filter(
      (w) =>
        !named.includes(w) &&
        Object.keys(w.ex).some((ex) => ex.toLowerCase().includes(q)),
    );
    return [
      ...named.sort(
        (a, b) => Number(rootName(b) === q) - Number(rootName(a) === q),
      ),
      ...inExamples,
    ];
  }, [words, query]);

  return (
    <View style={styles.flex}>
      <ChipBar
        contentContainerStyle={styles.letters}
        style={styles.lettersBar}
      >
        {LETTERS.map((l) => (
          <Pressable
            key={l}
            sfx="flip"
            onPress={() => {
              setLetter(l);
              setQuery("");
            }}
            style={[
              styles.letter,
              l === letter && !searching && styles.letterOn,
            ]}
          >
            <Text
              style={[
                styles.letterText,
                l === letter && !searching && styles.letterTextOn,
              ]}
            >
              {l}
            </Text>
          </Pressable>
        ))}
      </ChipBar>
      <View style={styles.searchBar}>
        <TextInput
          style={styles.search}
          value={query}
          onChangeText={setQuery}
          placeholder="어근이나 단어로 찾기"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
        />
      </View>
      {loading ? (
        <ActivityIndicator style={styles.status} />
      ) : error ? (
        <Text style={styles.status}>{error}</Text>
      ) : (
        <FlatList
          data={list}
          keyExtractor={(w, i) => `${i}-${w.root}`}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text style={styles.status}>찾는 어근이 없어요</Text>}
          renderItem={({ item }) => (
            <RootRow
              word={item}
              open={open === item}
              onPress={() => setOpen(open === item ? null : item)}
            />
          )}
        />
      )}
    </View>
  );
}

function RootRow({
  word,
  open,
  onPress,
}: {
  word: RootWord;
  open: boolean;
  onPress: () => void;
}) {
  const meaning = word.meaning.join(", ");

  return (
    <Pressable sfx="open" onPress={onPress} style={styles.row}>
      <Text style={styles.root}>{word.root.replace(/\([^)]*\)/g, "")}</Text>
      <Text style={styles.meaning}>{meaning || "-"}</Text>
      {open && (
        <View style={styles.detail}>
          <Text style={styles.detailLine}>
            어근 {word.root} · {word.from || "-"}
          </Text>
          <Text style={styles.detailLine}>
            유래 {word.origin.join(", ") || "-"}
          </Text>
          {Object.entries(word.ex).map(([term, mean]) => (
            <Text key={term} selectable style={styles.example}>
              <Text style={styles.exampleTerm}>{term}</Text> {mean}
              {word.why?.[term.toLowerCase()] && (
                <Text style={styles.why}>
                  {"\n"}
                  {word.why[term.toLowerCase()]}
                </Text>
              )}
            </Text>
          ))}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  lettersBar: { ...column, flexGrow: 0, flexShrink: 0 },
  letters: { paddingHorizontal: GAP, paddingVertical: 10, gap: 6 },
  letter: {
    minWidth: 40,
    minHeight: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  letterOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  letterText: { fontSize: 16, fontWeight: "600", color: colors.text },
  letterTextOn: { color: colors.onPrimary },
  searchBar: { ...column, paddingHorizontal: GAP, paddingBottom: 8 },
  search: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.input,
    paddingVertical: 12,
    // 테두리 1 을 더하면 아래 목록의 글과 왼쪽 끝이 맞습니다
    paddingHorizontal: GAP - 1,
    fontSize: 16,
    color: colors.text,
  },
  status: { marginTop: 24, textAlign: "center", color: colors.muted },
  list: { ...column, paddingHorizontal: GAP, paddingBottom: 24, gap: 8 },
  row: {
    backgroundColor: colors.surface,
    borderRadius: radius.item,
    padding: GAP,
    gap: 4,
  },
  root: { fontSize: 17, fontWeight: "700", color: colors.text },
  meaning: { fontSize: 15, color: colors.muted },
  detail: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 4,
  },
  detailLine: { fontSize: 14, color: colors.muted },
  example: { fontSize: 15, color: colors.text, lineHeight: 22 },
  exampleTerm: { fontWeight: "600" },
  why: { fontSize: 13, color: colors.muted },
});
