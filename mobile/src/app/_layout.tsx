import { Stack } from "expo-router";
import { SQLiteProvider } from "expo-sqlite";

import { SelectionTranslate } from "@/components/selection-translate";
import { colors } from "@/components/theme";
import { migrateDbIfNeeded } from "@/db/schema";

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName="vocanism.db" onInit={migrateDbIfNeeded}>
      <SelectionTranslate />
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: colors.background },
          headerBackButtonDisplayMode: "minimal",
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="import" options={{ title: "단어장 추가" }} />
        <Stack.Screen name="deck/[id]" options={{ title: "단어장" }} />
        <Stack.Screen
          name="review"
          options={{ title: "오늘의 복습", gestureEnabled: false }}
        />
      </Stack>
    </SQLiteProvider>
  );
}
