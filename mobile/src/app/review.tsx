import { router, useLocalSearchParams } from "expo-router";
import {
  type ComponentRef,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Bank, type Build, Built, Shake } from "@/components/build-board";
import { Button } from "@/components/button";
import { FadeIn } from "@/components/fade-in";
import { Icon } from "@/components/icon";
import { Pressable } from "@/components/pressable";
import { ProgressBar } from "@/components/progress-bar";
import { RootChips } from "@/components/root-chip";
import { useScreenFit } from "@/components/screen-fit";
import { SpaceZone } from "@/components/space-zone";
import { SpeakButton } from "@/components/speak-button";
import { colors, column, GAP, onSky, radius } from "@/components/theme";
import { WordRow } from "@/components/word-row";
import { WordText } from "@/components/word-text";
import { type CardRow, listAllCards, recordAnswer, saveCard } from "@/db/repo";
import { useDb } from "@/db/shared-db";
import { sound } from "@/game/sound";
import { space } from "@/game/space";
import { DIM, type SpaceView } from "@/game/space-view";
import { sparkle } from "@/game/sparkle";
import { preload, say } from "@/game/speech";
import { answerFeedback } from "@/review/feedback";
import { sentenceOf } from "@/review/pieces";
import { scheduleReminders } from "@/review/reminder";
import { loadRootIndex, rootName, rootsOf } from "@/review/roots";
import { State } from "@/review/scheduler";
import { wordOf } from "@/review/sky";
import {
  buildQuestion,
  buildSession,
  countsForReview,
  harderType,
  isTypedCorrect,
  piecesFor,
  type Question,
  sessionCards,
} from "@/review/session";
import { syncNow } from "@/sync/sync";

type RootIndex = Awaited<ReturnType<typeof loadRootIndex>>;
type Result = { card: CardRow; correct: boolean };

const HINTS: Record<Question["type"], string> = {
  choose_meaning: "뜻을 고르세요",
  listen_meaning: "듣고 뜻을 고르세요",
  choose_term: "영어 표현을 고르세요",
  cloze: "빈칸에 들어갈 표현을 고르세요",
  match: "영어와 뜻을 짝지어 보세요",
  learn: "새 단어예요. 먼저 읽어 보세요",
  type_term: "영어로 직접 써 보세요",
  listen_type: "듣고 영어로 써 보세요",
  build_word: "조각을 이어 단어를 만드세요",
  build_sentence: "낱말을 순서대로 이어 보세요",
  speak: "듣고 소리 내어 따라 말해 보세요",
};
const LISTEN = new Set<Question["type"]>(["listen_meaning", "listen_type"]);
const TYPED = new Set<Question["type"]>(["type_term", "listen_type"]);
// 연달아 이만큼 맞힐 때마다 다음 문제를 한 칸 어렵게(최대 MAX_BOOST 칸). 틀리면 콤보와 함께 0
const BOOST_EVERY = 3;
const MAX_BOOST = 2;
// 맞힌 뒤 낚이는 것을 보고 다음 문제로 넘어가기까지(ms). 조립 문제는 다 만든 것을 읽어 주는 동안 더 머뭅니다
const NEXT_MS = 900;
const READ_MS: Partial<Record<Question["type"], number>> = {
  build_word: 1500,
  build_sentence: 3200,
};
// 이보다 긴 문제 글(긴 뜻)은 작은 글씨로
const LONG_PROMPT = 20;
// 뜻을 문단으로 적은 단어의 보기가 화면을 다 차지하지 않게 자르는 줄 수. 온전한 뜻은 틀렸을 때 아래에 나옵니다
const OPTION_LINES = 3;
// 보기가 모두 이 길이 안이면 행성 넷을 두 줄로, 하나라도 길면 한 줄에 하나씩(한글은 1, 영문·숫자는 0.6 으로 셈)
const SHORT_OPTION = 18;
const widthOf = (text: string) =>
  [...text].reduce((n, c) => n + (c < "\u0100" ? 0.6 : 1), 0);
