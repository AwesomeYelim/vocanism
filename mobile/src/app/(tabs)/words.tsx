import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Button } from "@/components/button";
import { SpeakButton } from "@/components/speak-button";
import { colors } from "@/components/theme";
import {
  type Entry,
  fetchDirectories,
  fetchEntries,
  indexOfToday,
} from "@/web-api";

const TODAY_COUNT = 10;

// 웹과 같게 start 부터 10개, 끝을 넘으면 앞에서 이어 붙여 항상 10개를 채웁니다
const pickWords = (entries: Entry[], start: number) =>
  Array.from(
    { length: Math.min(TODAY_COUNT, entries.length) },
    (_, i) => entries[(start + i) % entries.length],
  );

// 오늘의 목표 단어: 단어장 고르기 → 오늘 10개, 다른 10개 보기
export default function Words() {
  const [dirs, setDirs] = useState<string[]>([]);
  const [dir, setDir] = useState<string | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [today, setToday] = useState<Entry[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchDirectories()
      .then((list) => {
        setDirs(list);
        setDir(list[0] ?? null);
      })
      .catch((e) => setError(String(e.message ?? e)));
  }, []);

  useEffect(() => {
    if (!dir) return;
    let alive = true;
    setToday([]);
    setError(null);
    fetchEntries(dir)
      .then((list) => {
        if (!alive) return;
        setEntries(list);
        setToday(pickWords(list, indexOfToday(list.length)));
      })
      .catch((e) => alive && setError(String(e.message ?? e)));
    return () => {
      alive = false;
    };
  }, [dir]);

  return (
    <View style={styles.flex}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.dirsBar}
        contentContainerStyle={styles.dirs}
      >
        {dirs.map((d) => (
          <Pressable
            key={d}
            onPress={() => setDir(d)}
            style={[styles.chip, d === dir && styles.chipOn]}
          >
            <Text style={[styles.chipText, d === dir && styles.chipTextOn]}>
              {d}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      {error ? (
        <Text style={styles.status}>{error}</Text>
      ) : !today.length ? (
        <ActivityIndicator style={styles.status} />
      ) : (
        <FlatList
          data={today}
          keyExtractor={([term], i) => `${i}-${term}`}
          contentContainerStyle={styles.list}
          renderItem={({ item: [term, lines] }) => (
            <View style={styles.row}>
              <View style={styles.termRow}>
                <Text style={styles.term}>{term}</Text>
                <SpeakButton text={term} />
              </View>
              {lines.map((line, i) => (
                <Text key={i} style={styles.line}>
                  {line}
                </Text>
              ))}
            </View>
          )}
          ListFooterComponent={
            <Button
              title="다른 10개 보기"
              variant="plain"
              onPress={() =>
                setToday(
                  pickWords(entries, Math.floor(Math.random() * entries.length)),
                )
              }
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  dirsBar: { flexGrow: 0, flexShrink: 0 },
  dirs: { paddingHorizontal: 12, paddingVertical: 10, gap: 6 },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 15, fontWeight: "600", color: colors.text },
  chipTextOn: { color: colors.surface },
  status: { marginTop: 32, textAlign: "center", color: colors.muted },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 8 },
  row: { backgroundColor: colors.surface, borderRadius: 12, padding: 14, gap: 4 },
  termRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  term: { flexShrink: 1, fontSize: 17, fontWeight: "700", color: colors.text },
  line: { fontSize: 15, lineHeight: 22, color: colors.muted },
});
