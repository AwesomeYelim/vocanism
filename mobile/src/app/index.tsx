import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  AppState,
  FlatList,
  Image,
  type ImageSourcePropType,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { BrandIcon } from "@/components/brand-icon";
import { Button } from "@/components/button";
import { islandName, LessonSheet } from "@/components/lesson-sheet";
import { Logo } from "@/components/logo";
import { Pressable } from "@/components/pressable";
import { ProgressBar } from "@/components/progress-bar";
import { useScreenFit } from "@/components/screen-fit";
import { Sea } from "@/components/sea";
import { colors, column, GAP, radius } from "@/components/theme";
import { Vocano } from "@/components/vocano";
import {
  getDailyGoal,
  studyStreak,
  todayStats,
  XP_PER_CORRECT,
} from "@/db/repo";
import { useDb, useOtherTabWrites } from "@/db/shared-db";
import { sound } from "@/game/sound";
import { preload } from "@/game/speech";
import { type Island, type Journey, loadJourney } from "@/review/journey";
import { sessionCards } from "@/review/session";
import { finishRedirect } from "@/sync/login";
import { useAccount, useSync } from "@/sync/use-sync";

// 다음 섬까지의 거리. 다리 그림을 이 거리에 맞춰 그렸으므로 art/index.html 의 STEP_X·STEP_Y 와 같아야 합니다
const SWAY = 64;
const ROW = 168;
// 섬이 놓이는 폭(넓은 화면에서는 가운데)과, 줄 안에서 섬 가운데의 높이
const WIDTH = 340;
const CENTER_Y = ROW / 2;
// 화산이 있는 줄의 높이. 화산도 구간의 마지막 섬에서 ROW 만큼 위에 있습니다
const GOAL_ROW = 314;
// 첫 구간의 이름표 줄과, 덜 찬 마지막 구간의 안내 줄의 높이
const MARK_ROW = 52;
const HINT_ROW = 96;
// 맨 위 줄의 높이와, 화면 아래에 뜬 단추에 길이 가리지 않게 비우는 높이
const BAR = 56;
const DOCK = 84;
// 섬 하나에서 누를 수 있는 자리의 폭과, 섬 위 단추의 높이
const TOUCH = 176;
const PAD_Y = CENTER_Y - 8;
// 왼쪽 → 가운데 → 오른쪽 → 가운데로 굽이칩니다. 옆으로는 늘 SWAY 만큼만 옮겨 다리 그림 두 장으로 다 이어집니다
const centerX = (index: number) => WIDTH / 2 + [-1, 0, 1, 0][index % 4] * SWAY;

// 화산 그림은 330×350 이지만, 길의 오른쪽 끝에 놓여도 폰 화면 안에 들어오게 85% 로 줄여 씁니다
const VOLCANO_BOX: Picture["box"] = [280, 297, 136, 185];
// 그림(art/index.html 에서 3D 로 그림)의 크기와, 섬 가운데가 그림 안의 어디인지
const PICTURES = {
  sunken: {
    source: require("../../assets/images/map/sunken.webp"),
    box: [224, 234, 112, 136],
  },
  padOpen: {
    source: require("../../assets/images/map/pad-open.webp"),
    box: [84, 70, 42, 34],
  },
  padDone: {
    source: require("../../assets/images/map/pad-done.webp"),
    box: [84, 70, 42, 34],
  },
  bridgeRight: {
    source: require("../../assets/images/map/bridge-right.webp"),
    box: [168, 220, 52, 196],
  },
  bridgeLeft: {
    source: require("../../assets/images/map/bridge-left.webp"),
    box: [168, 220, 116, 196],
  },
  volcano: {
    source: require("../../assets/images/map/volcano.webp"),
    box: VOLCANO_BOX,
  },
  volcanoParty: {
    source: require("../../assets/images/map/volcano-party.webp"),
    box: VOLCANO_BOX,
  },
} satisfies Record<string, Picture>;
// 왕관 0~3개일 때의 섬: 갓 솟은 모래섬 → 풀과 꽃 → 나무 → 집과 깃발
const ISLANDS: Picture[] = [
  require("../../assets/images/map/island-0.webp"),
  require("../../assets/images/map/island-1.webp"),
  require("../../assets/images/map/island-2.webp"),
  require("../../assets/images/map/island-3.webp"),
].map((source) => ({ source, box: [224, 234, 112, 136] }));

