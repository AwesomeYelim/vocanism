import {
  router,
  Stack,
  useFocusEffect,
  useLocalSearchParams,
} from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Button } from "@/components/button";
import { Footer } from "@/components/footer";
import { LinkList } from "@/components/link-list";
import { Pressable } from "@/components/pressable";
import { useScreenFit } from "@/components/screen-fit";
import { colors, column, GAP, radius } from "@/components/theme";
import { WordRow } from "@/components/word-row";
import { createDeck, findDeckBySource, saveCard } from "@/db/repo";
import { useDb } from "@/db/shared-db";
import { entryToLine, nameOf, sortDirectories } from "@/import/builtin";
import type { ParsedLine } from "@/import/parse-lines";
import { fetchDirectories, fetchEntries, indexOfToday } from "@/web-api";

const SAMPLE_COUNT = 10;

// start 부터 10개, 끝을 넘으면 앞에서 이어 붙여 항상 10개를 채웁니다
const pickWords = (lines: ParsedLine[], start: number) =>
  Array.from(
    { length: Math.min(SAMPLE_COUNT, lines.length) },
    (_, i) => lines[(start + i) % lines.length],
  );

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

// 준비된 단어장. 목록에서 하나를 누르면(주소에 dir) 그 단어장을 미리 보고 바로 외우기 시작합니다
export default function Words() {
  const { dir } = useLocalSearchParams<{ dir?: string }>();
  return dir ? <Preview dir={dir} /> : <Shelf />;
}

function Shelf() {
  const db = useDb();
  const { bottom } = useScreenFit();
  const [dirs, setDirs] = useState<string[]>([]);
  // 이미 내 단어장에 담은 것
  const [mine, setMine] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchDirectories()
      .then((found) => setDirs(sortDirectories(found)))
      .catch((e) => setError(messageOf(e)));
  }, []);
  useFocusEffect(
    useCallback(() => {
      Promise.all(dirs.map((d) => findDeckBySource(db, "builtin", d))).then(
        (ids) => setMine(new Set(dirs.filter((_, i) => ids[i]))),
        () => undefined,
      );
    }, [db, dirs]),
  );

  if (error) return <Text style={styles.status}>{error}</Text>;
  if (!dirs.length) return <ActivityIndicator style={styles.status} />;
  return (
    <ScrollView
      contentContainerStyle={[styles.page, { paddingBottom: 16 + bottom }]}
    >
      <LinkList
        items={dirs.map((d) => ({
          icon: mine.has(d) ? "check-circle" : "cards-outline",
          title: nameOf(d),
          note: mine.has(d) ? "외우는 중" : undefined,
          href: { pathname: "/words", params: { dir: d } },
        }))}
      />
      {/* ETS 가 상표를 쓸 때 넣으라고 하는 문구(www.ets.org/legal/trademarks.html) */}
      <Text style={styles.notice}>
        TOEIC·TOEFL·OPIc·TEPS·SAT 는 각 시험 기관의 상표이고, 이 앱은 그 기관과
        관계가 없습니다. This product is not endorsed or approved by ETS.
      </Text>
    </ScrollView>
  );
}

// 단어 하나는 "담은 단어"에, 맨 아래 단추는 단어장을 통째로 내 단어장에 담고 첫 화면의 길에서 그 섬으로 갑니다
function Preview({ dir }: { dir: string }) {
  const db = useDb();
  const [lines, setLines] = useState<ParsedLine[]>([]);
  const [sample, setSample] = useState<ParsedLine[]>([]);
  const [deckId, setDeckId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchEntries(dir), findDeckBySource(db, "builtin", dir)]).then(
      ([entries, id]) => {
        const all = entries.map(entryToLine);
        setLines(all);
        setSample(pickWords(all, indexOfToday(all.length)));
        setDeckId(id);
      },
      (e) => setError(messageOf(e)),
    );
  }, [db, dir]);

  const study = async () => {
    setAdding(true);
    try {
      const deck =
        deckId ??
        (await createDeck(db, {
          title: nameOf(dir),
          sourceType: "builtin",
          sourceId: dir,
          lines,
        }));
      router.dismissTo({ pathname: "/", params: { deck } });
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setAdding(false);
    }
  };

  const saveOne = async (line: ParsedLine) => {
    await saveCard(db, line);
    setSaved((s) => new Set(s).add(line.term));
  };

  return (
    <>
      <Stack.Screen options={{ title: nameOf(dir) }} />
      {error ? (
        <Text style={styles.status}>{error}</Text>
      ) : !lines.length ? (
        <ActivityIndicator style={styles.status} />
      ) : (
        <>
          <FlatList
            data={sample}
            keyExtractor={({ term }, i) => `${i}-${term}`}
            contentContainerStyle={styles.page}
            renderItem={({ item }) => (
              <View style={styles.row}>
                <WordRow term={item.term} meaning={item.meaning} />
                <Pressable
                  sfx="save"
                  onPress={() => saveOne(item)}
                  disabled={saved.has(item.term)}
                  hitSlop={8}
                  style={styles.save}
                >
                  <Text style={styles.saveText}>
                    {saved.has(item.term) ? "담음" : "+ 담기"}
                  </Text>
                </Pressable>
              </View>
            )}
            ListFooterComponent={
              <Button
                title="다른 단어 보기"
                sfx="flip"
                variant="plain"
                onPress={() =>
                  setSample(
                    pickWords(lines, Math.floor(Math.random() * lines.length)),
                  )
                }
              />
            }
          />
          <Footer>
            <Button
              title={
                adding
                  ? "담는 중…"
                  : deckId
                  ? "이어서 외우기"
                  : `${lines.length.toLocaleString()}단어 외우기`
              }
              icon="play"
              sfx="start"
              onPress={study}
              disabled={adding}
            />
          </Footer>
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  page: { ...column, padding: GAP, gap: 8 },
  status: { marginTop: 32, textAlign: "center", color: colors.muted },
  notice: { fontSize: 11, lineHeight: 16, color: colors.muted },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: radius.item,
    paddingHorizontal: GAP,
    paddingVertical: 8,
  },
  // 글의 오른쪽 끝이 칸 안쪽 끝에 맞게 왼쪽으로만 넓힙니다
  save: { minHeight: 40, justifyContent: "center", paddingLeft: 6 },
  saveText: { fontSize: 14, fontWeight: "600", color: colors.primary },
});
