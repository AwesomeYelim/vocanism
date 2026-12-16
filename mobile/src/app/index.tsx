import { StyleSheet, Text, View } from "react-native";

// M0 뼈대: iPhone Expo Go 에서 뜨는지만 확인하는 첫 화면. M1 에서 오늘의 복습 화면으로 바뀝니다
export default function Index() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>vocanism</Text>
      <Text>오늘의 복습이 곧 여기에 나옵니다.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
  },
});
