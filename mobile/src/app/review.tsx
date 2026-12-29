import { router, useLocalSearchParams } from "expo-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MaterialCommunityIcons } from "@expo/vector-icons";

import { BrandIcon } from "@/components/brand-icon";
import { Button } from "@/components/button";
import { FlipCard } from "@/components/flip-card";
import { Footer } from "@/components/footer";
import { HopScene } from "@/components/hop-scene";
import { Pop } from "@/components/pop";
import { Pressable } from "@/components/pressable";
import { ProgressBar } from "@/components/progress-bar";
import { RootChips } from "@/components/root-chip";
import { useScreenFit } from "@/components/screen-fit";
import { SpeakButton } from "@/components/speak-button";
import { StatTile } from "@/components/stat-tile";
import { colors, column, GAP, radius } from "@/components/theme";
import { Vocano } from "@/components/vocano";
import { VocanoScene } from "@/components/vocano-scene";
import { WordRow } from "@/components/word-row";
import { WordText } from "@/components/word-text";
import {
  listAllCards,
  recordAnswer,
  saveCard,
  XP_PER_CORRECT,
  xpStats,
} from "@/db/repo";
import { useDb } from "@/db/shared-db";
import { type HopMove, itemOfDay, PAD_COLORS } from "@/game/hop";
import { sound } from "@/game/sound";
import { preload, say } from "@/game/speech";
import { answerFeedback } from "@/review/feedback";
import { scheduleReminders } from "@/review/reminder";
import { loadRootIndex, rootsOf } from "@/review/roots";
import { type CardRow } from "@/db/repo";
import {
  buildQuestion,
  buildSession,
  countsForReview,
  harderType,
  isTypedCorrect,
  type Question,
  sessionCards,
} from "@/review/session";
import { syncNow } from "@/sync/sync";

type Level = Awaited<ReturnType<typeof xpStats>>;
// counted 가 false 면 연습으로 푼 카드(복습 일정·XP 에 안 들어감)
type Result = { card: CardRow; correct: boolean; counted: boolean };

const HINTS: Record<Question["type"], string> = {
  choose_meaning: "뜻을 고르세요",
  listen_meaning: "듣고 뜻을 고르세요",
  choose_term: "영어 표현을 고르세요",
  cloze: "빈칸에 들어갈 표현을 고르세요",
  match: "영어와 뜻을 짝지어 보세요",
  learn: "새 단어예요. 먼저 읽어 보세요",
  type_term: "영어로 직접 써 보세요",
  listen_type: "듣고 영어로 써 보세요",
};
const LISTEN = new Set<Question["type"]>(["listen_meaning", "listen_type"]);
const TYPED = new Set<Question["type"]>(["type_term", "listen_type"]);
// 발판 대신 다리로 건너는 것
const BRIDGE = new Set<Question["type"]>([...TYPED, "match", "learn"]);
// 연달아 이만큼 맞힐 때마다 다음 문제를 한 칸 어렵게(최대 MAX_BOOST 칸). 틀리면 콤보와 함께 0
const BOOST_EVERY = 3;
const MAX_BOOST = 2;
// 이보다 긴 문제 글(긴 뜻)은 카드에 들어가게 작은 글씨로
const LONG_PROMPT = 20;
// 뜻을 문단으로 적은 단어의 보기가 캐릭터를 가리지 않게 자르는 줄 수. 온전한 뜻은 답을 낸 뒤 카드 뒷면에 나옵니다
const OPTION_LINES = 3;
// 웹에서는 3D 건너기 장면이 화면을 채우고 문제·보기가 그 위에 뜹니다(components/hop-scene.web.tsx). 폰 앱은 아직 장면이 없습니다
const GAME = Platform.OS === "web";

