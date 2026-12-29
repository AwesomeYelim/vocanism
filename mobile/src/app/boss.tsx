import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";

import { BossMonster } from "@/components/boss-monster";
import { Button } from "@/components/button";
import { ProgressBar } from "@/components/progress-bar";
import { useScreenFit } from "@/components/screen-fit";
import { SpeakButton } from "@/components/speak-button";
import { colors, column, GAP, radius } from "@/components/theme";
import { addMnemonic, type CardRow } from "@/db/repo";
import { useDb } from "@/db/shared-db";
import { sound } from "@/game/sound";
import { answerFeedback } from "@/review/feedback";
import { bossCards, isTypedCorrect } from "@/review/session";

const HEARTS = 3;
const BOSS_SIZE = 120;

type BossCard = Awaited<ReturnType<typeof bossCards>>[number];

// 보스전: 자주 잊는 단어를 뜻만 보고 영어로 써서 괴물 "깜빡이"의 HP 를 깎습니다. 틀리면 하트가 줄고 그 단어는 뒤로 갑니다.
// 연습용이라 복습 일정(FSRS)·복습 기록에는 남기지 않습니다. 이기면 단어마다 나만의 연상을 적어 메모에 남깁니다
export default function Boss() {
  const db = useDb();
  const { bottom } = useScreenFit();
  const [cards, setCards] = useState<BossCard[] | null>(null);
  const [queue, setQueue] = useState<BossCard[]>([]);
  const [hearts, setHearts] = useState(HEARTS);
  const [typed, setTyped] = useState("");
  const [missed, setMissed] = useState<CardRow | null>(null);
  const [round, setRound] = useState(0);
  const hit = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    bossCards(db).then((found) => {
      setCards(found);
      setQueue(found);
    });
  }, [db, round]);

  if (!cards) return <ActivityIndicator style={styles.loading} />;

  if (!cards.length)
    return (
      <View style={styles.center}>
        <MaterialCommunityIcons
          name="bird"
          size={BOSS_SIZE}
          color={colors.muted}
          style={styles.boss}
        />
        <Text style={styles.big}>보스가 없어요</Text>
        <Text style={styles.muted}>
          두 번 이상 잊은 단어가 생기면 보스가 나타나요.
        </Text>
        <Button title="처음으로" onPress={() => router.dismissTo("/")} />
      </View>
    );

  if (!queue.length) return <Victory cards={cards} />;

  // 마지막 하트를 잃은 단어도 정답을 본 뒤에 끝냅니다
  if (hearts === 0 && !missed)
    return (
      <View style={styles.center}>
        <BossMonster size={BOSS_SIZE} />
        <Text style={styles.big}>졌어요…</Text>
        <Text style={styles.muted}>
          남은 HP {queue.length}/{cards.length}. 다시 도전하면 기억이 더
          단단해져요.
        </Text>
        <Button
          title="다시 도전"
          sfx="start"
          onPress={() => {
            setHearts(HEARTS);
            setMissed(null);
            setRound((r) => r + 1);
          }}
        />
        <Button
          title="처음으로"
          variant="plain"
          onPress={() => router.dismissTo("/")}
        />
      </View>
    );

  const card = queue[0];
  const native = Platform.OS !== "web";

  const submit = (given: string) => {
    if (missed) return;
    const correct = isTypedCorrect(given, card.answers);
    // 맞힌 단어가 늘수록 소리가 한 음씩 높아집니다
    answerFeedback(correct, cards.length - queue.length);
    setTyped("");
    if (correct) {
      Animated.sequence([
        Animated.timing(hit, {
          toValue: 1,
          duration: 90,
          useNativeDriver: native,
        }),
        Animated.spring(hit, {
          toValue: 0,
          friction: 4,
          useNativeDriver: native,
        }),
      ]).start();
      setQueue(queue.slice(1));
    } else {
      setHearts(hearts - 1);
      setMissed(card);
    }
  };

  const nextAfterMiss = () => {
    setQueue([...queue.slice(1), card]);
    setMissed(null);
  };

  const hp = queue.length / cards.length;

  return (
    <ScrollView
      contentContainerStyle={[styles.page, { paddingBottom: GAP + bottom }]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.hud}>
        <View style={styles.hearts}>
          {Array.from({ length: HEARTS }, (_, i) => (
            <MaterialCommunityIcons
              key={i}
              name={i < hearts ? "heart" : "heart-outline"}
              size={26}
              color={colors.wrong}
            />
          ))}
        </View>
        <Text style={styles.muted}>
          깜빡이 HP {queue.length}/{cards.length}
        </Text>
      </View>
      <ProgressBar ratio={hp} color={colors.wrong} />

      <Animated.View
        style={[
          styles.boss,
          {
            transform: [
              {
                scale: hit.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 0.8],
                }),
              },
              {
                rotate: hit.interpolate({
                  inputRange: [0, 1],
                  outputRange: ["0deg", "-12deg"],
                }),
              },
            ],
            opacity: hit.interpolate({
              inputRange: [0, 1],
              outputRange: [1, 0.5],
            }),
          },
        ]}
      >
        <BossMonster size={BOSS_SIZE} />
      </Animated.View>

      <View style={styles.card}>
        <Text style={styles.muted}>
          이 뜻의 영어를 써서 공격하세요 · {card.lapses}번 잊은 단어
        </Text>
        <Text style={styles.prompt}>{card.meaning}</Text>
      </View>

      {missed ? (
        <View style={styles.missBox}>
          <View style={styles.row}>
            <Text style={styles.answer}>{missed.term}</Text>
            <SpeakButton text={missed.term} />
          </View>
          <Text style={styles.muted}>
            하트 하나를 잃었어요. 이 단어는 뒤에 다시 나와요.
          </Text>
          <Button title="계속" onPress={nextAfterMiss} style={styles.wide} />
        </View>
      ) : (
        <>
          <TextInput
            style={styles.input}
            value={typed}
            onChangeText={setTyped}
            onSubmitEditing={() => typed.trim() && submit(typed)}
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            placeholder="영어로 쓰고 Enter"
            placeholderTextColor={colors.muted}
          />
          <Button
            title="공격"
            sfx={null}
            onPress={() => submit(typed)}
            disabled={!typed.trim()}
          />
          <Button
            title="모르겠어요"
            sfx={null}
            variant="plain"
            onPress={() => submit("")}
          />
        </>
      )}
    </ScrollView>
  );
}

