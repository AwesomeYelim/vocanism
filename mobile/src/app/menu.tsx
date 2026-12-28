import { MaterialCommunityIcons } from "@expo/vector-icons";
import { type Href, router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { Pressable } from "@/components/pressable";
import { useScreenFit } from "@/components/screen-fit";
import { colors, column, GAP, radius } from "@/components/theme";
import { leechCards } from "@/db/repo";
import { useDb } from "@/db/shared-db";
import { useAccount } from "@/sync/use-sync";

type Item = {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  href: Href;
};

// 첫 화면의 길에 없는 것은 모두 여기 있습니다. 한 줄이 화면 하나입니다
export default function Menu() {
  const db = useDb();
  const { bottom } = useScreenFit();
  const { account, lost } = useAccount();
  const [leeches, setLeeches] = useState(0);
  useFocusEffect(
    useCallback(() => {
      leechCards(db).then(
        (cards) => setLeeches(cards.length),
        () => undefined,
      );
    }, [db]),
  );

  const groups: Item[][] = [
    [
      { icon: "cards-outline", title: "내 단어장", href: "/decks" },
      { icon: "plus", title: "내 단어 넣기", href: "/import" },
      { icon: "bookshelf", title: "준비된 단어장", href: "/words" },
    ],
    [
      ...(leeches
        ? [
            {
              icon: "sword-cross",
              title: `자주 잊는 단어 ${leeches}개 · 보스전`,
              href: "/boss",
            } satisfies Item,
          ]
        : []),
      { icon: "sprout-outline", title: "어근 사전", href: "/roots" },
      { icon: "message-text-outline", title: "오늘의 숙어", href: "/idiom" },
    ],
    [
      { icon: "chart-bar", title: "공부 기록과 목표", href: "/record" },
      account === null
        ? {
            icon: "account-outline",
            title: lost ? "로그인이 풀렸어요 · 다시 로그인" : "로그인",
            href: "/login",
          }
        : { icon: "account-outline", title: "계정", href: "/account" },
    ],
  ];

  return (
    <ScrollView
      contentContainerStyle={[styles.page, { paddingBottom: 16 + bottom }]}
    >
      {groups.map((items, i) => (
        <View key={i} style={styles.group}>
          {items.map(({ icon, title, href }, n) => (
            <Pressable
              key={title}
              sfx="open"
              onPress={() => router.push(href)}
              style={({ pressed }) => [
                styles.row,
                n > 0 && styles.line,
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons
                name={icon}
                size={24}
                color={colors.primary}
              />
              <Text style={styles.title}>{title}</Text>
              <MaterialCommunityIcons
                name="chevron-right"
                size={22}
                color={colors.idle}
                style={styles.chevron}
              />
            </Pressable>
          ))}
        </View>
      ))}
      {/* 핸드벨 녹음이 CC BY 라 출처를 적습니다 */}
      <Text style={styles.credit}>
        효과음: InspectorJ (freesound.org) CC BY 4.0, Kenney·ezwa CC0
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { ...column, padding: GAP, gap: 14 },
  group: {
    backgroundColor: colors.surface,
    borderRadius: radius.box,
    borderWidth: 2,
    borderColor: colors.border,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingHorizontal: GAP,
  },
  line: { borderTopWidth: 2, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.primarySoft },
  title: { flex: 1, fontSize: 17, fontWeight: "700", color: colors.text },
  // 화살표 그림의 오른쪽 빈 폭만큼 밀어 칸 안쪽 끝에 맞춥니다
  chevron: { marginRight: -6 },
  credit: { fontSize: 11, color: colors.muted, textAlign: "center" },
});
