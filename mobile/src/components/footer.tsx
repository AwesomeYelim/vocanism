import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { useScreenFit } from "@/components/screen-fit";
import { colors, column, GAP } from "@/components/theme";

// 화면 맨 아래에 붙여 두는 큰 단추 자리. 위의 내용이 길어도 바로 누를 수 있습니다
export function Footer({ children }: { children: ReactNode }) {
  const { bottom } = useScreenFit();
  return (
    <View style={[styles.footer, { paddingBottom: 12 + bottom }]}>
      <View style={styles.inner}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: {
    paddingTop: 12,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  inner: { ...column, paddingHorizontal: GAP },
});
