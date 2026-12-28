import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Button } from "@/components/button";
import { SpeakButton } from "@/components/speak-button";
import { colors, column, GAP, radius } from "@/components/theme";
import { WordText } from "@/components/word-text";
import { saveCard } from "@/db/repo";
import { useDb } from "@/db/shared-db";
import { entryToLine } from "@/import/builtin";
import { getMySetting, setMySetting } from "@/sync/account-db";
import { type Entry, fetchEntries, indexOfToday } from "@/web-api";

// 고정한 숙어. 웹의 핀(localStorage 'sI')과 같은 역할
const PIN_KEY = "pinnedIdiom";

const readPinned = (): Entry | null => {
  try {
    return JSON.parse(getMySetting(PIN_KEY) ?? "null");
  } catch {
    return null;
  }
};

// 오늘의 숙어: 날마다 하나, 다른 것 보기, 마음에 들면 고정
export default function Idiom() {
  const db = useDb();
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [list, setList] = useState<Entry[]>([]);
  const [current, setCurrent] = useState<Entry | null>(null);
  const [pinned, setPinned] = useState<Entry | null>(readPinned);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchEntries("idioms")
      .then((entries) => {
        setList(entries);
        setCurrent(readPinned() ?? entries[indexOfToday(entries.length)]);
      })
      .catch((e) => setError(String(e.message ?? e)));
  }, []);

  const isPinned = !!current && current[0] === pinned?.[0];

  const togglePin = () => {
    if (!current) return;
    if (isPinned) {
      setMySetting(PIN_KEY, "null");
      setPinned(null);
    } else {
      setMySetting(PIN_KEY, JSON.stringify(current));
      setPinned(current);
    }
  };

  const showAnother = () => {
    setSavedNote(null);
    setCurrent(list[Math.floor(Math.random() * list.length)]);
  };

  const save = async () => {
    if (!current) return;
    const added = await saveCard(db, entryToLine(current));
    setSavedNote(added ? "\"담은 단어\" 단어장에 담았어요" : "이미 담은 숙어예요");
  };

  if (error) return <Text style={styles.status}>{error}</Text>;
  if (!current) return <ActivityIndicator style={styles.status} />;

  const [title, lines] = current;
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Text style={styles.title}>{title}</Text>
          <SpeakButton text={title} />
        </View>
        {lines.map((line, i) => (
          <WordText key={i} text={line} style={styles.line} />
        ))}
      </View>
      <Button title="다른 숙어 보기" sfx="flip" onPress={showAnother} />
      <Button
        title="내 단어장에 담기"
        variant="plain"
        sfx="save"
        onPress={save}
      />
      {savedNote && <Text style={styles.note}>{savedNote}</Text>}
      <Button
        title={isPinned ? "고정 풀기" : "이 숙어 고정"}
        variant="plain"
        onPress={togglePin}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { ...column, padding: GAP, gap: 12 },
  status: { marginTop: 32, textAlign: "center", color: colors.muted },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.box,
    padding: GAP,
    gap: 6,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 6,
  },
  title: { flexShrink: 1, fontSize: 22, fontWeight: "700", color: colors.text },
  line: { fontSize: 16, lineHeight: 24, color: colors.text },
  note: { textAlign: "center", color: colors.muted },
});
