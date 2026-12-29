import { StyleSheet, Text, View } from "react-native";

import { SpeakButton } from "@/components/speak-button";
import { colors } from "@/components/theme";

// 스피커 옆에 영어, 그 아래 뜻
export function WordRow({ term, meaning }: { term: string; meaning: string }) {
  return (
    <View style={styles.row}>
      <SpeakButton text={term} />
      <View style={styles.text}>
        <Text style={styles.term}>{term}</Text>
        <Text style={styles.meaning}>{meaning}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  text: { flex: 1, gap: 1 },
  term: { fontSize: 17, fontWeight: "800", color: colors.text },
  meaning: { fontSize: 15, color: colors.text },
});
