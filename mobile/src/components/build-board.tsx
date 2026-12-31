import {
  type ComponentRef,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Pressable } from "@/components/pressable";
import { colors, radius } from "@/components/theme";
import type { Piece } from "@/review/pieces";

// 조각을 순서대로 눌러 낱말이나 문장을 만드는 판. 위에는 이어 붙인 것(Built), 아래에는 고를 조각(Bank)이 있습니다.
// 조각은 어디에 있든 크기가 같고, 맞는 조각을 누르면 제 자리로 곧장 옮겨 갑니다. 틀린 조각은 그 자리에서 흔들리기만 합니다

const MOVE_MS = 170;
const SHAKE_MS = 350;

type Kind = "word" | "sentence";
export type Build = {
  kind: Kind;
  // 바른 순서의 조각들
  pieces: Piece[];
  // 고를 조각들(섞인 것)
  bank: Piece[];
  // 놓은 조각(bank 에서의 번호)
  placed: number[];
  // 방금 누른 조각이 있던 자리
  from: DOMRect | null;
};

export function Built({ build, done }: { build: Build; done: boolean }) {
  const { kind, pieces, placed, from } = build;
  const [lines, setLines] = useState(0);
  if (kind === "word")
    return (
      <View style={styles.holes}>
        {pieces.map((piece, i) => (
          <View key={i} style={[styles.part, styles.hole]}>
            {i < placed.length && (
              <Glide from={i === placed.length - 1 ? from : null} fill>
                <Tile piece={piece} kind={kind} state={done ? "done" : "on"} />
              </Glide>
            )}
          </View>
        ))}
      </View>
    );
  return (
    // 아직 안 놓은 조각도 안 보이게 자리를 잡아 두어, 놓은 조각이 나중에 밀려나지 않습니다
    <View
      style={styles.sentence}
      onLayout={(e) =>
        setLines(Math.round((e.nativeEvent.layout.height + ROW_GAP) / ROW))
      }
    >
      {Array.from({ length: lines }, (_, i) => (
        <View
          key={`line${i}`}
          style={[styles.rule, { top: ROW * (i + 1) - 5 }]}
        />
      ))}
      {pieces.map((piece, i) =>
        i < placed.length ? (
          <Glide key={i} from={i === placed.length - 1 ? from : null}>
            <Tile piece={piece} kind={kind} state={done ? "done" : "on"} />
          </Glide>
        ) : (
          <View key={i} style={styles.unseen} aria-hidden>
            <Tile piece={piece} kind={kind} state="on" />
          </View>
        ),
      )}
    </View>
  );
}

export function Bank({
  build,
  onPick,
}: {
  build: Build;
  // 맞는 조각이면 true
  onPick: (index: number, from: HTMLElement) => boolean;
}) {
  const { kind, bank, placed } = build;
  const [missed, setMissed] = useState({ index: -1, count: 0 });
  return (
    <View style={kind === "word" ? styles.parts : styles.chips}>
      {bank.map((piece, i) => {
        const used = placed.includes(i);
        return (
          <Shake
            key={i}
            count={missed.index === i ? missed.count : 0}
            style={[kind === "word" && styles.part, styles.spot]}
          >
            <Pressable
              sfx={null}
              disabled={used}
              onPress={(e) => {
                const el = e.currentTarget as unknown as HTMLElement;
                if (!onPick(i, el))
                  setMissed({ index: i, count: missed.count + 1 });
              }}
              style={used ? styles.unseen : undefined}
            >
              <Tile
                piece={piece}
                kind={kind}
                state={missed.index === i ? "missed" : "wait"}
              />
            </Pressable>
          </Shake>
        );
      })}
    </View>
  );
}

