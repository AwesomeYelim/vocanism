import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";

import { BrandIcon } from "@/components/brand-icon";
import { Button } from "@/components/button";
import { FlipCard } from "@/components/flip-card";
import { GoalBar } from "@/components/goal-bar";
import { HopScene } from "@/components/hop-scene";
import { Pop } from "@/components/pop";
import { Pressable } from "@/components/pressable";
import { ProgressBar } from "@/components/progress-bar";
import { RootChips } from "@/components/root-chip";
import { useScreenFit } from "@/components/screen-fit";
import { speak, SpeakButton } from "@/components/speak-button";
import { SpeechDiag } from "@/components/speech-diag";
import { StatTile } from "@/components/stat-tile";
import { colors, column, GAP, radius } from "@/components/theme";
import { Vocano } from "@/components/vocano";
import { VocanoScene } from "@/components/vocano-scene";
import { WordText } from "@/components/word-text";
import {
  getDailyGoal,
  listAllCards,
  recordAnswer,
  saveCard,
  todayStats,
  XP_PER_CORRECT,
  xpStats,
} from "@/db/repo";
import { useDb } from "@/db/shared-db";
import { type HopMove, itemOfDay, PAD_COLORS } from "@/game/hop";
import { sound } from "@/game/sound";
import { answerFeedback } from "@/review/feedback";
import { getSetting, removeSetting, setSetting } from "@/settings";
import { scheduleReminders } from "@/review/reminder";
import { loadRootIndex } from "@/review/roots";
import { type CardRow } from "@/db/repo";
import {
  buildQuestion,
  buildSession,
  countsForReview,
  harderType,
  isTypedCorrect,
  type Question,
  stepOf,
} from "@/review/session";

type Level = Awaited<ReturnType<typeof xpStats>>;
// due 가 null 이면 연습으로 푼 카드(복습 일정·XP 에 안 들어감)
type Result = {
  term: string;
  correct: boolean;
  due: string | null;
};

const HINTS: Record<Question["type"], string> = {
  choose_meaning: "뜻을 고르세요",
  listen_meaning: "듣고 뜻을 고르세요",
  choose_term: "영어 표현을 고르세요",
  cloze: "빈칸에 들어갈 표현을 고르세요",
  match: "영어와 뜻을 짝지어 보세요",
  type_term: "영어로 직접 써 보세요",
  listen_type: "듣고 영어로 써 보세요",
};
const LISTEN = new Set<Question["type"]>(["listen_meaning", "listen_type"]);
// 소리를 들을 수 없을 때(무음, 이어폰 없음, 소리가 안 나는 기기) 듣기 문제를 글자로 풉니다. 이 기기에 적어 둡니다
const NO_SOUND_KEY = "review:noSound";
const TYPED = new Set<Question["type"]>(["type_term", "listen_type"]);
// 듣기 문제를 글자로 풀 때의 안내 글
const TEXT_TYPE: Partial<Record<Question["type"], Question["type"]>> = {
  listen_meaning: "choose_meaning",
  listen_type: "type_term",
};
// 연달아 이만큼 맞힐 때마다 다음 문제를 한 칸 어렵게(최대 MAX_BOOST 칸). 틀리면 콤보와 함께 0
const BOOST_EVERY = 3;
const MAX_BOOST = 2;
// 이보다 긴 문제 글(긴 뜻)은 카드에 들어가게 작은 글씨로
const LONG_PROMPT = 20;
// 웹에서는 3D 건너기 장면이 화면을 채우고 문제·보기가 그 위에 뜹니다(components/hop-scene.web.tsx). 폰 앱은 아직 장면이 없습니다
const GAME = Platform.OS === "web";

