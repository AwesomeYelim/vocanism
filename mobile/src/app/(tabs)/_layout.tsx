import { Tabs } from "expo-router/js-tabs";
import { Text } from "react-native";

import { colors } from "@/components/theme";

// 아래 탭: 내 복습·섬 지도 + 웹에 있던 어근 사전·오늘의 숙어·목표 단어
const TABS = [
  { name: "index", title: "vocanism", label: "복습", icon: "✓" },
  { name: "map", title: "섬 지도", label: "섬", icon: "🌴" },
  { name: "roots", title: "어근 사전", label: "어근", icon: "√" },
  { name: "idiom", title: "오늘의 숙어", label: "숙어", icon: "❝" },
  { name: "words", title: "오늘의 목표 단어", label: "목표 단어", icon: "◎" },
] as const;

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
            tabBarLabel: tab.label,
            tabBarIcon: ({ color }) => (
              <Text style={{ color, fontSize: 18 }}>{tab.icon}</Text>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