type Picture = {
  source: ImageSourcePropType;
  box: [width: number, height: number, x: number, y: number];
};

// 그림의 기준점이 (x, y) 에 오게 놓습니다
function Place({ picture, x, y }: { picture: Picture; x: number; y: number }) {
  const [width, height, originX, originY] = picture.box;
  return (
    <Image
      source={picture.source}
      style={[
        styles.picture,
        { width, height, left: x - originX, top: y - originY },
      ]}
      accessibilityIgnoresInvertColors
    />
  );
}

// 길의 한 줄. step 은 아래에서부터 몇째 자리인지(좌우 굽이를 정함)
type Row = { id: string; height: number } & (
  | { kind: "mark"; section: number }
  | { kind: "island"; step: number; island: Island; bridge: boolean }
  // next: 화산 위로 이어지는 다음 구간의 번호
  | { kind: "goal"; step: number; awake: boolean; next: number | null }
  | { kind: "hint"; missing: number }
);

// 위에서부터의 줄들. 길은 아래에서 위로 올라가므로 거꾸로 놓습니다
function toRows({ sections }: Journey) {
  const rows: Row[] = [];
  if (sections.length)
    rows.push({ kind: "mark", id: "mark", height: MARK_ROW, section: 1 });
  let step = 0;
  sections.forEach(({ islands, missing, done, total }, i) => {
    islands.forEach((island, k) =>
      rows.push({
        kind: "island",
        id: island.key,
        height: ROW,
        step: step++,
        island,
        bridge: !!islands[k - 1]?.finished,
      }),
    );
    rows.push(
      missing
        ? { kind: "hint", id: "hint", height: HINT_ROW, missing }
        : {
            kind: "goal",
            id: `goal:${i}`,
            height: GOAL_ROW,
            step: step++,
            awake: done === total,
            next: sections[i + 1] ? i + 2 : null,
          },
    );
  });
  return rows.reverse();
}