// 한 판(최대 15문제, 레슨이면 그 레슨 10단어). 처음 보는 단어는 다섯 개씩 뜻을 먼저 보여 주고 묻습니다. 틀린 문제는 판 끝에 다시 나오고, 복습 일정에는 첫 답만 반영합니다.
// 화면에는 지금 풀 문제 하나와, 위에 나가기·남은 양만 둡니다. 연속으로 맞히면 콤보가 쌓이고 다음 문제가 어려워집니다.
// 답을 내면 카드가 뒤집혀 정답을 보여 줍니다. 틀린 단어는 그 자리에서, 나머지는 판 끝에서 어근 칩으로 이어 봅니다.
// 웹: 문제 하나가 강 한 줄입니다. 고르기 문제는 보기와 같은 색 발판으로, 쓰기·짝 맞추기는 다리로 건넙니다.
// 맞히면 "다음" 없이 바로 건너가고, 틀리면 물에 빠져 정답을 보여 줍니다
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
  // 3D 장면에 시키는 뛰기, 오늘의 보카노가 한 소품
  const [move, setMove] = useState<HopMove | null>(null);
  const moveId = useRef(0);
  // 마지막 답의 기록이 끝난 뒤에 판 끝 숫자(XP·레벨)를 읽습니다
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const [item] = useState(itemOfDay);
  const shownAt = useRef(Date.now());
  // 3D 장면을 못 그렸으면(WebGL 없음, 캐릭터 모델을 못 받음) 폰 앱과 같은 장면 없는 화면으로 이어 갑니다
  const [sceneFailed, setSceneFailed] = useState(false);
  const game = GAME && !sceneFailed;

  useEffect(() => {
    sessionCards(db, deck ? { deckId: deck, index: lessonIndex } : undefined)
      .then((cards) => buildSession(db, cards))
      .then((questions) => {
        // 나오자마자 읽어 줄 듣기 문제의 발음부터 받습니다
        const [listen, rest] = [true, false].map((first) =>
          questions.filter((q) => LISTEN.has(q.type) === first),
        );
        preload([...listen, ...rest].map((q) => q.card.term));
        setQueue(questions);
      });
    xpStats(db).then((before) => setLevels({ before }));
  }, [db, deck, lessonIndex]);

  // 어근 사전을 못 받으면(오프라인 등) 어근 칩만 안 보입니다
  useEffect(() => {
    loadRootIndex()
      .then(setRootIndex)
      .catch(() => undefined);
    listAllCards(db).then(setMyCards);
  }, [db]);

  const current = queue?.[pos];
  useEffect(() => {
    shownAt.current = Date.now();
    // 듣기 문제는 나오자마자 읽어 줍니다
    if (current && LISTEN.has(current.type)) say(current.card.term);
    // 마지막 문제를 틀리면 같은 문제가 바로 뒤에 다시 나오므로 순서(pos)도 봅니다
  }, [current, pos]);

  const finished = !!queue && queue.length > 0 && pos >= queue.length;
  useEffect(() => {
    if (!finished) return;
    sound.finish();
    saving.current.then(() => {
      xpStats(db).then((after) => setLevels((l) => l && { ...l, after }));
      // 이 화면에서 앱을 닫아도 다음 알림과 다른 기기가 방금 한 복습을 알게 합니다
      scheduleReminders(db).catch(() => undefined);
      syncNow(db).catch(() => undefined);
    });
  }, [finished, db]);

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

  if (!queue)
    return (
      <View style={styles.screen}>
        <LessonBar ratio={0} combo={0} />
        <ActivityIndicator style={styles.loading} />
      </View>
    );

  if (!queue.length)
    return (
      <View style={styles.center}>
        <View style={styles.middle}>
          <Vocano size={150} />
        </View>
        <Text style={styles.big}>지금 복습할 단어가 없어요</Text>
        <Button title="계속" onPress={() => router.back()} />
      </View>
    );

  if (finished)
    return (
      <Finished
        results={results}
        bestCombo={bestCombo}
        before={levels?.before}
        after={levels?.after}
        rootsPart={(card) => (
          <RootChips
            card={card}
            index={rootIndex}
            myCards={myCards}
            onSave={saveRoot}
          />
        )}
        hasRoots={(card) =>
          !!rootIndex && rootsOf(rootIndex, card.term).length > 0
        }
      />
    );

  const q = queue[pos];
  const result =
    chosen === null || q.type === "match" || q.type === "learn"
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

  // 다리를 건너 다음 문제로
  const cross = () =>
    setMove({ id: ++moveId.current, pad: 0, correct: true, answerPad: 0 });

  // 카드마다 첫 답만 복습 일정에 넣습니다
  const record = (card: CardRow, correct: boolean) => {
    if (answered.current.has(card.id)) return;
    answered.current.add(card.id);
    if (!countsForReview(card)) {
      setResults((r) => [...r, { card, correct, counted: false }]);
      return;
    }
    saving.current = recordAnswer(db, card, {
      exerciseType: q.type,
      correct,
      durationMs: Date.now() - shownAt.current,
    }).then(() => setResults((r) => [...r, { card, correct, counted: true }]));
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
    }
    // 틀리면 같은 문제를 판 끝에 다시 넣어 맞힐 때까지 봅니다
    if (!correct) setQueue([...queue, q]);
  };

  // 콤보가 쌓였으면 다음 문제를 더 어려운 종류로 바꿉니다. 다시 나온 문제는 그대로
  const next = async () => {
    if (moving.current) return;
    moving.current = true;
    const boost = Math.min(MAX_BOOST, Math.floor(combo / BOOST_EVERY));
    const upcoming = queue[pos + 1];
    if (boost > 0 && upcoming && !answered.current.has(upcoming.card.id)) {
      const type = harderType(upcoming.card, upcoming.type, boost);
      if (type) {
        const harder = await buildQuestion(db, upcoming.card, type);
        setQueue(
          (list) =>
            list && list.map((item, i) => (i === pos + 1 ? harder : item)),
        );
      }
    }
    setChosen(null);
    setTyped("");
    setMove(null);
    setPos(pos + 1);
    moving.current = false;
  };

  const choice = !BRIDGE.has(q.type);
  // 웹에서는 틀렸을 때만 정답·메모·"다음"을 보여 줍니다(맞히면 캐릭터가 건너가며 바로 다음 문제)
  const showFeedback = game ? result === "wrong" : chosen !== null;
  const isMatch = q.type === "match";
  const isLearn = q.type === "learn";
  const isTyped = TYPED.has(q.type);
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
        if (game) cross();
      }}
    />
  );
  const learnPart = (
    <NewWords
      cards={q.cards ?? []}
      onDone={() => {
        if (chosen !== null) return;
        setChosen("");
        if (game) cross();
        else next();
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
          <Text style={styles.hint}>{HINTS[q.type]}</Text>
          {LISTEN.has(q.type) ? (
            <SpeakButton text={q.card.term} size={40} label="다시 듣기" />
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
        placeholder="영어로 쓰세요"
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
            <Text
              style={[styles.optionText, game && styles.padText]}
              numberOfLines={OPTION_LINES}
            >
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
        <LessonBar ratio={pos / queue.length} combo={combo} />
        <ScrollView
          contentContainerStyle={[styles.page, { paddingBottom: GAP + bottom }]}
          keyboardShouldPersistTaps="handled"
        >
          {isLearn ? learnPart : isMatch ? matchPart : cardPart}
          {isTyped ? typedPart : choice && optionsPart}
          {!isLearn && feedbackPart}
        </ScrollView>
      </View>
    );

  // 웹: 3D 장면이 화면을 채우고, 문제는 위에, 보기는 아래에 띄웁니다.
  // 쓰기 문제의 입력 칸은 키보드에 가리지 않게 위쪽 문제 아래에 둡니다
  return (
    <View style={styles.screen}>
      <LessonBar ratio={pos / queue.length} combo={combo} />
      <View style={styles.flex}>
        <View style={StyleSheet.absoluteFill}>
          <HopScene
            item={item}
            lane={pos}
            padCounts={queue.map((item) =>
              BRIDGE.has(item.type) ? 1 : item.options.length,
            )}
            move={move}
            onArrive={next}
            onPickPad={(pad) => choice && answer(q.options[pad])}
            onFail={() => setSceneFailed(true)}
          />
        </View>
        <View style={styles.stage} pointerEvents="box-none">
          <View style={styles.float}>
            {!isMatch && !isLearn && cardPart}
            {isTyped && typedPart}
          </View>
          <ScrollView
            style={[styles.dock, isLearn && styles.dockTall]}
            contentContainerStyle={[
              styles.dockPage,
              { paddingBottom: 12 + bottom },
            ]}
            keyboardShouldPersistTaps="handled"
          >
            {isMatch || isLearn ? (
              <View style={[styles.panel, isLearn && styles.solid]}>
                {isLearn ? learnPart : matchPart}
              </View>
            ) : (
              choice && optionsPart
            )}
            {feedbackPart}
          </ScrollView>
        </View>
      </View>
    </View>
  );
}

// 맨 위 줄: 나가기, 얼마나 왔는지, 콤보
function LessonBar({ ratio, combo }: { ratio: number; combo: number }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: top }]}>
      <View style={styles.barRow}>
        <Pressable
          accessibilityLabel="그만하기"
          onPress={() => router.back()}
          style={styles.close}
        >
          <MaterialCommunityIcons name="close" size={28} color={colors.muted} />
        </Pressable>
        <ProgressBar ratio={ratio} color={colors.correct} style={styles.flex} />
        {combo >= 2 && (
          <Pop key={combo} style={styles.combo}>
            <BrandIcon
              name="spark"
              size={22}
              color={colors.streak}
              accent={colors.cream}
            />
            <Text style={styles.comboText}>{combo}</Text>
          </Pop>
        )}
      </View>
    </View>
  );
}