function Tile({
  piece,
  kind,
  state,
}: {
  piece: Piece;
  kind: Kind;
  state: "wait" | "on" | "done" | "missed";
}) {
  return (
    <View
      style={[
        kind === "word" ? styles.tile : styles.chip,
        state === "on" && { backgroundColor: colors.primary },
        state === "done" && { backgroundColor: colors.correct },
      ]}
    >
      <Text style={styles.text} numberOfLines={1}>
        {piece.text}
      </Text>
      {!!piece.gloss && (
        <Text style={styles.gloss} numberOfLines={2}>
          {piece.gloss}
        </Text>
      )}
    </View>
  );
}

// 누른 자리(from)에서 지금 자리로 곧장 옮겨 옵니다
function Glide({
  from,
  fill,
  children,
}: {
  from: DOMRect | null;
  fill?: boolean;
  children: ReactNode;
}) {
  const box = useRef<ComponentRef<typeof View>>(null);
  const [way] = useState(() => new Animated.ValueXY());
  useLayoutEffect(() => {
    if (!from || Platform.OS !== "web") return;
    const el = box.current as unknown as HTMLElement;
    const to = el.getBoundingClientRect();
    // 줄여 본 화면에서는 잰 값이 앱 안의 길이와 달라, 같은 크기인 조각의 폭으로 맞춥니다
    const zoom = el.offsetWidth / to.width;
    way.setValue({
      x: (from.left - to.left) * zoom,
      y: (from.top - to.top) * zoom,
    });
    Animated.timing(way, {
      toValue: { x: 0, y: 0 },
      duration: MOVE_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();
  }, [from, way]);
  return (
    <View ref={box} style={[styles.above, fill && styles.fill]}>
      <Animated.View
        style={[
          fill && styles.fill,
          { transform: way.getTranslateTransform() },
        ]}
      >
        {children}
      </Animated.View>
    </View>
  );
}

// count 가 바뀔 때마다 제자리에서 좌우로 흔들립니다
export function Shake({
  count,
  style,
  children,
}: {
  count: number;
  style?: React.ComponentProps<typeof View>["style"];
  children: ReactNode;
}) {
  const [way] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!count) return;
    way.setValue(0);
    Animated.timing(way, {
      toValue: 1,
      duration: SHAKE_MS,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [count, way]);
  const translateX = way.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0, -6, 0, 6, 0],
  });
  return (
    <Animated.View style={[style, { transform: [{ translateX }] }]}>
      {children}
    </Animated.View>
  );
}

const CHIP = 46;
const ROW_GAP = 12;
const ROW = CHIP + ROW_GAP;
const PART = 72;

const styles = StyleSheet.create({
  above: { zIndex: 1 },
  fill: { width: "100%", height: "100%" },
  unseen: { opacity: 0 },
  text: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "700",
    textAlign: "center",
    color: colors.optionText,
  },
  gloss: {
    fontSize: 12,
    lineHeight: 15,
    fontWeight: "600",
    textAlign: "center",
    color: colors.optionText,
    opacity: 0.65,
  },
  // 낱말 조각: 빈칸과 조각이 같은 크기
  holes: {
    alignSelf: "stretch",
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    marginTop: 8,
  },
  parts: { flexDirection: "row", justifyContent: "center", gap: 8 },
  part: { flexBasis: "23%", flexGrow: 0, flexShrink: 1, height: PART },
  hole: {
    borderRadius: radius.item,
    backgroundColor: colors.glass,
  },
  tile: {
    height: PART,
    paddingHorizontal: 4,
    borderRadius: radius.item,
    justifyContent: "center",
    backgroundColor: colors.option,
  },
  // 문장 조각: 줄 위에 얹습니다
  sentence: {
    alignSelf: "stretch",
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 8,
    rowGap: ROW_GAP,
    marginTop: 8,
    paddingBottom: ROW_GAP / 2,
  },
  rule: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.border,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    columnGap: 8,
    rowGap: 10,
  },
  chip: {
    height: CHIP,
    paddingHorizontal: 16,
    borderRadius: CHIP / 2,
    justifyContent: "center",
    backgroundColor: colors.option,
  },
  // 조각이 떠난 빈자리도 같은 크기로 남습니다
  spot: { borderRadius: CHIP / 2, backgroundColor: colors.glass },
});
