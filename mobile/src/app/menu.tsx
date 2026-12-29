import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";

import { type LinkItem, LinkList } from "@/components/link-list";
import { useScreenFit } from "@/components/screen-fit";
import { colors, column, GAP } from "@/components/theme";
import { useDb } from "@/db/shared-db";
import { bossCards } from "@/review/session";
import { useAccount } from "@/sync/use-sync";

// 첫 화면의 길에 없는 것은 모두 여기 있습니다. 한 줄이 화면 하나입니다
export default function Menu() {
  const db = useDb();
  const { bottom } = useScreenFit();
  const { account, lost } = useAccount();
  const [leeches, setLeeches] = useState(0);
  useFocusEffect(
    useCallback(() => {
      bossCards(db).then(
        (cards) => setLeeches(cards.length),
        () => undefined,
      );
    }, [db]),
  );

  const groups: LinkItem[][] = [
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
            } satisfies LinkItem,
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
        <LinkList key={i} items={items} />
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
  credit: { fontSize: 11, color: colors.muted, textAlign: "center" },
});
