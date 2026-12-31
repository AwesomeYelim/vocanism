import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { Animated, Platform, StyleSheet, Text, View } from "react-native";

import { Pressable } from "@/components/pressable";
import { SpeakButton } from "@/components/speak-button";
import { colors, GAP, radius } from "@/components/theme";
import { type CardRow, masteryOf } from "@/db/repo";
import { rootName, rootsOf, whyOf } from "@/review/roots";
import { type RootWord } from "@/web-api";

const MAX_ROOTS = 2;
const MAX_DICT_WORDS = 6;
const MASTERY_COLORS: Record<ReturnType<typeof masteryOf>, string> = {
  "새 단어": colors.muted,
  "배우는 중": colors.correct,
  익힘: colors.primary,
};

// 답을 낸 뒤 단어 아래에 어근 칩이 튀어나옵니다. 누르면 이 단어가 왜 이 어근인지, 어근 뜻·유래,
// 내 단어장에서 같은 어근인 단어들(상태와 함께), 사전의 다른 단어(+ 담기)를 펼칩니다
export function RootChips({
  card,
  index,
  myCards,
  onSave,
}: {
  card: CardRow;
  index: Map<string, RootWord[]> | null;
  myCards: CardRow[];
  onSave: (term: string, meaning: string) => Promise<void>;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const pop = useRef(new Animated.Value(0)).current;
  const native = Platform.OS !== "web";

  useEffect(() => {
    Animated.spring(pop, {
      toValue: 1,
      friction: 5,
      tension: 80,
      useNativeDriver: native,
    }).start();
  }, [pop, native]);

  if (!index) return null;
  const roots = rootsOf(index, card.term).slice(0, MAX_ROOTS);
  if (!roots.length) return null;

  return (
    <Animated.View
      style={[styles.box, { opacity: pop, transform: [{ scale: pop }] }]}
    >
      <View style={styles.chips}>
        {roots.map((root) => (
          <Pressable
            key={root.root}
            sfx="open"
            onPress={() => setOpen(open === root.root ? null : root.root)}
            style={[styles.chip, open === root.root && styles.chipOn]}
          >
            <MaterialCommunityIcons
              name="sprout"
              size={18}
              color={open === root.root ? colors.onPrimary : colors.primary}
            />
            <Text
              style={[styles.chipText, open === root.root && styles.chipTextOn]}
            >
              {rootName(root)} · {root.meaning[0] ?? ""}
            </Text>
          </Pressable>
        ))}
      </View>
      {roots
        .filter((root) => root.root === open)
        .map((root) => (
          <RootPanel
            key={root.root}
            root={root}
            card={card}
            index={index}
            myCards={myCards}
            onSave={onSave}
          />
        ))}
    </Animated.View>
  );
}

function RootPanel({
  root,
  card,
  index,
  myCards,
  onSave,
}: {
  root: RootWord;
  card: CardRow;
  index: Map<string, RootWord[]>;
  myCards: CardRow[];
  onSave: (term: string, meaning: string) => Promise<void>;
}) {
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const link = whyOf(root, card.term);
  const siblings = myCards.filter(
    (c) =>
      c.id !== card.id &&
      rootsOf(index, c.term).some((r) => r.root === root.root),
  );
  const mine = new Set(myCards.map((c) => c.term.toLowerCase()));
  const dictWords = Object.entries(root.ex)
    .filter(([word]) => !mine.has(word.toLowerCase()))
    .slice(0, MAX_DICT_WORDS);

  return (
    <View style={styles.panel}>
      <Text style={styles.title}>
        {root.root} — {root.meaning.join(", ")}
      </Text>
      {!!root.origin?.length && (
        <Text style={styles.muted}>
          {root.from} {root.origin.join(", ")} 에서
        </Text>
      )}
      {link && (
        <View style={styles.why}>
          <Text style={styles.whyTerm}>{card.term}</Text>
          <Text style={styles.whyText}>{link.why}</Text>
          {link.far && (
            <Text style={styles.muted}>
              어원은 같지만 지금은 뜻이 멀어진 단어예요
            </Text>
          )}
        </View>
      )}

      <Text style={styles.section}>
        내 단어장에서 같은 어근 {siblings.length}개
      </Text>
      {siblings.length ? (
        siblings.map((c) => (
          <View key={c.id} style={styles.row}>
            <View
              style={[
                styles.dot,
                { backgroundColor: MASTERY_COLORS[masteryOf(c)] },
              ]}
            />
            <Text style={styles.term}>{c.term}</Text>
            <Text style={[styles.muted, styles.flex]} numberOfLines={1}>
              {c.meaning}
            </Text>
            <Text style={styles.state}>{masteryOf(c)}</Text>
          </View>
        ))
      ) : (
        <Text style={styles.muted}>아직 없어요. 아래 단어를 담아 보세요</Text>
      )}

      {!!dictWords.length && (
        <>
          <Text style={styles.section}>어근 사전의 다른 단어</Text>
          {dictWords.map(([word, meaning]) => (
            <View key={word} style={styles.row}>
              <Text style={styles.term}>{word}</Text>
              <SpeakButton text={word} />
              <Text style={[styles.muted, styles.flex]} numberOfLines={1}>
                {meaning}
              </Text>
              <Pressable
                hitSlop={8}
                sfx="save"
                disabled={saved.has(word)}
                onPress={() =>
                  onSave(word, meaning).then(() =>
                    setSaved((s) => new Set(s).add(word)),
                  )
                }
              >
                <Text style={styles.save}>
                  {saved.has(word) ? "담음" : "+ 담기"}
                </Text>
              </Pressable>
            </View>
          ))}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.primary },
  chipText: { fontSize: 15, fontWeight: "700", color: colors.primary },
  chipTextOn: { color: colors.onPrimary },
  panel: {
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.item,
    padding: GAP,
    gap: 6,
  },
  title: { fontSize: 17, fontWeight: "800", color: colors.text },
  // 이 단어가 왜 이 어근인지
  why: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.input,
    padding: 12,
    gap: 2,
    marginTop: 4,
  },
  whyTerm: { fontSize: 14, fontWeight: "800", color: colors.primary },
  whyText: { fontSize: 15, lineHeight: 22, color: colors.text },
  section: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
    marginTop: 8,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 36 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  term: { fontSize: 15, fontWeight: "700", color: colors.text },
  state: { fontSize: 13, color: colors.muted },
  save: { fontSize: 14, fontWeight: "600", color: colors.primary },
  muted: { fontSize: 14, color: colors.muted },
  flex: { flex: 1 },
});
