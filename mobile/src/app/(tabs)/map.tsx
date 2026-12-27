import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  FlatList,
  Image,
  type ImageSourcePropType,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, { Path } from "react-native-svg";

import { Button } from "@/components/button";
import { islandName, LessonSheet } from "@/components/lesson-sheet";
import { Pressable } from "@/components/pressable";
import { ProgressBar } from "@/components/progress-bar";
import { Sea } from "@/components/sea";
import { colors, column, GAP } from "@/components/theme";
import { Vocano } from "@/components/vocano";
import { useDb, useOtherTabWrites } from "@/db/shared-db";
import { sound } from "@/game/sound";
import { type Island, type Journey, loadJourney } from "@/review/journey";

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
    source: require("../../../assets/images/map/sunken.webp"),
    box: [224, 234, 112, 136],
  },
  padOpen: {
    source: require("../../../assets/images/map/pad-open.webp"),
    box: [84, 70, 42, 34],
  },
  padDone: {
    source: require("../../../assets/images/map/pad-done.webp"),
    box: [84, 70, 42, 34],
  },
  bridgeRight: {
    source: require("../../../assets/images/map/bridge-right.webp"),
    box: [168, 220, 52, 196],
  },
  bridgeLeft: {
    source: require("../../../assets/images/map/bridge-left.webp"),
    box: [168, 220, 116, 196],
  },
  volcano: {
    source: require("../../../assets/images/map/volcano.webp"),
    box: VOLCANO_BOX,
  },
  volcanoParty: {
    source: require("../../../assets/images/map/volcano-party.webp"),
    box: VOLCANO_BOX,
  },
} satisfies Record<string, Picture>;
// 왕관 0~3개일 때의 섬: 갓 솟은 모래섬 → 풀과 꽃 → 나무 → 집과 깃발
const ISLANDS: Picture[] = [
  require("../../../assets/images/map/island-0.webp"),
  require("../../../assets/images/map/island-1.webp"),
  require("../../../assets/images/map/island-2.webp"),
  require("../../../assets/images/map/island-3.webp"),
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

// 섬 지도. 내 단어장을 만든 순서대로 이은 길 하나입니다(묶는 법은 review/journey.ts).
// 섬 하나가 단어장 하나이고, 누르면 그 섬의 레슨 목록이 올라옵니다. 단어장의 첫 섬은 늘 떠 있고, 큰 단어장의 다음 섬은 앞 섬을 끝내야 솟아오릅니다.
// 섬을 끝내면 다음 섬으로 다리가 놓이고, 왕관(최대 3개, 단어를 얼마나 익혔는지)이 늘수록 꽃·나무·집이 생깁니다.
// 구간 끝에서 자던 화산은 구간의 섬을 모두 한 번씩 끝내면 깨어납니다. 왕관은 몇 주가 걸려서 거기에 묶지 않습니다.
// 주소에 deck 이 있으면(첫 화면의 단어장) 그 단어장의 섬으로 가서 레슨 목록을 엽니다
export default function IslandMap() {
  const db = useDb();
  const { deck } = useLocalSearchParams<{ deck?: string }>();
  const [journey, setJourney] = useState<Journey | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  // 화면에 보여 줄 줄. 같은 줄로 다시 갈 수도 있어 객체로 둡니다
  const [target, setTarget] = useState<{ key: string } | null>(null);
  const list = useRef<FlatList<Row>>(null);

  const reload = useCallback(
    () =>
      loadJourney(db).then(
        (next) => {
          setJourney(next);
          return next;
        },
        () => null,
      ),
    [db],
  );
  useOtherTabWrites(reload);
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
        setOpenKey(island.key);
      });
      return () => {
        left = true;
      };
    }, [reload, deck]),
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

  const section =
    journey?.sections.find((s) => s.islands.includes(journey.current!)) ??
    journey?.sections[journey.sections.length - 1];
  const open = islands.find((i) => i.key === openKey);

  return (
    <View style={styles.screen}>
      <Sea />
      {journey && !section && (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>단어장을 만들면 섬이 생겨요</Text>
          <Button
            title="준비된 단어장 고르기"
            onPress={() => router.push("/words")}
          />
        </View>
      )}
      {journey && section && (
        <>
          <View style={styles.summary}>
            <MaterialCommunityIcons
              name="volcano"
              size={22}
              color={colors.accent}
              style={styles.summaryIcon}
            />
            <Text style={styles.count}>
              구간 {journey.sections.indexOf(section) + 1}
            </Text>
            <ProgressBar
              ratio={section.done / section.total}
              color={colors.accent}
              style={styles.flex}
            />
            <Text style={styles.count}>
              레슨 {section.done}/{section.total}
            </Text>
          </View>
          <FlatList
            ref={list}
            data={rows}
            contentContainerStyle={styles.list}
            keyExtractor={(row) => row.id}
            getItemLayout={(_, index) => ({
              length: rows[index].height,
              offset: tops[index],
              index,
            })}
            initialScrollIndex={topOf(here)}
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
                      onPress={() => setOpenKey(item.id)}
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
        </>
      )}
      {open && <LessonSheet island={open} onClose={() => setOpenKey(null)} />}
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
  // 레슨 목록이 올라올 때 아래 탭 위로 나오지 않게
  screen: { flex: 1, overflow: "hidden" },
  empty: { ...column, padding: GAP, gap: 12 },
  emptyText: { fontSize: 15, fontWeight: "600", color: colors.primaryEdge },
  summary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
  },
  // 불티가 위로 솟은 그림이라 글과 높이가 맞게 조금 내립니다
  summaryIcon: { transform: [{ translateY: 1 }] },
  count: { fontSize: 15, fontWeight: "800", color: colors.text },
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
