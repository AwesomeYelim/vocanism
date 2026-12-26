import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Tabs } from "expo-router/js-tabs";
import { Image, StyleSheet, Text, View } from "react-native";

import { useScreenFit } from "@/components/screen-fit";
import { colors } from "@/components/theme";
import { sound } from "@/game/sound";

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

// 탭 줄의 크기(기본 높이는 49). 엄지로 누르기 쉽게 키웠고, 화면을 줄여 보는 기기에서도 같은 크기로 보이게 zoom 을 곱합니다.
// 한 칸의 안쪽 높이(위아래 여백 5 씩 뺀 54) 안에 아이콘 칸 34 와 이름 18 이 들어갑니다. 홈 막대 자리는 따로 더합니다
const BAR_HEIGHT = 64;
const ICON = 28;
const PILL = { width: 60, height: 32 };
const LABEL = { size: 13, line: 18 };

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
  const { zoom, bottom } = useScreenFit();
  return (
    <Tabs
      screenListeners={{ tabPress: () => sound.ui("flip") }}
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          height: BAR_HEIGHT * zoom + bottom,
          paddingBottom: bottom,
        },
        tabBarIconStyle: {
          width: PILL.width * zoom,
          height: (PILL.height + 2) * zoom,
        },
        tabBarLabelStyle: [
          styles.tabLabel,
          { fontSize: LABEL.size * zoom, lineHeight: LABEL.line * zoom },
        ],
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
            // 지금 탭은 아이콘 뒤에 하늘색 알약을 깔아 한눈에 보이게 합니다
            tabBarIcon: ({ color, focused }) => (
              <View
                style={[
                  styles.pill,
                  { width: PILL.width * zoom, height: PILL.height * zoom },
                  focused && styles.pillOn,
                ]}
              >
                <MaterialCommunityIcons
                  name={tab.icon}
                  size={ICON * zoom}
                  color={color as string}
                />
              </View>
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
  // 폭 320 인 작은 폰의 칸(안쪽 54)보다 "목표 단어"(57)가 넓어, 잘리지 않고 여백으로 조금 나가게 합니다
  tabLabel: { fontWeight: "700", maxWidth: "115%" },
  pill: { borderRadius: 99, alignItems: "center", justifyContent: "center" },
  pillOn: { backgroundColor: colors.primarySoft },
});