// 첫 화면. 내 단어장을 만든 순서대로 이은 길 하나이고(묶는 법은 review/journey.ts), 아래 단추 하나가 지금 할 것을 바로 시작합니다.
// 길에 없는 것(단어장 목록, 어근 사전, 기록, 계정)은 오른쪽 위의 메뉴에 있습니다(app/menu.tsx).
// 섬 하나가 단어장 하나이고, 누르면 그 섬의 레슨 목록이 올라옵니다. 단어장의 첫 섬은 늘 떠 있고, 큰 단어장의 다음 섬은 앞 섬을 끝내야 솟아오릅니다.
// 섬을 끝내면 다음 섬으로 다리가 놓이고, 왕관(최대 3개, 단어를 얼마나 익혔는지)이 늘수록 꽃·나무·집이 생깁니다.
// 구간 끝에서 자던 화산은 구간의 섬을 모두 한 번씩 끝내면 깨어납니다. 왕관은 몇 주가 걸려서 거기에 묶지 않습니다.
// 주소에 deck 이 있으면(단어장 목록에서 고름) 그 단어장의 섬으로 가서 레슨 목록을 엽니다
export default function Home() {
  const db = useDb();
  const { bottom } = useScreenFit();
  const { deck } = useLocalSearchParams<{ deck?: string }>();
  const [journey, setJourney] = useState<Journey | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  // 화면에 보여 줄 줄. 같은 줄로 다시 갈 수도 있어 객체로 둡니다
  const [target, setTarget] = useState<{ key: string } | null>(null);
  const [today, setToday] = useState({ streak: 0, xp: 0 });
  const list = useRef<FlatList<Row>>(null);
  // 방금 연 섬의 단어장. 레슨 목록을 그냥 닫아도 아래 단추가 그 단어장을 시작합니다
  const picked = useRef<string | null>(null);

  // 계정을 바꾸는 순간 앞 계정 저장소가 닫히면 그 조회는 실패하는데, 새 저장소로 화면이 다시 그려지므로 버립니다
  const reload = useCallback(
    () =>
      Promise.all([
        loadJourney(db, picked.current),
        studyStreak(db),
        todayStats(db),
      ]).then(
        ([next, { streak }, { correct }]) => {
          setJourney(next);
          setToday({ streak, xp: correct * XP_PER_CORRECT });
          return next;
        },
        () => null,
      ),
    [db],
  );
  // 다른 탭에서 복습·가져오기를 했으면 이 탭으로 돌아올 때 다시 읽습니다
  useOtherTabWrites(reload);
  const openIsland = useCallback(
    (island: Island) => {
      picked.current = island.deckId;
      setOpenKey(island.key);
      reload();
    },
    [reload],
  );

  const { account, lost } = useAccount();
  const { receiving, notes, sync } = useSync(reload);
  // 다른 앱에 갔다 오거나 알림을 눌러 돌아왔을 때도 맞춥니다(어제 열어 둔 화면이 그대로 남지 않게)
  useFocusEffect(
    useCallback(() => {
      sync(false);
      const back = AppState.addEventListener(
        "change",
        (state) => state === "active" && sync(false),
      );
      return () => back.remove();
    }, [sync]),
  );
  // 카카오·Google 화면에서 돌아왔으면 로그인을 마무리하고 맞춥니다. 실패하면 이유를 보여 줍니다
  const [loginNote, setLoginNote] = useState("");
  useEffect(() => {
    finishRedirect()
      .then((note) => {
        if (note === null) return;
        setLoginNote(note);
        return sync(false);
      })
      .catch((e) => setLoginNote(e instanceof Error ? e.message : String(e)));
  }, [sync]);

  // 단추를 눌러 시작할 판의 발음을 미리 받아 둡니다(듣기 문제가 나오자마자 소리가 나게)
  const step = journey?.step;
  const stepKey = step && JSON.stringify(step);
  useEffect(() => {
    if (step)
      sessionCards(db, step.lesson ?? undefined).then(
        (cards) => preload(cards.map((c) => c.term)),
        () => undefined,
      );
  }, [db, stepKey]);
  useFocusEffect(
    useCallback(() => {
      let left = false;
      reload().then((next) => {
        if (left || !deck || !next) return;
        router.setParams({ deck: undefined });
        const mine = next.sections
          .flatMap((s) => s.islands)
          .filter((i) => i.deckId === deck);
        const island = mine.find((i) => !i.finished) ?? mine[mine.length - 1];
        // 뜻이 없는 단어뿐이라 섬이 없는 단어장은 단어 목록으로
        if (!island)
          return router.push({ pathname: "/deck/[id]", params: { id: deck } });
        setTarget({ key: island.key });
        openIsland(island);
      });
      return () => {
        left = true;
      };
    }, [reload, openIsland, deck]),
  );
  // 다른 화면으로 가면 레슨 목록을 닫습니다
  useFocusEffect(useCallback(() => () => setOpenKey(null), []));

  const rows = useMemo(() => (journey ? toRows(journey) : []), [journey]);
  // 줄마다 위에서부터의 자리
  const tops = useMemo(() => {
    let top = 0;
    return rows.map(({ height }) => (top += height) - height);
  }, [rows]);
  const islands = journey?.sections.flatMap((s) => s.islands) ?? [];
  // 보카노가 서 있는 줄: 지금 할 섬. 다 끝냈으면 맨 위 화산(없으면 마지막 섬)
  const here =
    journey?.current?.key ??
    rows.find((r) => r.kind === "goal" || r.kind === "island")?.id;
  // 그 줄이 보이게 하려면 맨 위에 와야 하는 줄. 위로 섬 두 개만큼(화산이면 하나)이 더 보입니다
  const topOf = (id?: string) => {
    const top = tops[rows.findIndex((r) => r.id === id)];
    return Math.max(
      0,
      tops.findIndex((t) => top - t <= ROW * 2),
    );
  };

  // 지금 할 섬이 바뀌거나 위에 섬이 늘면 그 섬이 보이게 옮깁니다(레슨 목록을 열어 둔 채로는 옮기지 않음)
  useEffect(() => {
    if (here && !openKey) setTarget({ key: here });
  }, [here, rows.length]);
  useEffect(() => {
    if (target && rows.length)
      list.current?.scrollToIndex({ index: topOf(target.key) });
    // rows 는 돌아올 때마다 새로 만들어지므로, 옮길 곳이 정해졌을 때만 움직입니다
  }, [target]);

  const open = islands.find((i) => i.key === openKey);
  const note = loginNote || (lost && "로그인이 풀렸어요. 눌러서 다시 로그인");

  return (
    <View style={styles.flex}>
      <TopBar {...today} />
      <View style={styles.screen}>
        <Sea />
        {journey && !rows.length && (
          <Start
            receiving={receiving}
            signedIn={!!account}
            note={notes.cloud}
            onRetry={() => sync(true)}
          />
        )}
        {!!rows.length && (
          <FlatList
            ref={list}
            data={rows}
            contentContainerStyle={[
              styles.list,
              { paddingBottom: DOCK + bottom },
            ]}
            keyExtractor={(row) => row.id}
            getItemLayout={(_, index) => ({
              length: rows[index].height,
              offset: tops[index],
              index,
            })}
            // 목록이 처음 자리를 잡을 때 이 줄로 한 번 더 옮기므로, 고른 섬이 있으면 그 섬이어야 합니다
            initialScrollIndex={topOf(target?.key ?? here)}
            renderItem={({ item }) => (
              <View style={[styles.row, { height: item.height }]}>
                <View style={[styles.lane, { height: item.height }]}>
                  {item.kind === "mark" && (
                    <SectionMark n={item.section} y={MARK_ROW / 2} />
                  )}
                  {item.kind === "island" && (
                    <DeckIsland
                      {...item}
                      here={item.id === here}
                      onPress={() => openIsland(item.island)}
                    />
                  )}
                  {item.kind === "goal" && (
                    <Goal {...item} here={item.id === here} />
                  )}
                  {item.kind === "hint" && (
                    <Sign x={WIDTH / 2} y={HINT_ROW / 2} tone="done">
                      <Text style={styles.signText}>
                        레슨 {item.missing}개가 더 모이면 화산이 나타나요
                      </Text>
                    </Sign>
                  )}
                </View>
              </View>
            )}
          />
        )}
        {!!note && (
          <Pressable
            disabled={!lost}
            onPress={() => router.push("/login")}
            style={styles.note}
          >
            <Text style={styles.noteText}>{note}</Text>
          </Pressable>
        )}
        {!!rows.length && (
          <View style={[styles.dock, { paddingBottom: GAP + bottom }]}>
            {step ? (
              <Button
                title={
                  step.lesson
                    ? `레슨 ${step.lesson.index + 1} 시작`
                    : `복습 ${step.words}개 시작`
                }
                icon="play"
                sfx="start"
                onPress={() =>
                  router.push({
                    pathname: "/review",
                    params: step.lesson
                      ? {
                          deck: step.lesson.deckId,
                          lesson: String(step.lesson.index),
                        }
                      : {},
                  })
                }
              />
            ) : (
              <Button
                title="오늘 할 것을 다 했어요 · 단어 더 넣기"
                variant="plain"
                onPress={() => router.push("/import")}
              />
            )}
          </View>
        )}
        {open && <LessonSheet island={open} onClose={() => setOpenKey(null)} />}
      </View>
    </View>
  );
}

