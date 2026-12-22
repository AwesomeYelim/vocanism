import { StyleSheet, Text, View } from "react-native";

import { colors } from "@/components/theme";
import type { HopSceneProps } from "@/game/hop";

// 폰 앱용 자리. 3D 장면은 아직 웹(hop-scene.web.tsx)에만 있습니다(시험판)
export function HopScene(_: HopSceneProps) {
  return (
    <View style={styles.box}>
      <Text style={styles.text}>3D 화면은 아직 웹에서만 보여요</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: "center", justifyContent: "center" },
  text: { color: colors.muted },
});
