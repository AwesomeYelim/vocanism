import { Stack, ThemeProvider } from "expo-router";
import { openDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { Pressable } from "@/components/pressable";
import { SelectionTranslate } from "@/components/selection-translate";
import { colors, navigation } from "@/components/theme";
import "@/db/leave";
import { migrateDbIfNeeded } from "@/db/schema";
import {
  DB_LOCK,
  DbProvider,
  multiTab,
  type Owner,
  remoteDatabase,
  serveDatabase,
  switchableDatabase,
  watchOwner,
} from "@/db/shared-db";
import { sound } from "@/game/sound";
import { space } from "@/game/space";
import { startupDatabase, switchAccount } from "@/sync/account-db";
import { addWaitingGuestWords } from "@/sync/guest-words";
import { supabase } from "@/sync/supabase";
import { receiveAgain } from "@/sync/sync";

// 주인이 이 시간 안에 안 보이면(잠든 창 등) 기다리는 이유를 보여 줍니다
const STUCK_MS = 5000;
// 방금 닫힌 화면(로그인 다녀오기 전 화면 등)이 저장소 파일을 아직 쥐고 있으면 열기가 실패하므로,
// 놓을 때까지 1초마다 다시 엽니다(iPhone Safari: "The object is in an invalid state")
const OPEN_TRIES = 15;

// 배포 전에 열어 둔 앱이 지워진 옛 화면 스크립트를 못 받으면 화면 전체가 비므로, 새 판을 받게 한 번 새로고침합니다.
// 1분 안에 또 못 받으면(새 판에서도 실패) 되풀이하지 않습니다. 캐릭터 모델·소리 파일은 스크립트가 아니라 해당 없음
const RELOADED_AT = "app:reloadedForScript";
if (Platform.OS === "web")
  window.addEventListener(
    "error",
    (e) => {
      if (!(e.target instanceof HTMLScriptElement)) return;
      const last = Number(sessionStorage.getItem(RELOADED_AT) ?? 0);
      if (Date.now() - last < 60_000) return;
      sessionStorage.setItem(RELOADED_AT, String(Date.now()));
      window.location.reload();
    },
    true,
  );

// 원인을 iPhone 화면만 보고 알 수 있게, 실패하면 단계·시도 횟수·잠금·들어온 방법을 오류 아래 적습니다
// BUILD 는 화면에 보이는 판 표시(예전 판이 캐시로 남아 있는지 가리려고). 열기 흐름을 고칠 때 올립니다
const BUILD = "1226c";
const trace = { step: "lock", tries: 0 };
async function describeState() {
  if (!multiTab) return `[${BUILD} · ${trace.step} · 한 탭 방식]`;
  const locks = await navigator.locks.query().catch(() => null);
  const count = (list?: { name?: string }[]) =>
    list?.filter((l) => l.name === DB_LOCK).length ?? "?";
  const nav = performance.getEntriesByType("navigation")[0] as
    | PerformanceNavigationTiming
    | undefined;
  return `[${BUILD} · ${trace.step} · 시도 ${trace.tries} · 잠금 ${count(
    locks?.held,
  )}/${count(locks?.pending)} · ${nav?.type ?? "?"}]`;
}
async function describeFailure(e: unknown) {
  const error = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  return `${error}\n${await describeState()}`;
}

// 앞 저장소(계정)를 다 닫았는지. 닫는 도중에 새 저장소를 열면 expo-sqlite 가 둘을 같은 번호로 헷갈려
// 방금 연 것을 닫힌 것으로 여기므로(Error code 21), 다 닫힌 뒤에 엽니다
let previousClosed: Promise<unknown> = Promise.resolve();

async function openWhenFree(file: string, gone: () => boolean) {
  for (let i = 1; ; i++) {
    trace.tries = i;
    try {
      return await openDatabaseAsync(file);
    } catch (e) {
      if (i >= OPEN_TRIES || gone()) throw e;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

// 브라우저에서는 처음 연 탭이 저장소 주인이고, 나중에 연 탭은 주인이 알려 준 저장소를 빌려 씁니다(db/shared-db.ts).
// 주인 탭을 닫으면 기다리던 탭이 잠금을 받아 주인이 됩니다. 폰 앱은 늘 주인입니다
function useTabRole() {
  const [owner, setOwner] = useState(!multiTab);
  const [borrowed, setBorrowed] = useState<Owner | null>(null);
  // 오래 기다리면 무엇을 기다리는지(단계·잠금) 화면에 적습니다
  const [stuck, setStuck] = useState<string | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => describeState().then(setStuck), STUCK_MS);
    if (!multiTab) return () => clearTimeout(timer);
    // 예전 판(한 탭만 쓰던 판)이 열려 있으면 새로고침시켜 새 판으로 바꿉니다(그 탭이 잠금을 놓게)
    const legacy = new BroadcastChannel("vocanism-tab");
    legacy.postMessage("take");
    legacy.close();
    // 새 탭이 인사할 때마다 주인이 다시 알리므로, 주인·저장소가 그대로면 무시합니다
    const stop = watchOwner((next) =>
      setBorrowed((now) =>
        now?.tab === next.tab && now.file === next.file ? now : next,
      ),
    );
    // 잠금은 탭이 닫힐 때까지 쥡니다(끝나지 않는 Promise)
    navigator.locks.request(DB_LOCK, () => {
      stop();
      trace.step = "settings";
      setOwner(true);
      return new Promise(() => undefined);
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, []);
  return { owner, borrowed, stuck };
}

// 로그인한 계정의 저장소 파일 이름. 처음에는 기기에 적어 둔 마지막 계정으로 바로 열고(서버를 기다리지 않음),
// 로그인·로그아웃하면 바꿔서 저장소를 새로 엽니다. 주인 탭만 정합니다
function useAccountDatabase(owner: boolean, onError: (e: unknown) => void) {
  const [file, setFile] = useState<string | null>(null);
  useEffect(() => {
    if (!owner) return;
    startupDatabase()
      .then((f) => setFile((now) => now ?? f))
      .catch(onError);
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const userId = session?.user.id;
      // 로그인 상태를 확인했으면 그 계정으로(이 기능 전부터 로그인해 있던 경우도 여기서 적어 둠)
      if (userId) switchAccount(userId).then(setFile);
      // 로그아웃을 눌렀으면 손님 저장소가 되고, 저절로 풀렸으면(토큰 만료 등) 보던 계정 저장소 그대로입니다
      else if (event === "SIGNED_OUT") startupDatabase().then(setFile);
    });
    return () => data.subscription.unsubscribe();
  }, [owner, onError]);
  return file;
}

// 장면을 스스로 정하는 화면(components/space-zone.tsx 를 씀)
const OWN_SCENE = new Set(["index", "review"]);

// 화면을 주소로 바로 열거나 새로고침해도 그 아래에 첫 화면을 깔아 둡니다(뒤로 가기가 첫 화면으로)
export const unstable_settings = { anchor: "index" };

export default function RootLayout() {
  const { owner, borrowed, stuck } = useTabRole();
  // 저장소를 못 열면 빈 화면 대신 이유를 보여 줍니다(브라우저가 지원하지 않는 경우 등)
  const [dbError, setDbError] = useState<string | null>(null);
  const fail = useCallback(
    (e: unknown) => describeFailure(e).then(setDbError),
    [],
  );
  const ownFile = useAccountDatabase(owner, fail);
  // 주인이 막 된 탭은 제 파일 이름을 정할 때까지 빌려 쓰던 이름을 그대로 둡니다(화면이 다시 그려지지 않게)
  const file = (owner ? ownFile : null) ?? borrowed?.file ?? null;
  // 파일(계정)이 바뀌면 화면을 새로 그립니다
  const shared = useMemo(() => (file ? switchableDatabase() : null), [file]);
  useEffect(() => () => shared?.close(), [shared]);

  // 주인: 저장소를 열어 이 탭 화면과 다른 탭에 내어 줍니다
  useEffect(() => {
    if (!shared || !owner || !ownFile || ownFile !== file) return;
    let opened: SQLiteDatabase | undefined;
    let host: ReturnType<typeof serveDatabase> | undefined;
    let gone = false;
    trace.step = "open";
    const work = previousClosed
      .then(() => openWhenFree(ownFile, () => gone))
      .then(async (db) => {
        opened = db;
        if (gone) return;
        trace.step = "migrate";
        if (await migrateDbIfNeeded(db)) receiveAgain(db);
        trace.step = "guest";
        // 못 더해도 계정 저장소는 엽니다
        await addWaitingGuestWords(db, ownFile, (guest) =>
          openWhenFree(guest, () => gone),
        ).catch(() => undefined);
        if (gone) return;
        host = serveDatabase(db, ownFile);
        shared.use(host.db);
      })
      // 그사이 다른 파일(계정)로 넘어갔으면 버린 시도의 실패로 오류 화면을 띄우지 않습니다
      .catch((e) => {
        if (!gone) fail(e);
      });
    return () => {
      gone = true;
      shared.use(null);
      host?.close();
      previousClosed = work
        .then(() => opened?.closeAsync())
        .catch(() => undefined);
    };
  }, [shared, owner, ownFile, file, fail]);

  // 빌려 쓰는 탭: 주인이 바뀌면 새로 연결합니다
  useEffect(() => {
    if (!shared || owner || !borrowed) return;
    const remote = remoteDatabase(borrowed.path);
    shared.use(remote);
    return () => {
      shared.use(null);
      remote.closeAsync();
    };
  }, [shared, owner, borrowed]);

  // 앱을 받는 동안 보이던 별(public/index.html)을 치웁니다
  const opening = !shared && !stuck && !dbError;
  useEffect(() => {
    if (Platform.OS === "web" && !opening)
      document.getElementById("splash")?.remove();
  }, [opening]);

  // 효과음 녹음은 첫 장면이 뜬 뒤에 미리 받아 둡니다(그 전에 누르면 그때 받음)
  useEffect(() => {
    space.drawn.then(sound.load);
  }, []);
  // 쌓인 화면이 줄면(뒤로 가기) 소리를 냅니다
  const depth = useRef(1);

  if (dbError)
    return (
      <View style={styles.other}>
        <Text style={styles.otherText}>
          단어 저장소를 열지 못했어요.{"\n"}
          앱을 완전히 닫았다가 다시 열어 주세요.{"\n"}
          로그인해 두었다면 단어와 기록은 서버에 그대로 있어요.{"\n\n"}
          {dbError}
        </Text>
        {multiTab && (
          <Pressable
            style={styles.retry}
            onPress={() => window.location.reload()}
          >
            <Text style={styles.retryText}>다시 시도</Text>
          </Pressable>
        )}
      </View>
    );
  if (!shared)
    return (
      <View style={styles.other}>
        <Text style={styles.otherText}>
          {!stuck
            ? "여는 중…"
            : owner
            ? `저장소를 여는 데 오래 걸려요.\n${stuck}`
            : `다른 창에 열린 vocanism 이 답하지 않아요.\n그 창으로 돌아가거나 닫으면 여기서 열려요.\n${stuck}`}
        </Text>
      </View>
    );

  return (
    <DbProvider key={file} value={shared.db}>
      <ThemeProvider value={navigation}>
        <SelectionTranslate />
        <Stack
          screenOptions={{
            // iPhone 홈 막대 자리는 화면마다 내용 끝에서 비웁니다(useScreenFit). 여기서 비우면 화면 끝에 빈 띠가 남습니다.
            // 웹은 바탕을 비워 두어 뒤의 우주(game/space.web.ts)가 보입니다
            contentStyle: {
              backgroundColor:
                Platform.OS === "web" ? "transparent" : colors.background,
            },
            headerShadowVisible: false,
            headerTintColor: colors.text,
            headerBackButtonDisplayMode: "minimal",
            ...(Platform.OS === "web" && { headerLeft: () => <BackButton /> }),
            headerTitleStyle: { fontWeight: "800", color: colors.text },
          }}
          screenListeners={{
            state: (e) => {
              const { routes, index } = e.data.state;
              if (routes.length < depth.current) sound.back();
              depth.current = routes.length;
              // 첫 화면과 문제 화면은 스스로 장면을 정하고, 나머지는 하늘만 보입니다
              if (!OWN_SCENE.has(routes[index].name))
                space.show({ stage: "away" });
            },
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="menu" options={{ title: "메뉴" }} />
          <Stack.Screen name="decks" options={{ title: "내 단어장" }} />
          <Stack.Screen name="import" options={{ title: "내 단어 넣기" }} />
          <Stack.Screen name="words" options={{ title: "준비된 단어장" }} />
          <Stack.Screen name="roots" options={{ title: "어근 사전" }} />
          <Stack.Screen name="idiom" options={{ title: "오늘의 숙어" }} />
          <Stack.Screen name="record" options={{ title: "공부 기록" }} />
          <Stack.Screen name="login" options={{ title: "로그인" }} />
          <Stack.Screen name="account" options={{ title: "계정" }} />
          <Stack.Screen name="deck/[id]" options={{ title: "단어장" }} />
          <Stack.Screen
            name="review"
            options={{ headerShown: false, gestureEnabled: false }}
          />
        </Stack>
      </ThemeProvider>
    </DbProvider>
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
  retry: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: colors.primary,
  },
  retryText: { fontSize: 16, fontWeight: "600", color: colors.onPrimary },
});
