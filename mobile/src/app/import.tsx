import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { Button } from "@/components/button";
import { Pressable } from "@/components/pressable";
import { useScreenFit } from "@/components/screen-fit";
import { colors, column, GAP, radius } from "@/components/theme";
import { createDeck } from "@/db/repo";
import { useDb } from "@/db/shared-db";
import { parseNotionUrl } from "@/import/notion";
import { syncNotionPage } from "@/import/notion-sync";
import { parseLines } from "@/import/parse-lines";

const EXAMPLE = "ambitious 야심있는\ncontrary ~와 반대되는\nstart out\t시작하다";

type Mode = "paste" | "notion";

// 단어장 추가: 붙여넣기(한 줄 = 단어 뜻) 또는 웹에 게시한 Notion 페이지 링크
export default function Import() {
  // 첫 화면의 "Notion 페이지 가져오기"는 Notion 탭으로 바로 엽니다
  const params = useLocalSearchParams<{ mode?: Mode }>();
  const { bottom } = useScreenFit();
  const [mode, setMode] = useState<Mode>(
    params.mode === "notion" ? "notion" : "paste",
  );

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.flex}>
      <ScrollView
        contentContainerStyle={[styles.page, { paddingBottom: 16 + bottom }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.segment}>
          {(
            [
              ["paste", "붙여넣기"],
              ["notion", "Notion 링크"],
            ] as const
          ).map(([value, label]) => (
            <Pressable
              key={value}
              onPress={() => setMode(value)}
              style={[styles.segmentItem, mode === value && styles.segmentOn]}
            >
              <Text style={styles.segmentText}>{label}</Text>
            </Pressable>
          ))}
        </View>
        {mode === "paste" ? <PasteForm /> : <NotionForm />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function PasteForm() {
  const db = useDb();
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  const lines = useMemo(() => parseLines(text), [text]);
  const unsure = lines.filter((l) => l.needsCheck).length;

  const save = async () => {
    setSaving(true);
    try {
      const id = await createDeck(db, {
        title: title.trim() || "새 단어장",
        sourceType: "paste",
        lines,
      });
      router.replace({ pathname: "/deck/[id]", params: { id } });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Text style={styles.label}>이름</Text>
      <TextInput
        style={styles.input}
        value={title}
        onChangeText={setTitle}
        placeholder="예) 뉴욕 로펌 변호사 인터뷰"
        placeholderTextColor={colors.muted}
      />
      <Text style={styles.label}>단어 (한 줄에 하나: 단어 뜻)</Text>
      <TextInput
        style={[styles.input, styles.area]}
        value={text}
        onChangeText={setText}
        placeholder={EXAMPLE}
        placeholderTextColor={colors.muted}
        multiline
        autoCapitalize="none"
        autoCorrect={false}
        textAlignVertical="top"
      />
      <Text style={styles.summary}>
        {lines.length}단어
        {unsure > 0 &&
          ` · 확인 필요 ${unsure}개 (저장 후 단어장에서 고칠 수 있어요)`}
      </Text>
      <Button
        title="저장"
        sfx="save"
        onPress={save}
        disabled={!lines.length || saving}
      />
    </>
  );
}

function NotionForm() {
  const db = useDb();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const valid = !!parseNotionUrl(url);

  const run = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const r = await syncNotionPage(db, url.trim());
      if (!r.decks) {
        setMessage("가져올 단어를 찾지 못했어요. 토글 안에 코드블록이나 표로 단어를 적어 주세요.");
        return;
      }
      setMessage(
        `단어장 ${r.decks}개 · 새 단어 ${r.added}개 · 바뀐 단어 ${r.updated}개`,
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Text style={styles.label}>Notion 페이지 링크</Text>
      <TextInput
        style={styles.input}
        value={url}
        onChangeText={setUrl}
        placeholder="https://….notion.site/…"
        placeholderTextColor={colors.muted}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
      />
      <Text style={styles.summary}>
        Notion 에서 페이지를 "웹에 게시"해 주세요. 토글 하나가 단어장 하나가 되고,
        토글 안 코드블록 줄(단어 뜻)과 표(단어 | 뜻 | 예문)를 가져와요. 이후 앱을
        열 때 새로 적은 단어를 자동으로 가져와요.
      </Text>
      <Button
        title={busy ? "가져오는 중…" : "가져오기"}
        onPress={run}
        disabled={!valid || busy}
      />
      {message && <Text style={styles.result}>{message}</Text>}
      {message?.startsWith("단어장") && (
        <Button title="처음으로" variant="plain" onPress={() => router.back()} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { ...column, padding: GAP, gap: 10 },
  segment: {
    flexDirection: "row",
    backgroundColor: colors.border,
    borderRadius: radius.input,
    padding: 3,
  },
  segmentItem: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius.input - 3,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentOn: { backgroundColor: colors.surface },
  segmentText: { fontSize: 15, fontWeight: "600", color: colors.text },
  label: { fontSize: 15, fontWeight: "600", color: colors.text, marginTop: 6 },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.input,
    padding: 12,
    fontSize: 16,
    color: colors.text,
  },
  area: { minHeight: 260 },
  summary: { color: colors.muted, fontSize: 14, lineHeight: 20, marginVertical: 4 },
  result: { fontSize: 15, color: colors.text, marginTop: 6 },
});