const correctOf = (q: Question, given: string) =>
  q.answers ? isTypedCorrect(given, q.answers) : given === q.answer;

// 처음 보는 단어 몇 개를 뜻과 함께 먼저 보여 줍니다. 바로 뒤에 이 단어들이 문제로 나옵니다
function NewWords({ cards, onDone }: { cards: CardRow[]; onDone: () => void }) {
  return (
    <View style={styles.options}>
      <Text style={styles.hint}>{HINTS.learn}</Text>
      {cards.map((card) => (
        <WordRow key={card.id} term={card.term} meaning={card.meaning} />
      ))}
      <Button title="문제 풀기" sfx="start" onPress={onDone} />
    </View>
  );
}

// 짝 맞추기: 영어와 뜻을 하나씩 누릅니다(어느 쪽을 먼저 눌러도 됨).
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
  const [term, setTerm] = useState<CardRow | null>(null);
  const [meaning, setMeaning] = useState<string | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const [flash, setFlash] = useState<string | null>(null);

  const choose = (card: CardRow | null, given: string | null) => {
    setTerm(card);
    setMeaning(given);
    if (!card || given === null) return;
    setMeaning(null);
    if (card.meaning !== given) {
      setFlash(given);
      setTimeout(() => setFlash(null), 400);
      onMiss(card);
      return;
    }
    say(card.term);
    onHit(card);
    const next = [...matched, card.id];
    setMatched(next);
    setTerm(null);
    if (next.length === cards.length) onDone();
  };

  const isDone = (option: string) =>
    cards.some((c) => c.meaning === option && matched.includes(c.id));

  return (
    <View style={styles.options}>
      <Text style={styles.hint}>{HINTS.match}</Text>
      <View style={styles.matchRow}>
        <View style={styles.matchColumn}>
          {cards.map((card) => (
            <Pressable
              key={card.id}
              // 짝이 지어지면 맞고 틀린 소리가 납니다
              sfx={meaning === null ? "tap" : null}
              disabled={matched.includes(card.id)}
              onPress={() => choose(card, meaning)}
              style={({ pressed }) => [
                styles.option,
                pressed && styles.pressed,
                term?.id === card.id && styles.picked,
                matched.includes(card.id) && styles.correct,
              ]}
            >
              <Text style={styles.optionText}>{card.term}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.matchColumn}>
          {question.options.map((option) => (
            <Pressable
              key={option}
              sfx={term ? null : "tap"}
              disabled={isDone(option)}
              onPress={() => choose(term, option)}
              style={({ pressed }) => [
                styles.option,
                pressed && styles.pressed,
                meaning === option && styles.picked,
                isDone(option) && styles.correct,
                flash === option && styles.wrong,
              ]}
            >
              <Text style={styles.optionText} numberOfLines={OPTION_LINES}>
                {option}
              </Text>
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

// 판 끝: 먼저 얼마나 잘했는지, "계속"을 누르면 어근이 있는 단어를 어근으로 묶어 보고, 또 누르면 길로 돌아갑니다.
// 단추는 내용이 길어도 바로 누를 수 있게 화면 아래에 붙여 둡니다
function Finished({
  results,
  bestCombo,
  before,
  after,
  hasRoots,
  rootsPart,
}: {
  results: Result[];
  bestCombo: number;
  before?: Level;
  after?: Level;
  hasRoots: (card: CardRow) => boolean;
  rootsPart: (card: CardRow) => ReactNode;
}) {
  const [showRoots, setShowRoots] = useState(false);
  const correct = results.filter((r) => r.correct).length;
  const earned = results.filter((r) => r.correct && r.counted).length;
  const levelUp = before && after && after.level > before.level;
  const wrong = results.filter((r) => !r.correct);
  const rooted = results.map((r) => r.card).filter(hasRoots);
  return (
    <View style={styles.screen}>
      <LessonBar ratio={1} combo={0} />
      <ScrollView
        key={String(showRoots)}
        contentContainerStyle={[styles.page, styles.finished]}
      >
        {showRoots ? (
          <>
            <Text style={styles.big}>어근으로 묶어 보기</Text>
            <Text style={[styles.muted, styles.middle]}>
              누르면 같은 어근의 단어가 나와요
            </Text>
            {rooted.map((card) => (
              <View key={card.id} style={styles.rooted}>
                <Text style={styles.section}>{card.term}</Text>
                {rootsPart(card)}
              </View>
            ))}
          </>
        ) : (
          <>
            <View style={styles.party}>
              {/* 마지막 답의 기록이 끝난 뒤(after)에 맞힌 수를 말합니다 */}
              <VocanoScene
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
            {wrong.length > 0 && (
              <View style={styles.resultBox}>
                <Text style={styles.section}>틀린 단어</Text>
                {wrong.map(({ card }) => (
                  <WordRow
                    key={card.id}
                    term={card.term}
                    meaning={card.meaning}
                  />
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
      <Footer>
        <Button
          title="계속"
          onPress={() =>
            rooted.length && !showRoots ? setShowRoots(true) : router.back()
          }
        />
      </Footer>
    </View>
  );
}

const styles = StyleSheet.create({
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
  // 새 단어는 뜻이 길어도 다섯 개와 단추가 한 화면에 들어오게 더 높이 씁니다
  dockTall: { maxHeight: "92%" },
  dockPage: { paddingHorizontal: GAP, paddingVertical: 12, gap: 8 },
  panel: {
    backgroundColor: "rgba(255,255,255,0.94)",
    borderRadius: radius.item,
    padding: 12,
  },
  // 읽을 글이 많은 새 단어 칸은 뒤의 장면이 비치지 않게
  solid: { backgroundColor: colors.surface },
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
  // 내용이 적으면 화면 가운데에
  finished: { flexGrow: 1, justifyContent: "center" },
  bar: { backgroundColor: colors.surface },
  barRow: {
    ...column,
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    paddingRight: GAP,
  },
  // X 그림의 왼쪽 빈 폭까지 더해 아래 내용의 왼쪽 끝(16)과 맞습니다
  close: {
    width: 48,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
  },
  combo: { flexDirection: "row", alignItems: "center", gap: 4, marginLeft: 12 },
  comboText: { fontSize: 18, fontWeight: "800", color: colors.streak },
  hint: { color: colors.muted, fontSize: 15 },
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
  // 단어장 목록의 칸처럼 아래 테두리가 두꺼운 도톰한 칸이고, 누르면 그만큼 내려앉습니다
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
  resultBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.box,
    borderWidth: 2,
    borderColor: colors.border,
    padding: GAP,
    gap: 10,
  },
  section: { fontSize: 17, fontWeight: "700", color: colors.text },
  rooted: { gap: 8 },
  flex: { flex: 1 },
  line: { fontSize: 16, color: colors.text },
  muted: { fontSize: 14, color: colors.muted },
});