// 한 판(최대 15문제, 레슨이면 그 레슨 10단어). 틀린 문제는 판 끝에 다시 나오고, 복습 일정에는 첫 답만 반영합니다.
// 답을 내면 카드가 뒤집혀 정답을 보여 주고, 연속으로 맞히면 콤보가 쌓입니다.
// 답을 낸 뒤에는 어근 칩으로 같은 어근의 내 단어를 이어 봅니다.
// 웹: 문제 하나가 강 한 줄입니다. 고르기 문제는 보기와 같은 색 발판으로, 쓰기·짝 맞추기는 다리로 건넙니다.
// 맞히면 "다음" 없이 바로 건너가고(방금 맞힌 단어의 어근 칩은 다음 문제 아래에 남음), 틀리면 물에 빠져 정답을 보여 줍니다
export default function Review() {
  const db = useDb();
  const { bottom } = useScreenFit();
  const { deck, lesson } = useLocalSearchParams<{
    deck?: string;
    lesson?: string;
  }>();
  // 주소에 단어장만 있고 레슨 번호가 없으면 첫 레슨
  const lessonIndex = Number(lesson ?? 0);
  const [queue, setQueue] = useState<Question[] | null>(null);
  const [pos, setPos] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [rootIndex, setRootIndex] = useState<Awaited<
    ReturnType<typeof loadRootIndex>
  > | null>(null);
  const [myCards, setMyCards] = useState<CardRow[]>([]);
  const [typed, setTyped] = useState("");
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [results, setResults] = useState<Result[]>([]);
  const [levels, setLevels] = useState<{ before: Level; after?: Level } | null>(
    null,
  );
  const answered = useRef(new Set<string>());
  const moving = useRef(false);
  // 3D 장면에 시키는 뛰기, 오늘의 보카노가 한 소품, 방금 맞힌 단어(어근 칩을 다음 문제 아래에 남김)
  const [move, setMove] = useState<HopMove | null>(null);
  const moveId = useRef(0);
  // 마지막 답의 기록이 끝난 뒤에 판 끝 숫자(XP·레벨)를 읽습니다
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const [item] = useState(itemOfDay);
  const [lastCorrect, setLastCorrect] = useState<CardRow | null>(null);
  const shownAt = useRef(Date.now());
  // 3D 장면을 못 그렸으면(WebGL 없음, 캐릭터 모델을 못 받음) 폰 앱과 같은 장면 없는 화면으로 이어 갑니다
  const [sceneFailed, setSceneFailed] = useState(false);
  const game = GAME && !sceneFailed;

  useEffect(() => {
    buildSession(
      db,
      deck ? { deckId: deck, index: lessonIndex } : undefined,
    ).then(setQueue);
    xpStats(db).then((before) => setLevels({ before }));
  }, [db, deck, lessonIndex]);

  // 어근 사전을 못 받으면(오프라인 등) 어근 칩만 안 보입니다
  useEffect(() => {
    loadRootIndex()
      .then(setRootIndex)
      .catch(() => undefined);
    listAllCards(db).then(setMyCards);
  }, [db]);

  const [noSound, setNoSound] = useState(
    () => getSetting(NO_SOUND_KEY) === "1",
  );
  const current = queue?.[pos];
  useEffect(() => {
    shownAt.current = Date.now();
    // 듣기 문제는 나오자마자 읽어 줍니다
    if (current && LISTEN.has(current.type) && !noSound)
      speak(current.card.term, true).catch(() => undefined);
    // noSound 를 바꾼 순간에는 다시 읽지 않습니다(누른 단추가 읽어 줌)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  const finished = !!queue && queue.length > 0 && pos >= queue.length;
  const [todayXp, setTodayXp] = useState<number | null>(null);
  useEffect(() => {
    if (!finished) return;
    sound.finish();
    saving.current.then(() => {
      xpStats(db).then((after) => setLevels((l) => l && { ...l, after }));
      todayStats(db).then((t) => setTodayXp(t.correct * XP_PER_CORRECT));
      // 이 화면에서 앱을 닫아도 다음 알림이 방금 한 복습을 반영하게 알림 문구를 다시 잡습니다
      scheduleReminders(db).catch(() => undefined);
    });
  }, [finished, db]);

  // 레슨이면 머리 제목을 레슨 번호로
  const header = deck ? (
    <Stack.Screen options={{ title: `레슨 ${lessonIndex + 1}` }} />
  ) : null;

  if (!queue) return <ActivityIndicator style={styles.loading} />;

  if (!queue.length)
    return (
      <View style={styles.center}>
        <View style={styles.middle}>
          <Vocano size={150} />
        </View>
        <Text style={styles.big}>오늘 할 단어가 없어요</Text>
        <Text style={[styles.muted, styles.middle]}>
          새 단어를 넣거나 내일 다시 와 주세요.
        </Text>
        <Button title="처음으로" onPress={() => router.back()} />
      </View>
    );

  if (finished)
    return (
      <>
        {header}
        <Finished
          results={results}
          bestCombo={bestCombo}
          before={levels?.before}
          after={levels?.after}
          todayXp={todayXp}
        />
      </>
    );

  const q = queue[pos];
  const result =
    chosen === null || q.type === "match"
      ? null
      : correctOf(q, chosen)
      ? "correct"
      : "wrong";

  // hop: 캐릭터가 발판으로 뛰는 답(짝 맞추기의 짝 하나하나는 뛰지 않음)
  const score = (correct: boolean, hop = true) => {
    const nextCombo = correct ? combo + 1 : 0;
    if (game) sound.answer(correct, nextCombo, hop);
    else answerFeedback(correct, nextCombo);
    setCombo((c) => (correct ? c + 1 : 0));
    setBestCombo((b) => Math.max(b, nextCombo));
  };

  // 카드마다 첫 답만 복습 일정에 넣습니다
  const record = (card: CardRow, correct: boolean) => {
    if (answered.current.has(card.id)) return;
    answered.current.add(card.id);
    if (!countsForReview(card)) {
      setResults((r) => [...r, { term: card.term, correct, due: null }]);
      return;
    }
    saving.current = recordAnswer(db, card, {
      exerciseType: q.type,
      correct,
      durationMs: Date.now() - shownAt.current,
    }).then((next) =>
      setResults((r) => [...r, { term: card.term, correct, due: next.due }]),
    );
  };

  const answer = (given: string) => {
    if (chosen !== null) return;
    setChosen(given);
    const correct = correctOf(q, given);
    score(correct);
    record(q.card, correct);
    if (game) {
      const typedIn = TYPED.has(q.type);
      setMove({
        id: ++moveId.current,
        pad: typedIn ? 0 : Math.max(0, q.options.indexOf(given)),
        correct,
        answerPad: typedIn ? (correct ? 0 : -1) : q.options.indexOf(q.answer),
      });
      setLastCorrect(correct ? q.card : null);
    }
    // 틀리면 같은 문제를 판 끝에 다시 넣어 맞힐 때까지 봅니다
    // 다시 낼 때는 콤보 배지를 떼어 둡니다
    if (!correct) setQueue([...queue, { ...q, boosted: undefined }]);
  };

  // 콤보가 쌓였으면 다음 문제를 더 어려운 종류로 바꿉니다. 다시 나온 문제와 짝 맞추기는 그대로
  const next = async () => {
    if (moving.current) return;
    moving.current = true;
    const boost = Math.min(MAX_BOOST, Math.floor(combo / BOOST_EVERY));
    const upcoming = queue[pos + 1];
    if (
      boost > 0 &&
      upcoming &&
      upcoming.type !== "match" &&
      !answered.current.has(upcoming.card.id)
    ) {
      const type = harderType(upcoming.card, upcoming.type, boost);
      if (type) {
        const harder = await buildQuestion(db, upcoming.card, type);
        setQueue(
          (list) =>
            list &&
            list.map((item, i) =>
              i === pos + 1
                ? { ...harder, boosted: stepOf(type) - stepOf(upcoming.type) }
                : item,
            ),
        );
      }
    }
    setChosen(null);
    setTyped("");
    setMove(null);
    setPos(pos + 1);
    moving.current = false;
  };

  const choice = q.type !== "match" && !TYPED.has(q.type);
  // 웹에서는 틀렸을 때만 정답·메모·"다음"을 보여 줍니다(맞히면 캐릭터가 건너가며 바로 다음 문제)
  const showFeedback = game ? result === "wrong" : chosen !== null;
  const saveRoot = async (term: string, meaning: string) => {
    await saveCard(db, {
      term,
      meaning,
      note: null,
      needsCheck: false,
      raw: `${term} ${meaning}`,
    });
    setMyCards(await listAllCards(db));
  };

  const isMatch = q.type === "match";
  // 지금 문제를 소리로 내는지
  const listening = LISTEN.has(q.type) && !noSound;
  const isTyped = TYPED.has(q.type);
  const topPart = (
    <>
      <View style={styles.top}>
        <ProgressBar
          ratio={pos / queue.length}
          color={colors.correct}
          style={styles.flex}
        />
        {combo >= 2 && (
          <Pop key={combo} style={styles.combo}>
            <BrandIcon
              name="spark"
              size={18}
              color={colors.streak}
              accent={colors.cream}
            />
            <Text style={styles.comboText}>{combo} 콤보</Text>
          </Pop>
        )}
      </View>
      {/* 콤보로 문제가 어려워졌을 때 카드 위에 튀어나오는 표시 */}
      {!!q.boosted && (
        <Pop key={pos} style={styles.boost}>
          <MaterialCommunityIcons name="trending-up" size={18} color="#fff" />
          <Text style={styles.boostText}>
            콤보 보너스 · 난이도 +{q.boosted}
          </Text>
        </Pop>
      )}
      {/* 방금 맞힌 단어의 어근 칩(맞히면 바로 넘어가므로 다음 문제 위에 남깁니다) */}
      {game && chosen === null && lastCorrect && (
        <RootChips
          key={lastCorrect.id}
          card={lastCorrect}
          index={rootIndex}
          myCards={myCards}
          onSave={saveRoot}
        />
      )}
    </>
  );
  const matchPart = (
    <MatchBoard
      key={pos}
      question={q}
      onHit={(card) => {
        score(true, false);
        record(card, true);
      }}
      onMiss={(card) => {
        score(false, false);
        record(card, false);
      }}
      onDone={() => {
        setChosen("");
        if (game)
          setMove({
            id: ++moveId.current,
            pad: 0,
            correct: true,
            answerPad: 0,
          });
      }}
    />
  );
  const cardPart = (
    // 문제마다 새 카드로(앞 카드가 뒤집힌 채 돌아오는 동안 다음 문제의 정답이 비치지 않게)
    <FlipCard
      key={pos}
      result={result}
      front={
        <>
          <Text style={styles.hint}>
            {HINTS[listening ? q.type : TEXT_TYPE[q.type] ?? q.type]}
          </Text>
          {listening ? (
            <>
              <SpeakButton text={q.card.term} size={40} label="다시 듣기" />
              <Pressable
                sfx="flip"
                hitSlop={8}
                onPress={() => {
                  setSetting(NO_SOUND_KEY, "1");
                  setNoSound(true);
                }}
              >
                <Text style={styles.soundSwitch}>
                  소리가 안 나요 · 글자로 풀기
                </Text>
              </Pressable>
            </>
          ) : LISTEN.has(q.type) ? (
            <>
              {/* 듣고 쓰기는 영어를 보여 주면 답이라 뜻을 보여 줍니다 */}
              <Text style={styles.prompt}>
                {q.type === "listen_type" ? q.card.meaning : q.card.term}
              </Text>
              <Pressable
                sfx={null}
                hitSlop={8}
                onPress={() => {
                  removeSetting(NO_SOUND_KEY);
                  setNoSound(false);
                  speak(q.card.term).catch(() => undefined);
                }}
              >
                <Text style={styles.soundSwitch}>듣기 문제로 풀기</Text>
              </Pressable>
            </>
          ) : (
            <Text
              style={[
                styles.prompt,
                (q.type === "cloze" || q.prompt.length > LONG_PROMPT) &&
                  styles.sentence,
              ]}
            >
              {q.prompt}
            </Text>
          )}
          {/* 뜻 고르기는 문제가 영어라 바로 들을 수 있고, 나머지는 답을 낸 뒤 뒷면에서 */}
          {q.type === "choose_meaning" && <SpeakButton text={q.card.term} />}
        </>
      }
      back={
        <>
          {result === "correct" ? (
            <View style={styles.row}>
              <MaterialCommunityIcons
                name="check-circle"
                size={22}
                color={colors.correct}
              />
              <Text style={[styles.verdict, styles.verdictCorrect]}>
                {combo >= 2 ? `${combo}번 연속 정답!` : "맞았어요!"}
              </Text>
            </View>
          ) : (
            <View style={styles.row}>
              <MaterialCommunityIcons
                name="refresh-circle"
                size={22}
                color={colors.wrong}
              />
              <Text style={[styles.verdict, styles.verdictWrong]}>
                괜찮아요, 뒤에 다시 나와요
              </Text>
            </View>
          )}
          <View style={styles.row}>
            <Text style={styles.prompt}>{q.card.term}</Text>
            <SpeakButton text={q.card.term} />
          </View>
          <Text style={styles.line}>{q.card.meaning}</Text>
        </>
      }
    />
  );
  // 듣기 문제의 발음 진단 글(잠시 넣음, speech-diag.tsx). 카드 크기를 바꾸지 않게 카드 밖에 따로 두고,
  // 웹에서는 쓰는 칸과 단추를 밀어내지 않게 그 아래에 둡니다. 펼친 글은 문제가 바뀌면 다시 접힙니다
  // (key 가 옆에 놓인 카드의 key 와 같으면 앞 카드가 안 지워지고 남으므로 다르게 적습니다)
  const diagPart = listening && <SpeechDiag key={`diag${pos}`} />;
  const typedPart = (
    <View style={styles.options}>
      <TextInput
        style={[styles.input, result && styles[result]]}
        value={chosen ?? typed}
        onChangeText={setTyped}
        onSubmitEditing={() => typed.trim() && answer(typed)}
        editable={chosen === null}
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        placeholder="영어로 쓰고 Enter"
        placeholderTextColor={colors.muted}
      />
      {chosen === null && (
        <>
          <Button
            title="확인"
            sfx={null}
            onPress={() => answer(typed)}
            disabled={!typed.trim()}
          />
          <Button
            title="모르겠어요"
            sfx={null}
            variant="plain"
            onPress={() => answer("")}
          />
        </>
      )}
    </View>
  );
  const optionsPart = (
    <View style={game ? styles.padOptions : styles.options}>
      {q.options.map((option, pad) => {
        const isAnswer = option === q.answer;
        const picked = option === chosen;
        return (
          <Pressable
            key={option}
            sfx={null}
            onPress={() => answer(option)}
            style={({ pressed }) => [
              styles.option,
              game && styles.padOption,
              game && { borderColor: PAD_COLORS[pad] },
              pressed && styles.pressed,
              chosen !== null && isAnswer && styles.correct,
              picked && !isAnswer && styles.wrong,
            ]}
          >
            {game && (
              <View
                style={[styles.dot, { backgroundColor: PAD_COLORS[pad] }]}
              />
            )}
            <Text style={[styles.optionText, game && styles.padText]}>
              {option}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
  const feedbackPart = showFeedback && (
    <View style={[styles.feedback, game && styles.panel]}>
      {q.type !== "match" && q.card.note && (
        <WordText text={q.card.note} style={styles.muted} />
      )}
      {q.type !== "match" && (
        <RootChips
          key={pos}
          card={q.card}
          index={rootIndex}
          myCards={myCards}
          onSave={saveRoot}
        />
      )}
      <Button title="다음" onPress={next} />
    </View>
  );

  // 폰 앱(웹에서 3D 를 못 그렸을 때도): 3D 없이 위에서 아래로 한 줄
  if (!game)
    return (
      <View style={styles.screen}>
        {header}
        <ScrollView
          contentContainerStyle={[styles.page, { paddingBottom: GAP + bottom }]}
          keyboardShouldPersistTaps="handled"
        >
          {topPart}
          {isMatch ? matchPart : cardPart}
          {diagPart}
          {isMatch ? null : isTyped ? typedPart : optionsPart}
          {feedbackPart}
        </ScrollView>
      </View>
    );

  // 웹: 3D 장면이 화면을 채우고, 문제는 위에, 보기는 아래에 띄웁니다.
  // 쓰기 문제의 입력 칸은 키보드에 가리지 않게 위쪽 문제 아래에 둡니다
  return (
    <View style={styles.screen}>
      {header}
      <View style={StyleSheet.absoluteFill}>
        <HopScene
          item={item}
          lane={pos}
          padCounts={queue.map((item) =>
            item.type === "match" || TYPED.has(item.type)
              ? 1
              : item.options.length,
          )}
          move={move}
          onArrive={next}
          onPickPad={(pad) => choice && answer(q.options[pad])}
          onFail={() => setSceneFailed(true)}
        />
      </View>
      <View style={styles.stage} pointerEvents="box-none">
        <View style={styles.float}>
          {topPart}
          {!isMatch && cardPart}
          {isTyped && typedPart}
          {diagPart}
        </View>
        <ScrollView
          style={styles.dock}
          contentContainerStyle={[
            styles.dockPage,
            { paddingBottom: 12 + bottom },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {isMatch ? (
            <View style={styles.panel}>{matchPart}</View>
          ) : (
            !isTyped && optionsPart
          )}
          {feedbackPart}
        </ScrollView>
      </View>
    </View>
  );
}

const correctOf = (q: Question, given: string) =>
  TYPED.has(q.type) ? isTypedCorrect(given, q.answer) : given === q.answer;

// 짝 맞추기: 왼쪽 영어 하나를 고른 뒤 오른쪽 뜻을 누릅니다.
// 복습 일정에는 카드마다 첫 답만 들어가므로, 틀린 짝을 먼저 고른 영어는 나중에 맞혀도 틀린 것으로 남습니다
function MatchBoard({
  question,
  onHit,
  onMiss,
  onDone,
}: {
  question: Question;
  onHit: (card: CardRow) => void;
  onMiss: (card: CardRow) => void;
  onDone: () => void;
}) {
  const cards = question.cards ?? [];
  const [picked, setPicked] = useState<CardRow | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const [flash, setFlash] = useState<string | null>(null);

  const chooseMeaning = (meaning: string) => {
    if (!picked) return;
    if (picked.meaning !== meaning) {
      setFlash(meaning);
      setTimeout(() => setFlash(null), 400);
      onMiss(picked);
      return;
    }
    speak(picked.term).catch(() => undefined);
    onHit(picked);
    const next = [...matched, picked.id];
    setMatched(next);
    setPicked(null);
    if (next.length === cards.length) onDone();
  };

  const isDone = (meaning: string) =>
    cards.some((c) => c.meaning === meaning && matched.includes(c.id));

  return (
    <View style={styles.options}>
      <Text style={styles.hint}>{HINTS.match}</Text>
      <View style={styles.matchRow}>
        <View style={styles.matchColumn}>
          {cards.map((card) => (
            <Pressable
              key={card.id}
              disabled={matched.includes(card.id)}
              onPress={() => setPicked(card)}
              style={({ pressed }) => [
                styles.option,
                pressed && styles.pressed,
                picked?.id === card.id && styles.picked,
                matched.includes(card.id) && styles.correct,
              ]}
            >
              <Text style={styles.optionText}>{card.term}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.matchColumn}>
          {question.options.map((meaning) => (
            <Pressable
              key={meaning}
              sfx={null}
              disabled={isDone(meaning)}
              onPress={() => chooseMeaning(meaning)}
              style={({ pressed }) => [
                styles.option,
                pressed && styles.pressed,
                isDone(meaning) && styles.correct,
                flash === meaning && styles.wrong,
              ]}
            >
              <Text style={styles.optionText}>{meaning}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

// 판 끝에 보카노가 건네는 한마디
function cheer(correct: number, total: number) {
  if (correct === total) return "하나도 안 틀렸어요!\n정말 대단해요!";
  if (correct * 2 >= total)
    return `${correct}개를 한 번에\n맞혔어요. 잘했어요!`;
  return "어려운 단어였네요.\n다시 보면 기억나요!";
}

// 판 끝: 축하 장면, 얻은 XP·레벨 진행, 하루 목표, 최고 콤보, 단어마다 다음 복습까지 며칠 늘었는지.
// "처음으로"는 단어가 많아도 바로 누를 수 있게 화면 아래에 붙여 둡니다
function Finished({
  results,
  bestCombo,
  before,
  after,
  todayXp,
}: {
  results: Result[];
  bestCombo: number;
  before?: Level;
  after?: Level;
  todayXp: number | null;
}) {
  const { bottom } = useScreenFit();
  const correct = results.filter((r) => r.correct).length;
  const earned = results.filter((r) => r.correct && r.due).length;
  const levelUp = before && after && after.level > before.level;
  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.page}>
        <View style={styles.party}>
          {/* 마지막 답의 기록이 끝난 뒤(after)에 맞힌 수를 말합니다 */}
          <VocanoScene
            party
            message={after ? cheer(correct, results.length) : null}
          />
        </View>
        <Text style={styles.big}>
          {levelUp ? `레벨 ${after.level} 달성!` : "한 판 끝!"}
        </Text>
        <View style={styles.statsRow}>
          <StatTile
            icon="star"
            value={`+${earned * XP_PER_CORRECT}`}
            label="XP"
          />
          <StatTile
            icon="check"
            value={`${correct}/${results.length}`}
            label="한 번에 맞힘"
          />
          <StatTile icon="spark" value={`${bestCombo}`} label="최고 콤보" />
        </View>
        {after && (
          <View style={styles.levelBox}>
            <Text style={styles.line}>
              레벨 {after.level} · 다음 레벨까지 {after.toNext} XP
            </Text>
            <ProgressBar ratio={after.progress} color={colors.accent} />
          </View>
        )}
        {todayXp !== null && <GoalBar xp={todayXp} goal={getDailyGoal()} />}
        <View style={styles.resultBox}>
          <Text style={styles.section}>다음 복습</Text>
          {[...results]
            .sort((a, b) => (b.due ?? "").localeCompare(a.due ?? ""))
            .map((r, i) => (
              <View key={`${r.term}-${i}`} style={styles.resultRow}>
                <MaterialCommunityIcons
                  name={r.correct ? "check-bold" : "close-thick"}
                  size={18}
                  color={r.correct ? colors.correct : colors.wrong}
                />
                <Text style={[styles.line, styles.flex]}>{r.term}</Text>
                <Text style={styles.up}>
                  {r.due ? untilText(r.due) : "연습"}
                </Text>
              </View>
            ))}
        </View>
        {/* 핸드벨 녹음이 CC BY 라 출처를 적습니다 */}
        {GAME && (
          <Text style={styles.credit}>
            효과음: InspectorJ (freesound.org) CC BY 4.0, Kenney·ezwa CC0
          </Text>
        )}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: 12 + bottom }]}>
        <Button title="처음으로" onPress={() => router.back()} style={column} />
      </View>
    </View>
  );
}

// 다음 복습까지: "10분 뒤", "5시간 뒤", "3일 뒤"
const untilText = (due: string) => {
  const minutes = Math.max(
    1,
    Math.round((Date.parse(due) - Date.now()) / 60000),
  );
  if (minutes < 60) return `${minutes}분 뒤`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}시간 뒤`;
  return `${Math.round(minutes / (60 * 24))}일 뒤`;
};

const styles = StyleSheet.create({
  credit: { fontSize: 11, color: colors.muted, textAlign: "center" },
  screen: { flex: 1 },
  stage: {
    flex: 1,
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    justifyContent: "space-between",
  },
  float: { paddingHorizontal: GAP, paddingVertical: 12, gap: 8 },
  dock: { flexGrow: 0, maxHeight: "55%" },
  dockPage: { paddingHorizontal: GAP, paddingVertical: 12, gap: 8 },
  panel: {
    backgroundColor: "rgba(255,255,255,0.94)",
    borderRadius: radius.item,
    padding: 12,
  },
  padOptions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  padOption: {
    flexGrow: 1,
    flexBasis: "46%",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  padText: { flex: 1 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  loading: { marginTop: 40 },
  center: {
    ...column,
    flex: 1,
    padding: 24,
    gap: 12,
    justifyContent: "center",
  },
  middle: { alignSelf: "center" },
  page: { ...column, padding: GAP, gap: 14 },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  // 3D 장면 위에서도 읽히게 흰 배지로
  combo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  comboText: { fontSize: 15, fontWeight: "800", color: colors.streak },
  boost: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: colors.streak,
  },
  boostText: { fontSize: 14, fontWeight: "800", color: "#fff" },
  hint: { color: colors.muted, fontSize: 15 },
  soundSwitch: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.primary,
    textDecorationLine: "underline",
  },
  verdict: { fontSize: 17, fontWeight: "800" },
  verdictCorrect: { color: colors.correctText },
  verdictWrong: { color: colors.wrongText },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  prompt: {
    flexShrink: 1,
    fontSize: 26,
    fontWeight: "700",
    color: colors.text,
    textAlign: "center",
  },
  options: { gap: 10 },
  sentence: { fontSize: 20, fontWeight: "600", lineHeight: 30 },
  matchRow: { flexDirection: "row", gap: 10 },
  matchColumn: { flex: 1, gap: 10 },
  picked: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  // 첫 화면의 단어장 칸처럼 아래 테두리가 두꺼운 도톰한 칸이고, 누르면 그만큼 내려앉습니다
  option: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderRadius: radius.item,
    minHeight: 56,
    padding: 12,
    justifyContent: "center",
  },
  pressed: {
    borderBottomWidth: 2,
    marginBottom: 3,
    transform: [{ translateY: 3 }],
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
  correct: { backgroundColor: colors.correctSoft, borderColor: colors.correct },
  wrong: { backgroundColor: colors.wrongSoft, borderColor: colors.wrong },
  optionText: { fontSize: 16, fontWeight: "600", color: colors.text },
  feedback: { gap: 10 },
  big: {
    fontSize: 28,
    fontWeight: "800",
    color: colors.text,
    textAlign: "center",
  },
  party: {
    borderRadius: radius.box,
    borderWidth: 2,
    borderColor: colors.border,
    overflow: "hidden",
  },
  statsRow: { flexDirection: "row", gap: 8 },
  levelBox: { gap: 6 },
  resultBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.box,
    borderWidth: 2,
    borderColor: colors.border,
    padding: GAP,
    gap: 10,
  },
  footer: {
    paddingHorizontal: GAP,
    paddingTop: 12,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  section: { fontSize: 17, fontWeight: "700", color: colors.text },
  resultRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  flex: { flex: 1 },
  up: { fontSize: 14, fontWeight: "700", color: colors.correct },
  line: { fontSize: 16, color: colors.text },
  muted: { fontSize: 14, color: colors.muted },
});
