import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StyleSheet } from "react-native";

import { Pressable } from "@/components/pressable";
import { colors } from "@/components/theme";

// 웹의 화면 머리 뒤로 단추. 기본 단추는 31px 라 손가락으로 누르기 작아 44 로 키웁니다(폰 앱은 기본 단추를 씀)
export function BackButton() {
  return (
    <Pressable
      accessibilityLabel="뒤로"
      onPress={() => router.back()}
      style={styles.button}
    >
      <MaterialCommunityIcons name="arrow-left" size={24} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    // 화살표 그림 안의 빈 폭까지 더해 아래 내용의 왼쪽 끝(16)과 맞습니다
    marginLeft: 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
