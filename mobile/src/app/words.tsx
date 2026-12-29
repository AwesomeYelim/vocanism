import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Button } from "@/components/button";
import { ChipBar } from "@/components/chip-bar";
import { Pressable } from "@/components/pressable";
import { SpeakButton } from "@/components/speak-button";
import { colors, column, GAP, radius } from "@/components/theme";
import { WordText } from "@/components/word-text";
import { createDeck, findDeckBySource, saveCard } from "@/db/repo";
import { useDb } from "@/db/shared-db";
import { entryToLine, nameOf, sortDirectories } from "@/import/builtin";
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

// 준비된 단어장: 단어장 고르기 → 오늘 10개, 다른 10개 보기.
// 단어 하나는 "담은 단어"에, 단어장 통째로는 내 단어장에 담아 복습합니다
export default function Words() {
  const db = useDb();
  const [savedDeckId, setSavedDeckId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [dirs, setDirs] = useState<string[]>([]);
  const [dir, setDir] = useState<string | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [today, setToday] = useState<Entry[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchDirectories()
      .then((found) => {
        const list = sortDirectories(found);
        setDirs(list);
        setDir(list[0] ?? null);
      })
      .catch((e) => setError(String(e.message ?? e)));
  }, []);

  useEffect(() => {
    if (!dir) return;
    let alive = true;
    // 앞 단어장의 단어·담은 단어장이 남아 있으면 받는 동안 "통째로 담기"가 앞 단어를 새 이름으로 담으므로 비웁니다
    setEntries([]);
    setSavedDeckId(null);
    setToday([]);
    setError(null);
    findDeckBySource(db, "builtin", dir).then((id) => alive && setSavedDeckId(id));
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
  }, [db, dir]);

  // 첫 화면의 길에서 그 단어장의 섬으로 갑니다
  const study = (deck: string) =>
    router.dismissTo({ pathname: "/", params: { deck } });

  const addDeck = async () => {
    if (!dir) return;
    setAdding(true);
    try {
      const id = await createDeck(db, {
        title: nameOf(dir),
        sourceType: "builtin",
        sourceId: dir,
        lines: entries.map(entryToLine),
      });
      setSavedDeckId(id);
      study(id);
    } finally {
      setAdding(false);
    }
  };

  const saveOne = async (entry: Entry) => {
    await saveCard(db, entryToLine(entry));
    setSaved((s) => new Set(s).add(entry[0]));
  };

  return (
    <View style={styles.flex}>
      <ChipBar
        style={styles.dirsBar}
        contentContainerStyle={styles.dirs}
      >
        {dirs.map((d) => (
          <Pressable
            key={d}
            sfx="flip"
            onPress={() => setDir(d)}
            style={[styles.chip, d === dir && styles.chipOn]}
          >
            <Text style={[styles.chipText, d === dir && styles.chipTextOn]}>
              {nameOf(d)}
            </Text>
          </Pressable>
        ))}
      </ChipBar>
      {dir && entries.length > 0 && (
        <View style={styles.deckBar}>
          {savedDeckId ? (
            <Button
              title={`${nameOf(dir)} 외우기`}
              icon="play"
              sfx="start"
              onPress={() => study(savedDeckId)}
            />
          ) : (
            <Button
              title={
                adding
                  ? "담는 중…"
                  : `${nameOf(dir)} ${entries.length.toLocaleString()}단어 통째로 담기`
              }
              variant="plain"
              sfx="save"
              onPress={addDeck}
              disabled={adding}
            />
          )}
        </View>
      )}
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
                <Pressable
                  sfx="save"
                  onPress={() => saveOne([term, lines])}
                  disabled={saved.has(term)}
                  hitSlop={8}
                  style={styles.save}
                >
                  <Text style={styles.saveText}>
                    {saved.has(term) ? "담음" : "+ 담기"}
                  </Text>
                </Pressable>
              </View>
              {lines.map((line, i) => (
                <WordText key={i} text={line} style={styles.line} />
              ))}
            </View>
          )}
          ListFooterComponent={
            <View style={styles.footer}>
              <Button
                title="다른 10개 보기"
                sfx="flip"
                variant="plain"
                onPress={() =>
                  setToday(
                    pickWords(
                      entries,
                      Math.floor(Math.random() * entries.length),
                    ),
                  )
                }
              />
              {/* ETS 가 상표를 쓸 때 넣으라고 하는 문구(www.ets.org/legal/trademarks.html) */}
              <Text style={styles.notice}>
                TOEIC·TOEFL·OPIc·TEPS·SAT 는 각 시험 기관의 상표이고, 이 앱은
                그 기관과 관계가 없습니다. This product is not endorsed or
                approved by ETS.
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  dirsBar: { ...column, flexGrow: 0, flexShrink: 0 },
  dirs: { paddingHorizontal: GAP, paddingVertical: 10, gap: 6 },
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
  list: { ...column, paddingHorizontal: GAP, paddingBottom: 24, gap: 8 },
  footer: { gap: 12 },
  notice: { fontSize: 11, lineHeight: 16, color: colors.muted },
  row: { backgroundColor: colors.surface, borderRadius: radius.item, padding: GAP, gap: 4 },
  termRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  deckBar: { ...column, paddingHorizontal: GAP, paddingBottom: 8 },
  // 글의 오른쪽 끝이 칸 안쪽 끝에 맞게 왼쪽으로만 넓힙니다
  save: { minHeight: 40, justifyContent: "center", paddingLeft: 6 },
  saveText: { fontSize: 14, fontWeight: "600", color: colors.primary },
  term: { flex: 1, fontSize: 17, fontWeight: "700", color: colors.text },
  line: { fontSize: 15, lineHeight: 22, color: colors.muted },
});