// 맨 위 줄: 연속 일수와 오늘 목표까지 찬 막대(누르면 공부 기록), 메뉴
function TopBar({ streak, xp }: { streak: number; xp: number }) {
  const { top } = useSafeAreaInsets();
  const goal = getDailyGoal();
  return (
    <View style={[styles.bar, { paddingTop: top }]}>
      <View style={styles.barRow}>
        <Pressable
          sfx="open"
          accessibilityLabel="공부 기록"
          onPress={() => router.push("/record")}
          style={styles.today}
        >
          <BrandIcon
            name="spark"
            size={26}
            color={streak ? colors.accent : colors.idle}
            accent={streak ? colors.cream : colors.idleSoft}
          />
          <Text style={styles.streak}>{streak}</Text>
          <ProgressBar
            ratio={xp / goal}
            color={xp >= goal ? colors.correct : colors.accent}
            style={styles.flex}
          />
        </Pressable>
        <Pressable
          sfx="open"
          accessibilityLabel="메뉴"
          onPress={() => router.push("/menu")}
          style={styles.menu}
        >
          <MaterialCommunityIcons name="menu" size={28} color={colors.text} />
        </Pressable>
      </View>
    </View>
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
  return (
    <View style={styles.start}>
      <Logo />
      <Vocano size={150} />
      <Text style={styles.startTitle}>
        {receiving
          ? "내 단어와 기록을 받아 오고 있어요"
          : "어떤 단어를 외울까요?"}
      </Text>
      {receiving ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <View style={styles.startButtons}>
          {signedIn && (
            <>
              <Text style={styles.startNote}>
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
        </View>
      )}
    </View>
  );
}

// 앞 섬(from)에서 이 섬(x)으로 놓인 다리. 앞 섬은 한 줄 아래에 있습니다
const Bridge = ({ from, x, y }: { from: number; x: number; y: number }) => (
  <Place
    picture={x > from ? PICTURES.bridgeRight : PICTURES.bridgeLeft}
    x={from}
    y={y + ROW}
  />
);

// 이름표에 두 줄로 들어가는 길이(한글은 1, 영문·숫자는 0.6 으로 셈)
const PLATE_CHARS = 20;
// 긴 제목은 두 줄에서 잘리는데, 섬 번호까지 잘리지 않게 제목을 먼저 줄입니다
function plateName(island: Island) {
  let width = 0;
  const chars = [...island.title];
  const cut = chars.findIndex(
    (c) => (width += c < "\u0100" ? 0.6 : 1) > PLATE_CHARS,
  );
  return island.part && cut > 0
    ? `${chars.slice(0, cut).join("").trim()}… ${island.part}`
    : islandName(island);
}

function DeckIsland({
  island,
  step,
  bridge,
  here,
  onPress,
}: {
  island: Island;
  step: number;
  bridge: boolean;
  here: boolean;
  onPress: () => void;
}) {
  const { title, part, lessons, done, crowns, locked, finished } = island;
  const x = centerX(step);
  const current = here && !finished;

  // 차례가 된 섬은 바닷속에서 솟아오릅니다. 이미 떠 있던 섬으로 차례가 옮겨 갈 때는 그대로 둡니다
  const rise = useRef(new Animated.Value(1)).current;
  const risen = useRef(!locked && !current);
  useEffect(() => {
    if (!current || risen.current) return;
    risen.current = true;
    sound.rise();
    rise.setValue(0);
    Animated.spring(rise, {
      toValue: 1,
      friction: 5,
      tension: 34,
      delay: 250,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [current, rise]);

  if (locked)
    return (
      <>
        <Waves index={step} />
        <Place picture={PICTURES.sunken} x={x} y={CENTER_Y} />
        <Sign x={x} y={CENTER_Y - 12} tone="locked">
          <MaterialCommunityIcons
            name="lock"
            size={13}
            color={colors.primaryEdge}
          />
          <Text
            style={[styles.signText, styles.signTextLocked, styles.shrink]}
            numberOfLines={1}
          >
            {title}
          </Text>
          <Text style={[styles.signText, styles.signTextLocked]}>{part}</Text>
        </Sign>
      </>
    );

  return (
    <>
      <Waves index={step} />
      {!finished && <Place picture={PICTURES.sunken} x={x} y={CENTER_Y} />}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: rise.interpolate({
              inputRange: [0, 0.5],
              outputRange: [0, 1],
              extrapolate: "clamp",
            }),
            transform: [
              {
                translateY: rise.interpolate({
                  inputRange: [0, 1],
                  outputRange: [44, 0],
                }),
              },
            ],
          },
        ]}
      >
        <Pressable
          sfx="open"
          onPress={onPress}
          accessibilityLabel={islandName(island)}
          style={[styles.touch, { left: x - TOUCH / 2 }]}
        >
          {({ pressed }) => (
            <>
              <Place picture={ISLANDS[crowns]} x={TOUCH / 2} y={CENTER_Y} />
              {bridge && (
                <Bridge
                  from={centerX(step - 1) - x + TOUCH / 2}
                  x={TOUCH / 2}
                  y={CENTER_Y}
                />
              )}
              <View style={pressed && styles.pressed}>
                <Place
                  picture={finished ? PICTURES.padDone : PICTURES.padOpen}
                  x={TOUCH / 2}
                  y={PAD_Y}
                />
                <View style={styles.iconSpot}>
                  <MaterialCommunityIcons
                    name={finished ? "crown" : "play"}
                    size={30}
                    color="#fff"
                    style={styles.icon}
                  />
                </View>
              </View>
              <View style={[styles.plate, current && styles.plateCurrent]}>
                <Text
                  style={[styles.signText, current && styles.signTextCurrent]}
                  numberOfLines={2}
                >
                  {plateName(island)}
                </Text>
                {finished ? (
                  <View style={styles.crowns}>
                    {[1, 2, 3].map((n) => (
                      <MaterialCommunityIcons
                        key={n}
                        name="crown"
                        size={13}
                        color={n <= crowns ? colors.gold : colors.border}
                      />
                    ))}
                  </View>
                ) : (
                  <Text style={[styles.done, current && styles.doneCurrent]}>
                    레슨 {done}/{lessons.length}
                  </Text>
                )}
              </View>
            </>
          )}
        </Pressable>
        {here && (
          <View style={[styles.vocano, { left: x - 96 }]}>
            <Vocano size={72} />
          </View>
        )}
      </Animated.View>
    </>
  );
}

// 구간 끝의 화산. 구간의 섬을 모두 끝내면 다리가 놓이고 깨어납니다. 그 위로 다음 구간이 이어집니다
function Goal({
  step,
  awake,
  next,
  here,
}: {
  step: number;
  awake: boolean;
  next: number | null;
  here: boolean;
}) {
  const x = centerX(step);
  const y = GOAL_ROW - CENTER_Y;
  return (
    <>
      <Place
        picture={awake ? PICTURES.volcanoParty : PICTURES.volcano}
        x={x}
        y={y}
      />
      {awake ? (
        <Bridge from={centerX(step - 1)} x={x} y={y} />
      ) : (
        <Sign x={x} y={y - 158} tone="done">
          <Text style={styles.signText}>섬을 다 건너면 화산이 깨어나요</Text>
        </Sign>
      )}
      {here && (
        <View style={[styles.vocano, { left: x - 92, top: y - 24 }]}>
          <Vocano size={72} hops={3} joy />
        </View>
      )}
      {next && <SectionMark n={next} y={30} />}
    </>
  );
}

const SectionMark = ({ n, y }: { n: number; y: number }) => (
  <Sign x={WIDTH / 2} y={y} tone="mark">
    <MaterialCommunityIcons name="volcano" size={14} color={colors.accent} />
    <Text style={[styles.signText, styles.signTextMark]}>구간 {n}</Text>
  </Sign>
);

// 이름표. (x, y) 는 이름표의 가운데
function Sign({
  x,
  y,
  tone,
  children,
}: {
  x: number;
  y: number;
  tone: "done" | "locked" | "mark";
  children: React.ReactNode;
}) {
  return (
    <View style={[styles.signSpot, { left: x - WIDTH / 2, top: y - 13 }]}>
      <View style={[styles.sign, signs[tone]]}>{children}</View>
    </View>
  );
}

// 줄마다 자리가 정해진 잔물결 두 개
const Waves = ({ index }: { index: number }) => (
  <>
    {[0, 1].map((n) => (
      <Svg
        key={n}
        width={30}
        height={8}
        style={[
          styles.picture,
          {
            left: (index * 97 + n * 180) % (WIDTH - 30),
            top: 12 + ((index * 53 + n * 71) % (ROW - 30)),
          },
        ]}
      >
        <Path
          d="M2 5 Q 8 0 15 4 T 28 3"
          stroke="#fff"
          strokeOpacity={0.6}
          strokeWidth={2.5}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    ))}
  </>
);

const signs = StyleSheet.create({
  done: { backgroundColor: colors.surface },
  locked: { backgroundColor: "#ffffff99", maxWidth: 200 },
  mark: { backgroundColor: colors.accentSoft },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  screen: { flex: 1, overflow: "hidden" },
  bar: { backgroundColor: colors.surface },
  // 불씨 그림의 빈 폭(5)만큼 당겨 아래 단추의 왼쪽 끝과 맞춥니다
  barRow: { ...column, flexDirection: "row", paddingLeft: GAP - 5 },
  today: { flex: 1, height: BAR, flexDirection: "row", alignItems: "center" },
  streak: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.text,
    marginLeft: 4,
    marginRight: 14,
  },
  // 메뉴 그림의 오른쪽 끝도 빈 폭(3)만큼 당겨 단추의 오른쪽 끝과 맞춥니다
  menu: {
    width: 28 + GAP * 2,
    marginRight: -3,
    height: BAR,
    alignItems: "center",
    justifyContent: "center",
  },
  dock: { ...column, position: "absolute", bottom: 0, paddingHorizontal: GAP },
  note: {
    position: "absolute",
    top: 10,
    alignSelf: "center",
    maxWidth: "90%",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radius.item,
    backgroundColor: colors.surface,
  },
  noteText: { fontSize: 14, fontWeight: "700", color: colors.text },
  start: {
    ...column,
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 24,
  },
  startTitle: {
    fontSize: 22,
    fontWeight: "800",
    textAlign: "center",
    color: colors.text,
  },
  startNote: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    color: colors.primaryEdge,
  },
  startButtons: { alignSelf: "stretch", gap: 10 },
  // 섬이 적으면 첫 섬이 화면 아래에 오게
  list: { flexGrow: 1, justifyContent: "flex-end" },
  row: { alignItems: "center" },
  lane: { width: WIDTH },
  picture: { position: "absolute" },
  touch: { position: "absolute", top: 0, width: TOUCH, height: ROW },
  pressed: { transform: [{ translateY: 5 }] },
  iconSpot: {
    position: "absolute",
    top: PAD_Y - 18,
    width: TOUCH,
    alignItems: "center",
  },
  // 비스듬히 내려다본 단추 위에 누운 것처럼 살짝 납작하게
  icon: { transform: [{ scaleY: 0.8 }] },
  vocano: { position: "absolute", top: CENTER_Y - 66 },
  signSpot: { position: "absolute", width: WIDTH, alignItems: "center" },
  sign: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 26,
    paddingHorizontal: 11,
    borderRadius: 13,
  },
  signText: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: "800",
    textAlign: "center",
    color: colors.text,
  },
  signTextCurrent: { color: "#fff" },
  signTextLocked: { color: colors.primaryEdge },
  signTextMark: { color: colors.accentText },
  // 섬 앞의 이름표: 단어장 제목(두 줄까지)과 왕관 또는 끝낸 레슨 수.
  // 아래 섬의 나무가 이 줄로 12 만큼 올라와서, 제목이 두 줄이어도 거기 닿지 않게 아래쪽을 맞춥니다
  plate: {
    position: "absolute",
    bottom: 13,
    alignSelf: "center",
    maxWidth: TOUCH - 4,
    alignItems: "center",
    paddingHorizontal: 11,
    paddingTop: 5,
    paddingBottom: 6,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  plateCurrent: { backgroundColor: colors.primary },
  crowns: { flexDirection: "row", alignItems: "center", gap: 3, height: 16 },
  done: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
    color: colors.muted,
  },
  doneCurrent: { color: "#ffffffcc" },
});
