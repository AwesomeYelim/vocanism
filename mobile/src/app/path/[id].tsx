import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  router,
  Stack,
  useFocusEffect,
  useLocalSearchParams,
} from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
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

import { Pressable } from "@/components/pressable";
import { ProgressBar } from "@/components/progress-bar";
import { useScreenFit } from "@/components/screen-fit";
import { Sea } from "@/components/sea";
import { colors } from "@/components/theme";
import { Vocano } from "@/components/vocano";
import { deckLessons, getDeck, type Lesson } from "@/db/repo";
import { useDb } from "@/db/shared-db";
import { sound } from "@/game/sound";

// 다음 섬까지의 거리. 다리 그림을 이 거리에 맞춰 그렸으므로 art/index.html 의 STEP_X·STEP_Y 와 같아야 합니다
const SWAY = 64;
const ROW = 168;
// 섬이 놓이는 폭(넓은 화면에서는 가운데)과, 줄 안에서 섬 가운데의 높이
const WIDTH = 340;
const CENTER_Y = ROW / 2;
// 맨 위 화산이 있는 줄의 높이. 화산도 마지막 레슨에서 ROW 만큼 위에 있습니다
const GOAL_ROW = 314;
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

// 단어장 하나의 레슨 길. 10단어씩 한 레슨이고, 앞 레슨을 다 봐야 다음 레슨이 열립니다.
// 레슨 하나가 섬 하나입니다: 못 연 레슨은 바닷속 그림자이고, 차례가 되면 솟아오르고, 끝내면 다음 섬으로 다리가 놓입니다.
// 왕관(최대 3개, 그 레슨 단어를 얼마나 익혔는지)이 늘수록 섬에 꽃·나무·집이 생기고, 맨 위에서 자던 큰 화산은 레슨을 모두 끝내 도착하면 깨어나 축포를 쏩니다(왕관은 그 뒤에도 모읍니다).
// 아래에서 위로 건너 올라가므로 첫 레슨이 맨 아래에 있습니다. 끝낸 레슨은 다시 눌러 연습할 수 있습니다
export default function LessonPath() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useDb();
  const { bottom } = useScreenFit();
  const [title, setTitle] = useState("");
  const [lessons, setLessons] = useState<Lesson[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      getDeck(db, id).then((d) => setTitle(d?.title ?? ""));
      deckLessons(db, id).then(setLessons);
    }, [db, id]),
  );

  const count = lessons?.length ?? 0;
  const current = lessons?.findIndex((l) => !l.locked && l.crowns === 0) ?? -1;
  const crowns = lessons?.reduce((n, l) => n + l.crowns, 0) ?? 0;
  // 목록은 위에서부터 화산, 마지막 레슨, …, 첫 레슨 순서입니다
  const rows = lessons ? ["goal" as const, ...[...lessons].reverse()] : [];

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title: title || "레슨",
          headerRight: () => (
            <Pressable
              sfx="open"
              onPress={() =>
                router.push({ pathname: "/deck/[id]", params: { id } })
              }
              accessibilityLabel="단어 목록"
              hitSlop={10}
              style={styles.listButton}
            >
              <MaterialCommunityIcons
                name="format-list-bulleted"
                size={22}
                color={colors.text}
              />
            </Pressable>
          ),
        }}
      />
      <Sea />
      {lessons && !count && (
        <Text style={styles.empty}>
          이 단어장에는 레슨으로 풀 단어가 없어요
        </Text>
      )}
      {count > 0 && (
        <>
          <View style={styles.summary}>
            <MaterialCommunityIcons
              name="crown"
              size={22}
              color={colors.gold}
            />
            <ProgressBar
              ratio={crowns / (count * 3)}
              color={colors.gold}
              style={styles.flex}
            />
            <Text style={styles.count}>
              {crowns}/{count * 3}
            </Text>
          </View>
          <FlatList
            data={rows}
            contentContainerStyle={[
              styles.list,
              { paddingBottom: 28 + bottom },
            ]}
            keyExtractor={(row) => (row === "goal" ? row : String(row.index))}
            getItemLayout={(_, index) => ({
              length: index ? ROW : GOAL_ROW,
              offset: index ? GOAL_ROW + ROW * (index - 1) : 0,
              index,
            })}
            // 레슨이 많아도 지금 할 섬이 보이는 자리에서 엽니다(그 위로 두 줄). 다 끝냈으면 화산부터
            initialScrollIndex={
              current < 0 ? 0 : Math.max(0, count - current - 2)
            }
            renderItem={({ item }) =>
              item === "goal" ? (
                <Goal
                  x={centerX(count)}
                  from={centerX(count - 1)}
                  reached={current < 0}
                  crowns={crowns}
                  total={count * 3}
                />
              ) : (
                <LessonIsland
                  lesson={item}
                  current={item.index === current}
                  onPress={() =>
                    router.push({
                      pathname: "/review",
                      params: { deck: id, lesson: String(item.index) },
                    })
                  }
                />
              )
            }
          />
        </>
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

function LessonIsland({
  lesson,
  current,
  onPress,
}: {
  lesson: Lesson;
  current: boolean;
  onPress: () => void;
}) {
  const { index, locked, crowns } = lesson;
  const x = centerX(index);

  // 차례가 된 섬은 바닷속에서 솟아오릅니다
  const rise = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!current) return;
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

  return (
    <View style={styles.row}>
      <View style={styles.lane}>
        <Waves index={index} />
        {(locked || current) && (
          <Place picture={PICTURES.sunken} x={x} y={CENTER_Y} />
        )}
        {locked ? (
          <Sign x={x} y={CENTER_Y - 12} tone="locked">
            <MaterialCommunityIcons
              name="lock"
              size={13}
              color={colors.primaryEdge}
            />
            <Text style={[styles.signText, styles.signTextLocked]}>
              레슨 {index + 1}
            </Text>
          </Sign>
        ) : (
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
              sfx="start"
              onPress={onPress}
              accessibilityLabel={`레슨 ${index + 1}`}
              style={[styles.touch, { left: x - TOUCH / 2 }]}
            >
              {({ pressed }) => (
                <>
                  <Place picture={ISLANDS[crowns]} x={TOUCH / 2} y={CENTER_Y} />
                  {index > 0 && (
                    <Bridge
                      from={centerX(index - 1) - x + TOUCH / 2}
                      x={TOUCH / 2}
                      y={CENTER_Y}
                    />
                  )}
                  <View style={pressed && styles.pressed}>
                    <Place
                      picture={current ? PICTURES.padOpen : PICTURES.padDone}
                      x={TOUCH / 2}
                      y={PAD_Y}
                    />
                    <View style={styles.iconSpot}>
                      <MaterialCommunityIcons
                        name={current ? "play" : "crown"}
                        size={30}
                        color="#fff"
                        style={styles.icon}
                      />
                    </View>
                  </View>
                  <Sign
                    x={TOUCH / 2}
                    y={CENTER_Y + 36}
                    tone={current ? "current" : "done"}
                  >
                    <Text
                      style={[
                        styles.signText,
                        current && styles.signTextCurrent,
                      ]}
                    >
                      레슨 {index + 1}
                      {current && " 시작"}
                    </Text>
                    {!current &&
                      [1, 2, 3].map((n) => (
                        <MaterialCommunityIcons
                          key={n}
                          name="crown"
                          size={13}
                          color={n <= crowns ? colors.gold : colors.border}
                        />
                      ))}
                  </Sign>
                </>
              )}
            </Pressable>
            {current && (
              <View style={[styles.vocano, { left: x - 96 }]}>
                <Vocano size={72} />
              </View>
            )}
          </Animated.View>
        )}
      </View>
    </View>
  );
}

// 길 끝의 화산. 마지막 레슨을 끝내면 다리가 놓이고 보카노가 도착해 화산이 깨어납니다.
// 왕관을 다 모으는 데는 몇 주가 걸려서(복습 날짜가 돌아와야 함) 깨어나는 것은 거기에 묶지 않습니다
function Goal({
  x,
  from,
  reached,
  crowns,
  total,
}: {
  x: number;
  from: number;
  reached: boolean;
  crowns: number;
  total: number;
}) {
  const y = GOAL_ROW - CENTER_Y;
  const all = crowns === total;
  return (
    <View style={[styles.row, { height: GOAL_ROW }]}>
      <View style={[styles.lane, { height: GOAL_ROW }]}>
        <Place
          picture={reached ? PICTURES.volcanoParty : PICTURES.volcano}
          x={x}
          y={y}
        />
        {reached && (
          <>
            <Bridge from={from} x={x} y={y} />
            <View style={[styles.vocano, { left: x - 92, top: y - 24 }]}>
              <Vocano size={72} hops={all ? 3 : 1} joy={all} />
            </View>
          </>
        )}
        {/* 화산(축포를 쏠 때는 색종이) 바로 위 */}
        <Sign x={x} y={y - (reached ? 206 : 158)} tone="done">
          <Text style={styles.signText}>
            {all
              ? "왕관을 다 모았어요!"
              : reached
              ? "화산이 깨어났어요! 왕관도 모아 봐요"
              : "끝까지 건너면 화산이 깨어나요"}
          </Text>
        </Sign>
      </View>
    </View>
  );
}

// 섬 앞의 이름표. (x, y) 는 이름표의 가운데
function Sign({
  x,
  y,
  tone,
  children,
}: {
  x: number;
  y: number;
  tone: "done" | "current" | "locked";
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
  current: { backgroundColor: colors.primary },
  locked: { backgroundColor: "#ffffff99" },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1 },
  // 웹의 화면 머리는 오른쪽 여백을 넣어 주지 않습니다
  listButton: { marginRight: Platform.OS === "web" ? 16 : 0 },
  empty: { padding: 24, textAlign: "center", color: colors.text },
  summary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
  },
  count: { fontSize: 15, fontWeight: "800", color: colors.text },
  // 레슨이 적으면 첫 레슨이 화면 아래에 오게
  list: { flexGrow: 1, justifyContent: "flex-end" },
  row: { height: ROW, alignItems: "center" },
  lane: { width: WIDTH, height: ROW },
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
  signText: { fontSize: 13, fontWeight: "800", color: colors.text },
  signTextCurrent: { color: "#fff" },
  signTextLocked: { color: colors.primaryEdge },
});
