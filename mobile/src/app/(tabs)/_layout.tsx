import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Tabs } from "expo-router/js-tabs";
import { Image, StyleSheet, Text, View } from "react-native";

import { colors } from "@/components/theme";

// 아래 탭: 내 복습·섬 지도 + 웹에 있던 어근 사전·오늘의 숙어·목표 단어
const TABS = [
  { name: "index", title: "vocanism", label: "복습", icon: "check-all" },
  { name: "map", title: "섬 지도", label: "섬", icon: "island" },
  { name: "roots", title: "어근 사전", label: "어근", icon: "source-branch" },
  {
    name: "idiom",
    title: "오늘의 숙어",
    label: "숙어",
    icon: "format-quote-open",
  },
  {
    name: "words",
    title: "오늘의 목표 단어",
    label: "목표 단어",
    icon: "target",
  },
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
            tabBarLabel: tab.label,
            tabBarIcon: ({ color }) => (
              <MaterialCommunityIcons
                name={tab.icon}
                size={22}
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
