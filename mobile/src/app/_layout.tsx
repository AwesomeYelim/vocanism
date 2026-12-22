import { Stack } from "expo-router";
import { SQLiteProvider } from "expo-sqlite";
import { useEffect, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/button";
import { SelectionTranslate } from "@/components/selection-translate";
import { colors } from "@/components/theme";
import { migrateDbIfNeeded } from "@/db/schema";
import { startupDatabase, switchAccount } from "@/sync/account-db";
import { supabase } from "@/sync/supabase";

// 브라우저에서는 단어 저장소(SQLite)를 한 탭만 열 수 있습니다. 나중에 연 탭이 가져가고,
// 먼저 열려 있던 탭은 저장소를 닫고(새로고침) "여기서 열기" 버튼을 보여 줍니다
const DB_LOCK = "vocanism-db";
const CHANNEL = "vocanism-tab";
const YIELDED = "vocanism-yielded";

function useOnlyTab() {
  const web =
    Platform.OS === "web" &&
    typeof navigator !== "undefined" &&
    !!navigator.locks;
  const [mine, setMine] = useState(!web);
  const [yielded, setYielded] = useState(
    web && sessionStorage.getItem(YIELDED) === "1",
  );

  useEffect(() => {
    if (!web || yielded) return;
    const channel = new BroadcastChannel(CHANNEL);
    let holding = false;
    // 다른 탭이 가져가려 하면 이 탭은 물러납니다(새로고침하면 저장소와 잠금이 풀림)
    channel.onmessage = () => {
      if (!holding) return;
      sessionStorage.setItem(YIELDED, "1");
      location.reload();
    };
    channel.postMessage("take");
    // 잠금은 탭이 닫히거나 물러날 때까지 쥐고 있습니다(끝나지 않는 Promise)
    navigator.locks.request(DB_LOCK, () => {
      holding = true;
      setMine(true);
      return new Promise(() => undefined);
    });
    return () => channel.close();
  }, [web, yielded]);

  const takeHere = () => {
    sessionStorage.removeItem(YIELDED);
    setYielded(false);
  };
  return { mine, yielded, takeHere };
}

// 로그인한 계정의 저장소 파일 이름. 처음에는 기기에 적어 둔 마지막 계정으로 바로 열고(서버를 기다리지 않음),
// 로그인·로그아웃하면 바꿔서 저장소를 새로 엽니다.
// 설정 저장소(kv-store)도 한 탭만 열 수 있어서, 이 탭이 잠금을 쥔 뒤에만 읽습니다(물러난 탭이 쥐고 있으면 새 탭이 "여는 중…"에서 멈춤)
function useAccountDatabase(mine: boolean) {
  const [file, setFile] = useState<string | null>(null);
  useEffect(() => {
    if (!mine) return;
    startupDatabase().then((f) => setFile((now) => now ?? f));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const userId = session?.user.id;
      // 로그인 상태를 확인했으면 그 계정으로(이 기능 전부터 로그인해 있던 경우도 여기서 적어 둠)
      if (userId) switchAccount(userId).then(setFile);
      else if (event === "SIGNED_OUT") switchAccount(null).then(setFile);
    });
    return () => data.subscription.unsubscribe();
  }, [mine]);
  return file;
}

export default function RootLayout() {
  const { mine, yielded, takeHere } = useOnlyTab();
  const databaseName = useAccountDatabase(mine);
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
  if (yielded)
    return (
      <View style={styles.other}>
        <Text style={styles.otherText}>vocanism 을 다른 탭에서 열었어요.</Text>
        <Button title="여기서 열기" onPress={takeHere} />
      </View>
    );
  if (!mine || !databaseName)
    return (
      <View style={styles.other}>
        <Text style={styles.otherText}>여는 중…</Text>
      </View>
    );

  return (
    <SQLiteProvider
      key={databaseName}
      databaseName={databaseName}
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
        <Stack.Screen
          name="boss"
          options={{ title: "보스전", gestureEnabled: false }}
        />
        <Stack.Screen name="deck/[id]" options={{ title: "단어장" }} />
        <Stack.Screen name="path/[id]" options={{ title: "레슨" }} />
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
    gap: 16,
    backgroundColor: colors.background,
  },
  otherText: {
    fontSize: 16,
    lineHeight: 24,
    color: colors.text,
    textAlign: "center",
  },
});
