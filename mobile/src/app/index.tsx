import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { FadeIn } from "@/components/fade-in";
import { Icon } from "@/components/icon";
import { Logo } from "@/components/logo";
import { Pressable } from "@/components/pressable";
import { useScreenFit } from "@/components/screen-fit";
import { SpaceZone } from "@/components/space-zone";
import { colors, column, GAP, onSky } from "@/components/theme";
import type { CardRow } from "@/db/repo";
import { useDb, useOtherTabWrites } from "@/db/shared-db";
import { messageOf } from "@/error-message";
import { space } from "@/game/space";
import { preload } from "@/game/speech";
import type { SpaceView } from "@/game/space-view";
import { lightOf, loadSky, type Sky, starOf, type Step } from "@/review/sky";
import { sessionCards } from "@/review/session";
import { finishRedirect } from "@/sync/login";
import { useAccount, useSync } from "@/sync/use-sync";

// 첫 화면. 작은 달 위의 달토끼와, 지금 할 단어들이 이룬 별자리 하나(안 배운 단어는 꺼진 별, 잊어 가는 단어는 흐려진 별).
// 먼 하늘에는 그동안 배운 별자리가 모두 떠 있습니다. 아래 단추 하나가 지금 할 것을 바로 시작합니다.
// 나머지(단어장 목록, 어근 사전, 기록, 계정)는 오른쪽 위의 메뉴에 있습니다(app/menu.tsx).
// 주소에 deck 이 있으면(방금 넣거나 고른 단어장) 복습보다 먼저 그 단어장의 별자리를 띄웁니다
export default function Home() {
  const db = useDb();
  const { deck } = useLocalSearchParams<{ deck?: string }>();
  const [sky, setSky] = useState<(Sky & { cards: CardRow[] }) | null>(null);
  const picked = useRef<string | null>(null);

  // 계정을 바꾸는 순간 앞 계정 저장소가 닫히면 그 조회는 실패하는데, 새 저장소로 화면이 다시 그려지므로 버립니다
  const reload = useCallback(async () => {
    try {
      const next = await loadSky(db, picked.current);
      const cards = next.step
        ? await sessionCards(db, next.step.lesson ?? undefined)
        : [];
      setSky({ ...next, cards });
      return next;
    } catch {
      return null;
    }
  }, [db]);
  // 다른 탭에서 복습·가져오기를 했으면 이 탭으로 돌아올 때 다시 읽습니다
  useOtherTabWrites(reload);

  const { account, lost } = useAccount();
  const { receiving, notes, sync } = useSync(reload);
  // 카카오·Google 화면에서 돌아왔으면 로그인을 마무리하고 맞춥니다. 실패하면 이유를 보여 줍니다
  const [loginNote, setLoginNote] = useState("");
  useEffect(() => {
    finishRedirect()
      .then((note) => {
        if (note === null) return;
        setLoginNote(note);
        return sync(false);
      })
      .catch((e) => setLoginNote(messageOf(e)));
  }, [sync]);

  useFocusEffect(
    useCallback(() => {
      if (deck) {
        picked.current = deck;
        router.setParams({ deck: undefined });
      }
      reload().then((next) => {
        // 배울 것이 남지 않았거나 뜻이 없는 단어뿐이면 별자리 대신 그 단어장을 엽니다
        if (deck && next && next.step?.lesson?.deckId !== deck)
          router.push({ pathname: "/deck/[id]", params: { id: deck } });
      });
    }, [reload, deck]),
  );

  const step = sky?.step;
  const cards = sky?.cards;
  // 단추를 눌러 시작할 판의 발음을 미리 받아 둡니다(듣기 문제가 나오자마자 소리가 나게)
  const terms = cards?.map((c) => c.term).join("\n");
  useEffect(() => {
    if (terms) space.drawn.then(() => preload(terms.split("\n")));
  }, [terms]);

  const view = useMemo<SpaceView>(
    () => ({
      stage: "home",
      stars: (cards ?? []).map((c) => starOf(c, lightOf(c))),
      past: (sky?.lessons ?? [])
        .filter((l) => l.learned && l.stars.some((s) => s.light))
        .map((l) => l.stars),
    }),
    [cards, sky?.lessons],
  );

  const start = () => {
    picked.current = null;
    const lesson = step?.lesson;
    router.push({
      pathname: "/review",
      params: lesson
        ? { deck: lesson.deckId, lesson: String(lesson.index) }
        : {},
    });
  };

  const note = loginNote || (lost && "로그인이 풀렸어요. 눌러서 다시 로그인");
  const empty = !!sky && !sky.lessons.length;

  return (
    <View style={styles.flex}>
      <TopBar />
      {!!note && (
        <Pressable
          disabled={!lost}
          onPress={() => router.push("/login")}
          style={styles.note}
        >
          <Text style={styles.noteText}>{note}</Text>
        </Pressable>
      )}
      <SpaceZone view={view} />
      {empty && (
        <Start
          receiving={receiving}
          signedIn={!!account}
          note={notes.cloud}
          onRetry={() => sync(true)}
        />
      )}
      {!sky && <DockRoom />}
      {!!sky && !empty && <Dock step={step ?? null} onStart={start} />}
    </View>
  );
}

