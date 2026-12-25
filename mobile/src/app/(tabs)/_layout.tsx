import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Tabs } from "expo-router/js-tabs";
import { Image, StyleSheet, Text, View } from "react-native";

import { colors } from "@/components/theme";

// 아래 탭: 내 복습·섬 지도 + 웹에 있던 어근 사전·오늘의 숙어·목표 단어
// title 은 화면 머리에, label 은 탭 아이콘 아래에 보입니다(아이콘만으로는 어느 화면인지 알기 어려웠습니다)
const TABS = [
  { name: "index", title: "vocanism", label: "홈", icon: "home-variant" },
  { name: "map", title: "섬 지도", label: "섬 지도", icon: "island" },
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
        tabBarIconStyle: styles.tabIcon,
        tabBarLabelStyle: styles.tabLabel,
        headerTitleStyle: styles.headerTitle,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarLabel: tab.label,
            // 첫 화면 머리에는 로고를 함께 보여 줍니다
            ...(tab.name === "index" && { headerTitle: () => <LogoTitle /> }),
            tabBarIcon: ({ color }) => (
              <MaterialCommunityIcons
                name={tab.icon}
                size={24}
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
  headerTitle: { fontWeight: "800" },
  // 탭 한 칸의 안쪽 높이는 38 입니다. 아이콘 칸(기본 28)을 24 로 줄여야 이름(14)이 잘리지 않고 들어갑니다
  tabIcon: { height: 24 },
  tabLabel: { fontSize: 11, lineHeight: 14, fontWeight: "700" },
});
