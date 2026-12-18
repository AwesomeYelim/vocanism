import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Tabs } from "expo-router/js-tabs";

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