function TopBar() {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: top }]}>
      <Pressable
        sfx="open"
        accessibilityLabel="메뉴"
        onPress={() => router.push("/menu")}
        style={styles.menu}
      >
        <Icon name="menu" size={28} color={colors.text} />
      </Pressable>
    </View>
  );
}

// 단어를 읽는 동안 아래 Dock 이 들어올 자리(글 한 줄과 단추). 달토끼가 처음부터 제자리에 뜨게 비워 둡니다
function DockRoom() {
  const { bottom } = useScreenFit();
  return <View style={{ height: 24 + 12 + 56 + GAP + bottom }} />;
}

// 지금 할 것 한 줄과 단추 하나
function Dock({ step, onStart }: { step: Step | null; onStart: () => void }) {
  const { bottom } = useScreenFit();
  const lesson = step?.lesson;
  return (
    <FadeIn style={[styles.dock, { paddingBottom: GAP + bottom }]}>
      <Text style={styles.now} numberOfLines={2}>
        {lesson
          ? `${lesson.title} · ${lesson.index + 1}번째 별자리`
          : step
          ? "잊어 가는 단어의 별이 흐려졌어요"
          : "지금은 모든 별이 밝아요"}
      </Text>
      {step ? (
        <Button
          title={
            step.lesson
              ? `새 단어 ${step.fresh}개 배우기`
              : `단어 ${step.words}개 복습하기`
          }
          sfx="start"
          onPress={onStart}
        />
      ) : (
        <Button title="단어 더 넣기" onPress={() => router.push("/words")} />
      )}
    </FadeIn>
  );
}

// 아직 단어가 없을 때: 어떤 단어로 시작할지만 묻습니다.
// 로그인했는데 비어 있으면 전에 모은 단어를 못 받은 것일 수 있어 다시 받는 단추를 먼저 보여 줍니다
function Start({
  receiving,
  signedIn,
  note,
  onRetry,
}: {
  receiving: boolean;
  signedIn: boolean;
  note?: string;
  onRetry: () => void;
}) {
  const { bottom } = useScreenFit();
  return (
    <FadeIn style={[styles.dock, { paddingBottom: GAP + bottom }]}>
      <View style={styles.hello}>
        <Logo />
        <Text style={styles.now}>
          {receiving
            ? "내 단어와 기록을 받아 오고 있어요"
            : "별이 꺼진 하늘이에요.\n단어를 외울 때마다 별이 하나씩 켜져요."}
        </Text>
      </View>
      {receiving ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <>
          {signedIn && (
            <>
              <Text style={styles.small}>
                {note && `${note}\n`}전에 모은 단어가 안 보이면 다시 받아
                보세요. 그래도 없으면 다른 방법으로 로그인한 것일 수 있어요.
              </Text>
              <Button title="내 단어 다시 받기" onPress={onRetry} />
            </>
          )}
          <Button
            title="준비된 단어장 고르기"
            variant={signedIn ? "plain" : "primary"}
            onPress={() => router.push("/words")}
          />
          <Button
            title="내 단어 넣기"
            variant="plain"
            onPress={() => router.push("/import")}
          />
        </>
      )}
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { ...column, maxWidth: undefined, alignItems: "flex-end" },
  // 메뉴 그림의 오른쪽 끝을 빈 폭(3)만큼 당겨 단추의 오른쪽 끝과 맞춥니다
  menu: {
    width: 28 + GAP * 2,
    marginRight: -3,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
  },
  note: {
    alignSelf: "center",
    maxWidth: "90%",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: colors.surface,
  },
  noteText: { fontSize: 14, fontWeight: "700", color: colors.text },
  dock: { ...column, maxWidth: 520, paddingHorizontal: GAP, gap: 12 },
  now: {
    ...onSky,
    fontSize: 17,
    lineHeight: 24,
    fontWeight: "600",
    textAlign: "center",
    color: colors.text,
  },
  hello: { alignItems: "center", gap: 6, marginBottom: 6 },
  small: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    color: colors.muted,
  },
});
