import { Stack } from "expo-router";
import { SQLiteProvider } from "expo-sqlite";
import { useEffect, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { SelectionTranslate } from "@/components/selection-translate";
import { colors } from "@/components/theme";
import { migrateDbIfNeeded } from "@/db/schema";

// 브라우저에서는 단어 저장소(SQLite)를 한 탭만 열 수 있어서, 다른 탭이 열려 있으면 빈 화면 대신 알려 주고
// 그 탭이 닫히면 이어서 엽니다
const DB_LOCK = "vocanism-db";

function useOnlyTab() {
  const [mine, setMine] = useState(Platform.OS !== "web");
  useEffect(() => {
    if (Platform.OS !== "web" || !navigator.locks) {
      setMine(true);
      return;
    }
    // 잠금은 탭이 닫힐 때까지 쥐고 있습니다(끝나지 않는 Promise)
    navigator.locks.request(DB_LOCK, () => {
      setMine(true);
      return new Promise(() => undefined);
    });
  }, []);
  return mine;
}

export default function RootLayout() {
  const mine = useOnlyTab();
  // 저장소를 못 열면 빈 화면 대신 이유를 보여 줍니다(브라우저가 지원하지 않는 경우 등)
  const [dbError, setDbError] = useState<string | null>(null);
  if (dbError)
    return (
      <View style={styles.other}>
        <Text style={styles.otherText}>
          이 브라우저에서 단어 저장소를 열지 못했어요.{"\n"}
          {dbError}
        </Text>
      </View>
    );
  if (!mine)
    return (
      <View style={styles.other}>
        <Text style={styles.otherText}>
          vocanism 이 다른 탭에서 열려 있어요.{"\n"}그 탭을 쓰거나 닫으면 여기서 열려요.
        </Text>
      </View>
    );

  return (
    <SQLiteProvider
      databaseName="vocanism.db"
      onInit={migrateDbIfNeeded}
      onError={(e) => setDbError(e.message)}
    >
      <SelectionTranslate />
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: colors.background },
          headerBackButtonDisplayMode: "minimal",
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="import" options={{ title: "단어장 추가" }} />
        <Stack.Screen name="login" options={{ title: "로그인" }} />
        <Stack.Screen name="deck/[id]" options={{ title: "단어장" }} />
        <Stack.Screen
          name="review"
          options={{ title: "오늘의 복습", gestureEnabled: false }}
        />
      </Stack>
    </SQLiteProvider>
  );
}

const styles = StyleSheet.create({
  other: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: colors.background,
  },
  otherText: { fontSize: 16, lineHeight: 24, color: colors.text, textAlign: "center" },
});
