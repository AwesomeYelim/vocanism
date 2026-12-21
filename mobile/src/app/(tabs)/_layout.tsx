import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Tabs } from "expo-router/js-tabs";
import { Image, StyleSheet, Text, View } from "react-native";

import { colors } from "@/components/theme";

// 아래 탭: 내 복습·섬 지도 + 웹에 있던 어근 사전·오늘의 숙어·목표 단어
// 탭은 아이콘만 보여 주고, 화면 읽기용 이름은 title 을 씁니다
const TABS = [
  { name: "index", title: "vocanism", icon: "check-all" },
  { name: "map", title: "섬 지도", icon: "island" },
  { name: "roots", title: "어근 사전", icon: "source-branch" },
  { name: "idiom", title: "오늘의 숙어", icon: "format-quote-open" },
  { name: "words", title: "오늘의 목표 단어", icon: "target" },
] as const;

function LogoTitle() {
  return (
    <View style={styles.logoRow}>
      <Image
        source={require("../../../assets/images/logo.png")}
        style={styles.logo}
        accessibilityIgnoresInvertColors
      />
      <Text style={styles.logoText}>vocanism</Text>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarShowLabel: false,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            // 첫 화면 머리에는 로고를 함께 보여 줍니다
            ...(tab.name === "index" && { headerTitle: () => <LogoTitle /> }),
            tabBarIcon: ({ color }) => (
              <MaterialCommunityIcons
                name={tab.icon}
                size={26}
                color={color as string}
              />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  logoRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  logo: { width: 28, height: 28, borderRadius: 7 },
  logoText: { fontSize: 20, fontWeight: "800", color: colors.text },
});