const PLANETS = [
  require("../../assets/images/space/planet-0.webp"),
  require("../../assets/images/space/planet-1.webp"),
  require("../../assets/images/space/planet-2.webp"),
  require("../../assets/images/space/planet-3.webp"),
];

const correctOf = (q: Question, given: string) =>
  q.answers ? isTypedCorrect(given, q.answers) : given === q.answer;

// 한 판(최대 15문제, 레슨이면 그 레슨 10단어). 처음 보는 단어는 다섯 개씩 뜻을 먼저 보여 주고 묻습니다. 틀린 문제는 판 끝에 다시 나오고, 복습 일정에는 첫 답만 반영합니다.
// 문제가 바뀌면 달토끼가 낚싯줄을 던지고 그 단어가 구름 밑으로 다가옵니다. 맞히면 누른 자리가 반짝이고 단어가 낚입니다.
// 이번 판에 또 물을 단어는 찌를 물기만 하고, 마지막 문제를 맞힐 때 낚입니다.
// 틀리면 정답과 메모·어근을 보여 주고 "다음"을 기다립니다. 화면에는 지금 풀 문제 하나와, 위에 나가기·남은 양만 둡니다
export default function Review() {
  const db = useDb();
  const { bottom } = useScreenFit();
  const { deck, lesson } = useLocalSearchParams<{
    deck?: string;
    lesson?: string;
  }>();
  // 주소에 단어장만 있고 레슨 번호가 없으면 첫 레슨
  const lessonIndex = Number(lesson ?? 0);
  const [cards, setCards] = useState<CardRow[]>([]);
  const [queue, setQueue] = useState<Question[] | null>(null);
  const [pos, setPos] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [rootIndex, setRootIndex] = useState<RootIndex | null>(null);
  const [myCards, setMyCards] = useState<CardRow[]>([]);
  const [typed, setTyped] = useState("");
  const [combo, setCombo] = useState(0);
  const [results, setResults] = useState<Result[]>([]);
  // 이번 판에서 낚은 단어와, 맞혔지만 뒤에 또 물을 단어
  const [caught, setCaught] = useState<Set<string>>(new Set());
  const [bites, setBites] = useState<Set<string>>(new Set());
  const answered = useRef(new Set<string>());
  const moving = useRef(false);
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const shownAt = useRef(Date.now());
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const spoken = useRef<ComponentRef<typeof Text>>(null);

  useEffect(() => {
    sessionCards(db, deck ? { deckId: deck, index: lessonIndex } : undefined)
      .then((found) => {
        setCards(found);
        return buildSession(db, found);
      })
      .then((questions) => {
        // 나오자마자 읽어 줄 듣기 문제의 발음부터 받습니다
        const [listen, rest] = [true, false].map((first) =>
          questions.filter((q) => LISTEN.has(q.type) === first),
        );
        preload(
          [...listen, ...rest].flatMap((q) =>
            q.type === "build_sentence"
              ? [q.card.term, sentenceOf(q.card)!.english]
              : q.card.term,
          ),
        );
        setQueue(questions);
      });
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
    if (current?.type === "speak") say(sentenceOf(current.card)!.english);
    // 마지막 문제를 틀리면 같은 문제가 바로 뒤에 다시 나오므로 순서(pos)도 봅니다
  }, [current, pos]);

  const finished = !!queue && queue.length > 0 && pos >= queue.length;
  useEffect(() => {
    if (!finished) return;
    sound.finish();
    saving.current.then(() => {
      // 이 화면에서 앱을 닫아도 다음 알림과 다른 기기가 방금 한 복습을 알게 합니다
      scheduleReminders(db).catch(() => undefined);
      syncNow(db).catch(() => undefined);
    });
  }, [finished, db]);

  const result =
    !current || chosen === null || current.cards
      ? null
      : correctOf(current, chosen)
      ? "correct"
      : "wrong";

  // 콤보가 쌓였으면 다음 문제를 더 어려운 종류로 바꿉니다. 다시 나온 문제는 그대로
  const next = async () => {
    if (moving.current || !queue) return;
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
    setPos(pos + 1);
    moving.current = false;
  };

  // 맞히면(짝을 다 맞춰도) 누르지 않아도 다음으로
  const passed = chosen !== null && result !== "wrong";
  useEffect(() => {
    if (!passed) return;
    const timer = setTimeout(next, READ_MS[current!.type] ?? NEXT_MS);
    return () => clearTimeout(timer);
  }, [passed]);

  const view = useMemo<SpaceView>(() => {
    const words = cards.map((c) =>
      wordOf(c, caught.has(c.id) ? 1 : c.state === State.New ? 0 : DIM),
    );
    if (!current) return { stage: finished ? "finish" : "home", words };
    return {
      stage: "ask",
      words,
      bites: [...bites],
      focus: (current.cards ?? [current.card]).map((c) => c.id),
      mood: result === "wrong" ? "wrong" : passed ? "right" : "wait",
    };
  }, [cards, caught, bites, current, finished, result, passed]);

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
  const rootsPart = (card: CardRow) => (
    <RootChips
      card={card}
      index={rootIndex}
      myCards={myCards}
      onSave={saveRoot}
    />
  );

  if (!queue)
    return (
      <View style={styles.screen}>
        <LessonBar ratio={0} />
        <ActivityIndicator color={colors.primary} style={styles.loading} />
      </View>
    );

  if (!queue.length)
    return (
      <View style={styles.screen}>
        <LessonBar ratio={0} />
        <SpaceZone view={view} />
        <View style={[styles.end, { paddingBottom: GAP + bottom }]}>
          <Text style={styles.big}>지금 복습할 단어가 없어요</Text>
          <Button title="계속" onPress={() => router.back()} />
        </View>
      </View>
    );

  if (!current)
    return (
      <Finished
        view={view}
        results={results}
        isLesson={!!deck}
        rootIndex={rootIndex}
        rootsPart={rootsPart}
      />
    );

  const q = current;

  const score = (card: CardRow, correct: boolean) => {
    const nextCombo = correct ? combo + 1 : 0;
    answerFeedback(correct, nextCombo);
    setCombo(nextCombo);
    if (correct) {
      const again = queue
        .slice(pos + 1)
        .some((later) => (later.cards ?? [later.card]).includes(card));
      (again ? setBites : setCaught)((ids) => new Set(ids).add(card.id));
    }
    // 카드마다 첫 답만 복습 일정에 넣습니다. 복습할 때가 안 된 카드(다시 연습)는 넣지 않습니다
    if (answered.current.has(card.id)) return;
    answered.current.add(card.id);
    setResults((r) => [...r, { card, correct }]);
    if (countsForReview(card))
      saving.current = recordAnswer(db, card, {
        exerciseType: q.type,
        correct,
        durationMs: Date.now() - shownAt.current,
      });
    // 짝 맞추기는 한 짝을 맞춘 때부터 다음 짝에 걸린 시간을 잽니다
    shownAt.current = Date.now();
  };

  // from: 맞히면 반짝일 자리
  const answer = (given: string, from: unknown) => {
    if (chosen !== null) return;
    setChosen(given);
    const correct = correctOf(q, given);
    score(q.card, correct);
    if (correct) sparkle(from);
    // 틀리면 같은 문제를 판 끝에 다시 넣어 맞힐 때까지 봅니다
    if (!correct) setQueue([...queue, q]);
  };

  const ratio = pos / queue.length;
  const dockEnd = { paddingBottom: GAP + bottom };

  if (q.type === "learn")
    return (
      <View style={styles.screen}>
        <LessonBar ratio={ratio} />
        <SpaceZone view={view} style={styles.zone} />
        <FadeIn key={pos} style={[styles.dock, dockEnd]}>
          <Text style={styles.hint}>{HINTS.learn}</Text>
          <ScrollView
            style={[styles.scroll, styles.words]}
            contentContainerStyle={styles.wordList}
          >
            {q.cards?.map((card) => (
              <WordRow key={card.id} term={card.term} meaning={card.meaning} />
            ))}
          </ScrollView>
          <Button title="문제 풀기" sfx="start" onPress={next} />
        </FadeIn>
      </View>
    );

  if (q.type === "build_word" || q.type === "build_sentence")
    return (
      <View style={styles.screen}>
        <LessonBar ratio={ratio} />
        <Building
          key={pos}
          question={q}
          start={() => piecesFor(q, [...cards, ...myCards], rootIndex)}
          view={view}
          onDone={() => {
            answerFeedback(true, combo + 1);
            setCombo(combo + 1);
            setCaught((ids) => new Set(ids).add(q.card.id));
            setChosen(q.answer);
          }}
        />
      </View>
    );

  if (q.type === "speak") {
    const { english, korean } = sentenceOf(q.card)!;
    return (
      <View style={styles.screen}>
        <LessonBar ratio={ratio} />
        <FadeIn key={pos} style={styles.ask}>
          <Text style={styles.hint}>{HINTS.speak}</Text>
          <Text ref={spoken} style={[styles.prompt, styles.sentence]}>
            {english}
          </Text>
          <Text style={styles.hint}>{korean}</Text>
        </FadeIn>
        <SpaceZone view={view} style={styles.zone} />
        <FadeIn delay={80} style={[styles.dock, styles.speak, dockEnd]}>
          <SpeakButton text={english} size={36} label="다시 듣기" />
          <Button
            title="따라 말했어요"
            sfx={null}
            disabled={passed}
            onPress={() => {
              answerFeedback(true, combo);
              sparkle(spoken.current);
              setChosen(q.answer);
            }}
            style={styles.wide}
          />
        </FadeIn>
      </View>
    );
  }

  const isTyped = TYPED.has(q.type);
  return (
    <View style={styles.screen}>
      <LessonBar ratio={ratio} />
      {/* 문제. 쓰기 문제의 입력 칸은 키보드에 가리지 않게 바로 아래에 둡니다 */}
      <FadeIn key={`ask${pos}`} style={styles.ask}>
        {result === "wrong" ? (
          <>
            <Text style={[styles.hint, styles.miss]}>
              괜찮아요, 뒤에 다시 나와요
            </Text>
            <View style={styles.row}>
              <Text
                style={[
                  styles.prompt,
                  q.card.term.length > LONG_PROMPT && styles.sentence,
                ]}
              >
                {q.card.term}
              </Text>
              <SpeakButton text={q.card.term} />
            </View>
          </>
        ) : (
          <>
            <Text style={styles.hint}>{HINTS[q.type]}</Text>
            {LISTEN.has(q.type) ? (
              <SpeakButton text={q.card.term} size={36} label="다시 듣기" />
            ) : (
              !q.cards && (
                <View style={styles.row}>
                  <Text
                    style={[
                      styles.prompt,
                      (q.type === "cloze" || q.prompt.length > LONG_PROMPT) &&
                        styles.sentence,
                    ]}
                  >
                    {q.prompt}
                  </Text>
                  {/* 뜻 고르기는 문제가 영어라 바로 들을 수 있습니다 */}
                  {q.type === "choose_meaning" && (
                    <SpeakButton text={q.card.term} />
                  )}
                </View>
              )
            )}
          </>
        )}
        {isTyped && (
          <TextInput
            ref={input}
            style={[
              styles.input,
              result === "correct" && styles.inputRight,
              result === "wrong" && styles.inputWrong,
            ]}
            value={chosen ?? typed}
            onChangeText={setTyped}
            onSubmitEditing={() => typed.trim() && answer(typed, input.current)}
            editable={chosen === null}
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            placeholder="영어로 쓰세요"
            placeholderTextColor={colors.muted}
          />
        )}
        {isTyped && chosen === null && (
          <View style={styles.typedButtons}>
            <Button
              title="모르겠어요"
              sfx={null}
              variant="plain"
              onPress={() => answer("", null)}
              style={styles.flex}
            />
            <Button
              title="확인"
              sfx={null}
              onPress={() => answer(typed, input.current)}
              disabled={!typed.trim()}
              style={styles.flex}
            />
          </View>
        )}
      </FadeIn>
      <SpaceZone view={view} style={styles.zone} />
      <FadeIn key={`dock${pos}`} delay={80} style={[styles.dock, dockEnd]}>
        <ScrollView
          style={[styles.scroll, styles.dockScroll]}
          contentContainerStyle={styles.dockPage}
          keyboardShouldPersistTaps="handled"
        >
          {q.type === "match" ? (
            <MatchBoard
              question={q}
              onHit={(card) => score(card, true)}
              onMiss={(card) => score(card, false)}
              onDone={() => setChosen("")}
            />
          ) : (
            !isTyped && <Options question={q} chosen={chosen} onPick={answer} />
          )}
          {result === "wrong" && (
            <View style={styles.answer}>
              <Text style={styles.meaning}>{q.card.meaning}</Text>
              {q.card.note && (
                <WordText text={q.card.note} style={styles.memo} />
              )}
              {rootsPart(q.card)}
            </View>
          )}
        </ScrollView>
        {result === "wrong" && <Button title="다음" onPress={next} />}
      </FadeIn>
    </View>
  );
}

