import { MaterialCommunityIcons } from "@expo/vector-icons";
import { type Href, router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { Pressable } from "@/components/pressable";
import { colors, GAP, radius } from "@/components/theme";

export type LinkItem = {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  // 화살표 앞에 붙는 짧은 말
  note?: string;
  href: Href;
};

// 한 줄이 화면 하나인 목록(메뉴, 준비된 단어장)
export function LinkList({ items }: { items: LinkItem[] }) {
  return (
    <View style={styles.group}>
      {items.map(({ icon, title, note, href }, n) => (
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
          {!!note && <Text style={styles.note}>{note}</Text>}
          <MaterialCommunityIcons
            name="chevron-right"
            size={22}
            color={colors.idle}
            style={styles.chevron}
          />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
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
  note: { fontSize: 14, color: colors.muted },
  // 화살표 그림의 오른쪽 빈 폭만큼 밀어 칸 안쪽 끝에 맞춥니다
  chevron: { marginRight: -6 },
});