// 승리: 단어마다 나만의 연상(소리·장면)을 적으면 메모에 남습니다. 직접 만든 연상이 오래 갑니다
function Victory({ cards }: { cards: CardRow[] }) {
  const { bottom } = useScreenFit();
  const db = useDb();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  useEffect(() => sound.finish(), []);

  const save = async () => {
    for (const card of cards) {
      const text = notes[card.id]?.trim();
      if (text) await addMnemonic(db, card, text);
    }
    setSaved(true);
  };

  return (
    <ScrollView
      contentContainerStyle={[styles.page, { paddingBottom: GAP + bottom }]}
      keyboardShouldPersistTaps="handled"
    >
      <MaterialCommunityIcons
        name="trophy"
        size={BOSS_SIZE}
        color={colors.gold}
        style={styles.boss}
      />
      <Text style={styles.big}>깜빡이를 물리쳤어요!</Text>
      <Text style={styles.muted}>
        단어마다 떠오르는 연상을 적어 두면 다음에 훨씬 잘 떠올라요. 예) lenient
        — "리니언트 → 늘 인정 많은 사람"
      </Text>
      {cards.map((card) => (
        <View key={card.id} style={styles.noteRow}>
          <Text style={styles.line}>
            {card.term} · {card.meaning}
          </Text>
          <TextInput
            style={styles.noteInput}
            value={notes[card.id] ?? ""}
            onChangeText={(t) => setNotes((n) => ({ ...n, [card.id]: t }))}
            placeholder="나만의 연상 (비워 둬도 돼요)"
            placeholderTextColor={colors.muted}
            editable={!saved}
          />
        </View>
      ))}
      {saved ? (
        <>
          <Text style={styles.line}>
            메모에 저장했어요. 복습할 때 답 아래에 보여요.
          </Text>
          <Button title="처음으로" onPress={() => router.dismissTo("/")} />
        </>
      ) : (
        <>
          <Button title="연상 저장" sfx="save" onPress={save} />
          <Button
            title="처음으로"
            variant="plain"
            onPress={() => router.dismissTo("/")}
          />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: 40 },
  center: {
    ...column,
    flex: 1,
    padding: 24,
    gap: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  page: { ...column, padding: GAP, gap: 14 },
  hud: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  // 하트 그림 안의 빈 폭만큼 당겨 아래 막대와 왼쪽 끝을 맞춥니다
  hearts: { flexDirection: "row", gap: 2, marginLeft: -2 },
  boss: { alignSelf: "center" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.box,
    padding: GAP,
    gap: 6,
    alignItems: "center",
  },
  prompt: {
    fontSize: 22,
    fontWeight: "700",
    color: colors.text,
    textAlign: "center",
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 2,
    borderRadius: radius.input,
    padding: 14,
    fontSize: 18,
    color: colors.text,
  },
  missBox: { gap: 10, alignItems: "center" },
  wide: { alignSelf: "stretch" },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  answer: { fontSize: 24, fontWeight: "800", color: colors.wrong },
  big: {
    fontSize: 26,
    fontWeight: "800",
    color: colors.text,
    textAlign: "center",
  },
  noteRow: { gap: 6 },
  noteInput: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.input,
    padding: 12,
    fontSize: 16,
    color: colors.text,
  },
  line: { fontSize: 16, color: colors.text },
  muted: { fontSize: 14, color: colors.muted, textAlign: "center" },
});