// 맨 위 줄: 나가기, 얼마나 왔는지
function LessonBar({ ratio }: { ratio: number }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: top }]}>
      <Pressable
        accessibilityLabel="그만하기"
        onPress={() => router.back()}
        style={styles.close}
      >
        <Icon name="close" size={28} color={colors.muted} />
      </Pressable>
      <ProgressBar ratio={ratio} color={colors.primary} style={styles.flex} />
    </View>
  );
}

// 보기 넷. 짧으면 행성 아래에 두 개씩, 길면 한 줄에 하나씩
function Options({
  question,
  chosen,
  onPick,
}: {
  question: Question;
  chosen: string | null;
  onPick: (option: string, from: unknown) => void;
}) {
  const { options, answer } = question;
  const short = options.every((o) => widthOf(o) <= SHORT_OPTION);
  return (
    <View style={short ? styles.grid : styles.list}>
      {options.map((option, i) => (
        <Pressable
          key={option}
          sfx={null}
          onPress={(e) => onPick(option, e.currentTarget)}
          style={({ pressed }) => [
            short ? styles.cell : styles.line,
            pressed && styles.pressed,
            chosen !== null &&
              option !== answer &&
              option !== chosen &&
              styles.passed,
          ]}
        >
          <Image
            source={PLANETS[i]}
            style={short ? styles.planet : styles.planetSmall}
            accessibilityIgnoresInvertColors
          />
          <View
            style={[
              styles.pill,
              short ? styles.pillShort : styles.pillWide,
              option === chosen && styles.wrong,
              chosen !== null && option === answer && styles.right,
            ]}
          >
            <Text
              style={[styles.optionText, short && styles.optionShort]}
              numberOfLines={OPTION_LINES}
            >
              {option}
            </Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

// 낱말 조립과 문장 만들기. 조각을 차례로 누르고, 틀린 조각은 제자리에서 흔들리기만 합니다
function Building({
  question,
  start,
  view,
  onDone,
}: {
  question: Question;
  start: () => Pick<Build, "pieces" | "bank">;
  view: SpaceView;
  onDone: () => void;
}) {
  const { bottom } = useScreenFit();
  const [build, setBuild] = useState<Build>(() => ({
    ...start(),
    kind: question.type === "build_word" ? "word" : "sentence",
    placed: [],
    from: null,
  }));
  const made = useRef<ComponentRef<typeof View>>(null);
  const { pieces, bank, placed } = build;
  const done = placed.length === pieces.length;
  const { card, type } = question;
  const sentence = type === "build_sentence" ? sentenceOf(card) : null;

  const pick = (index: number, el: HTMLElement) => {
    if (bank[index].text !== pieces[placed.length].text) {
      answerFeedback(false, 0);
      return false;
    }
    setBuild({
      ...build,
      placed: [...placed, index],
      from: el.getBoundingClientRect?.() ?? null,
    });
    if (placed.length + 1 < pieces.length) sound.ui("tap");
    else {
      sparkle(made.current);
      say(sentence?.english ?? card.term);
      onDone();
    }
    return true;
  };

  return (
    <>
      <FadeIn style={styles.ask}>
        <Text style={styles.hint}>{HINTS[type]}</Text>
        <Text
          style={[
            styles.prompt,
            (sentence?.korean ?? card.meaning).length > LONG_PROMPT &&
              styles.sentence,
          ]}
        >
          {sentence?.korean ?? card.meaning}
        </Text>
        <View ref={made} style={styles.made}>
          <Built build={build} done={done} />
        </View>
      </FadeIn>
      <SpaceZone view={view} style={styles.zone} />
      <FadeIn delay={80} style={[styles.dock, { paddingBottom: GAP + bottom }]}>
        <Bank build={build} onPick={pick} />
      </FadeIn>
    </>
  );
}

// 짝 맞추기: 영어와 뜻을 하나씩 누릅니다(어느 쪽을 먼저 눌러도 됨).
// 맞힌 둘은 제자리에서 반짝이고 색이 바뀝니다. 틀린 둘은 제자리에서 흔들립니다.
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
  const [missed, setMissed] = useState({ term: "", meaning: "", count: 0 });
  // 먼저 누른 쪽의 단추
  const first = useRef<unknown>(null);

  const choose = (
    card: CardRow | null,
    given: string | null,
    pressed: unknown,
  ) => {
    if (!card || given === null) {
      setTerm(card);
      setMeaning(given);
      first.current = pressed;
      return;
    }
    setTerm(null);
    setMeaning(null);
    if (card.meaning !== given) {
      setMissed({ term: card.id, meaning: given, count: missed.count + 1 });
      setTimeout(
        () => setMissed((m) => ({ ...m, term: "", meaning: "" })),
        400,
      );
      onMiss(card);
      return;
    }
    sparkle(first.current, pressed);
    say(card.term);
    onHit(card);
    const next = [...matched, card.id];
    setMatched(next);
    if (next.length === cards.length) onDone();
  };

  const isDone = (option: string) =>
    cards.some((c) => c.meaning === option && matched.includes(c.id));

  return (
    <View style={styles.match}>
      {cards.map((card, i) => {
        const option = question.options[i];
        return (
          // 뜻이 길어 칸이 커지면 같은 줄의 영어 칸도 같이 커집니다
          <View key={card.id} style={styles.matchRow}>
            <Shake
              count={missed.term === card.id ? missed.count : 0}
              style={styles.flex}
            >
              <Pressable
                // 짝이 지어지면 맞고 틀린 소리가 납니다
                sfx={meaning === null ? "tap" : null}
                disabled={matched.includes(card.id)}
                onPress={(e) => choose(card, meaning, e.currentTarget)}
                style={({ pressed }) => [
                  styles.pill,
                  styles.tile,
                  pressed && styles.pressed,
                  term?.id === card.id && styles.picked,
                  matched.includes(card.id) && styles.right,
                  missed.term === card.id && styles.wrong,
                ]}
              >
                <Text style={styles.optionText}>{card.term}</Text>
              </Pressable>
            </Shake>
            <Shake
              count={missed.meaning === option ? missed.count : 0}
              style={styles.flex}
            >
              <Pressable
                sfx={term ? null : "tap"}
                disabled={isDone(option)}
                onPress={(e) => choose(term, option, e.currentTarget)}
                style={({ pressed }) => [
                  styles.pill,
                  styles.tile,
                  pressed && styles.pressed,
                  meaning === option && styles.picked,
                  isDone(option) && styles.right,
                  missed.meaning === option && styles.wrong,
                ]}
              >
                <Text style={styles.optionText} numberOfLines={OPTION_LINES}>
                  {option}
                </Text>
              </Pressable>
            </Shake>
          </View>
        );
      })}
    </View>
  );
}

// 이번 판에 같은 어근의 단어가 둘 이상 있으면 가장 많은 어근 하나
function sharedRoot(index: RootIndex | null, cards: CardRow[]) {
  const groups = new Map<string, { name: string; cards: CardRow[] }>();
  for (const card of index ? cards : [])
    for (const root of rootsOf(index!, card.term)) {
      const group = groups.get(root.root) ?? {
        name: `${rootName(root)}(${root.meaning[0] ?? ""})`,
        cards: [],
      };
      group.cards.push(card);
      groups.set(root.root, group);
    }
  const [best] = [...groups.values()].sort(
    (a, b) => b.cards.length - a.cards.length,
  );
  return best?.cards.length > 1 ? best : null;
}

// 판 끝: 먼저 낚은 단어들이 하늘에서 이름과 함께 헤엄치고(같은 어근의 단어는 이름의 색이 같음), "계속"을 누르면 틀린 단어와 어근이 있는 단어를 다시 보고, 또 누르면 첫 화면으로.
// 단추는 내용이 길어도 바로 누를 수 있게 화면 아래에 붙여 둡니다
function Finished({
  view,
  results,
  isLesson,
  rootIndex,
  rootsPart,
}: {
  view: SpaceView;
  results: Result[];
  isLesson: boolean;
  rootIndex: RootIndex | null;
  rootsPart: (card: CardRow) => ReactNode;
}) {
  const { bottom } = useScreenFit();
  const [showWords, setShowWords] = useState(false);
  const correct = results.filter((r) => r.correct).length;
  const wrong = results.filter((r) => !r.correct).map((r) => r.card);
  const rooted = results
    .map((r) => r.card)
    .filter((c) => rootIndex && rootsOf(rootIndex, c.term).length > 0);
  const shared = useMemo(
    () =>
      sharedRoot(
        rootIndex,
        results.map((r) => r.card),
      ),
    [rootIndex, results],
  );
  const sky = useMemo<SpaceView>(
    () => ({ ...view, kin: shared?.cards.map((c) => c.id) }),
    [view, shared],
  );
  useEffect(() => {
    if (showWords) space.show({ stage: "away" });
  }, [showWords]);

  return (
    <View style={styles.screen}>
      <LessonBar ratio={1} />
      {showWords ? (
        <ScrollView contentContainerStyle={styles.page}>
          {wrong.length > 0 && (
            <View style={styles.box}>
              <Text style={styles.section}>틀린 단어</Text>
              {wrong.map((card) => (
                <WordRow
                  key={card.id}
                  term={card.term}
                  meaning={card.meaning}
                />
              ))}
            </View>
          )}
          {rooted.length > 0 && (
            <View style={styles.box}>
              <Text style={styles.section}>어근으로 묶어 보기</Text>
              {rooted.map((card) => (
                <View key={card.id} style={styles.rooted}>
                  <Text style={styles.term}>{card.term}</Text>
                  {rootsPart(card)}
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      ) : (
        <SpaceZone view={sky} />
      )}
      <View style={[styles.end, { paddingBottom: GAP + bottom }]}>
        {!showWords && (
          <FadeIn delay={300} style={styles.praise}>
            <Text style={styles.big}>
              {isLesson
                ? `단어 ${results.length}개를 낚았어요`
                : `단어 ${results.length}개가 다시 밝아졌어요`}
            </Text>
            <Text style={[styles.line2, shared && styles.kin]}>
              {shared
                ? `${shared.cards.map((c) => c.term).join(" · ")}\n모두 ${
                    shared.name
                  }에서 왔어요`
                : wrong.length
                ? `${results.length}개 중 ${correct}개를 한 번에 맞혔어요`
                : "하나도 안 틀렸어요"}
            </Text>
          </FadeIn>
        )}
        <Button
          title="계속"
          onPress={() =>
            !showWords && wrong.length + rooted.length
              ? setShowWords(true)
              : router.back()
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  loading: { marginTop: 40 },
  bar: {
    ...column,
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
  ask: {
    ...column,
    maxWidth: 520,
    alignItems: "center",
    paddingHorizontal: GAP,
    paddingTop: 8,
    gap: 8,
  },
  hint: { ...onSky, color: colors.muted, fontSize: 15, textAlign: "center" },
  miss: { color: colors.wrong, fontWeight: "700" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  prompt: {
    ...onSky,
    flexShrink: 1,
    fontSize: 34,
    lineHeight: 42,
    fontWeight: "800",
    color: colors.text,
    textAlign: "center",
  },
  sentence: { fontSize: 21, lineHeight: 30, fontWeight: "700" },
  input: {
    alignSelf: "stretch",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.item,
    padding: 14,
    fontSize: 18,
    color: colors.text,
  },
  inputRight: { borderColor: colors.correct },
  inputWrong: { borderColor: colors.wrong },
  typedButtons: { alignSelf: "stretch", flexDirection: "row", gap: 10 },
  made: { alignSelf: "stretch" },
  speak: { alignItems: "center", gap: 20 },
  wide: { alignSelf: "stretch" },
  zone: { minHeight: 90 },
  dock: {
    ...column,
    maxWidth: 520,
    flexShrink: 1,
    paddingHorizontal: GAP,
    gap: 12,
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  // 틀린 칸이 좌우로 흔들릴 때(build-board.tsx 의 Shake) 끝이 잘리지 않게 양옆을 남깁니다
  dockScroll: { marginHorizontal: -8 },
  dockPage: { gap: 12, paddingHorizontal: 8 },
  words: { backgroundColor: colors.surface, borderRadius: radius.box },
  wordList: { padding: GAP, gap: 14 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  cell: { flexGrow: 1, flexBasis: "46%", alignItems: "center" },
  pillShort: { alignSelf: "stretch", flexGrow: 1 },
  // 행성이 단추 위로 반쯤 떠 보이게 겹칩니다
  planet: { width: 60, height: 60, marginBottom: -12 },
  list: { gap: 10 },
  line: { flexDirection: "row", alignItems: "center", gap: 10 },
  planetSmall: { width: 40, height: 40 },
  pill: {
    minHeight: 50,
    borderRadius: 25,
    paddingHorizontal: 16,
    paddingVertical: 10,
    justifyContent: "center",
    backgroundColor: colors.option,
  },
  pillWide: { flex: 1 },
  pressed: { transform: [{ scale: 0.97 }] },
  passed: { opacity: 0.45 },
  picked: { backgroundColor: colors.primary },
  right: { backgroundColor: colors.correct },
  wrong: { backgroundColor: colors.wrong },
  optionText: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "700",
    color: colors.optionText,
  },
  optionShort: { textAlign: "center" },
  match: { gap: 10 },
  matchRow: { flexDirection: "row", gap: 10 },
  tile: { flexGrow: 1, borderRadius: radius.item },
  answer: {
    backgroundColor: colors.surface,
    borderRadius: radius.box,
    padding: GAP,
    gap: 8,
  },
  meaning: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: "700",
    color: colors.text,
  },
  memo: { fontSize: 15, lineHeight: 22, color: colors.muted },
  end: {
    ...column,
    maxWidth: 520,
    paddingHorizontal: GAP,
    paddingTop: 12,
    gap: 16,
  },
  praise: { gap: 6 },
  big: {
    ...onSky,
    fontSize: 27,
    fontWeight: "800",
    color: colors.text,
    textAlign: "center",
  },
  line2: {
    ...onSky,
    fontSize: 16,
    lineHeight: 24,
    color: colors.text,
    textAlign: "center",
  },
  // 하늘에 쓴 같은 어근의 이름과 같은 색
  kin: { color: colors.correct },
  page: { ...column, padding: GAP, gap: 14 },
  box: {
    backgroundColor: colors.surface,
    borderRadius: radius.box,
    padding: GAP,
    gap: 14,
  },
  section: { fontSize: 18, fontWeight: "800", color: colors.text },
  rooted: { gap: 8 },
  term: { fontSize: 17, fontWeight: "700", color: colors.text },
});
