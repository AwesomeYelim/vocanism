import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Button } from "@/components/button";
import { GoalBar } from "@/components/goal-bar";
import { Heatmap } from "@/components/heatmap";
import { MasteryRing } from "@/components/mastery-ring";
import { Pressable } from "@/components/pressable";
import { StatTile } from "@/components/stat-tile";
import { colors, column, GAP, radius } from "@/components/theme";
import { VocanoScene } from "@/components/vocano-scene";
import {
  type Deck,
  DAILY_GOALS,
  DAILY_NEW_LIMIT,
  dailyCounts,
  getDailyGoal,
  leechCards,
  listDecks,
  retentionByInterval,
  setDailyGoal,
  studyStreak,
  todayStats,
  XP_PER_CORRECT,
  xpStats,
} from "@/db/repo";
import { useDb, useOtherTabWrites } from "@/db/shared-db";
import { type SyncResult, syncAllNotion } from "@/import/notion-sync";
import { scheduleReminders } from "@/review/reminder";
import { dbOwner } from "@/sync/account-db";
import {
  type Account,
  currentAccount,
  finishRedirect,
  watchAccount,
} from "@/sync/login";
import { lastSyncAt, syncNow } from "@/sync/sync";

// 히트맵에 보여 줄 기간(약 4달)
const HEATMAP_DAYS = 18 * 7;

// 첫 화면: 연속 일수·레벨, 오늘 할 양과 복습 시작, 내 단어장 목록, 그 아래에 기록과 설정
export default function Home() {
  const db = useDb();
  const [decks, setDecks] = useState<Deck[]>([]);
  // 단어장이 정말 없는 것과 아직 못 읽은 것을 가립니다(이력이 사라진 것처럼 보이지 않게)
  const [loaded, setLoaded] = useState(false);
  // 새 기기에서 로그인한 뒤 서버의 단어와 기록을 처음 받는 중
  const [receiving, setReceiving] = useState(false);
  const [stats, setStats] = useState({ answered: 0, correct: 0 });
  const [refreshing, setRefreshing] = useState(false);
  const [syncNote, setSyncNote] = useState<string | null>(null);

  const [streak, setStreak] = useState<Awaited<
    ReturnType<typeof studyStreak>
  > | null>(null);
  const [goal, setGoal] = useState(getDailyGoal);
  const [level, setLevel] = useState<Awaited<
    ReturnType<typeof xpStats>
  > | null>(null);
  const [days, setDays] = useState<{ day: string; count: number }[]>([]);
  const [leeches, setLeeches] = useState(0);
  const [retention, setRetention] = useState<
    { label: string; total: number; rate: number }[]
  >([]);
  const [account, setAccount] = useState<Account | null>(null);
  useEffect(() => watchAccount(setAccount), []);
  // 로그아웃하지 않았는데 로그인이 풀렸음(오래 안 열었거나 비밀번호를 바꿈). 단어는 그대로 보입니다
  const [lost, setLost] = useState(false);
  const [cloudNote, setCloudNote] = useState<string | null>(null);

  const reload = useCallback(() => {
    // 계정을 바꾸는 순간 앞 계정 저장소가 닫히면 그 조회는 실패하는데, 새 저장소로 화면이 다시 그려지므로 버립니다
    Promise.all([
      listDecks(db).then((d) => {
        setDecks(d);
        setLoaded(true);
      }),
      todayStats(db).then(setStats),
      studyStreak(db).then(setStreak),
      xpStats(db).then(setLevel),
      dailyCounts(db, HEATMAP_DAYS).then(setDays),
      leechCards(db).then((c) => setLeeches(c.length)),
      retentionByInterval(db).then(setRetention),
    ]).catch(() => undefined);
  }, [db]);
  // 다른 탭에서 복습·가져오기를 했으면 이 탭으로 돌아올 때 숫자를 다시 읽습니다
  useOtherTabWrites(reload);

  // 로그인했으면 다른 기기와 맞춥니다(바뀐 줄만)
  const cloud = useCallback(
    async (force: boolean) => {
      try {
        // 저장소가 열린 뒤에 맞춥니다. 열리는 중(로그인하고 돌아온 직후 등)에는 저장소 이름이 비어 있어
        // syncNow 가 이 계정 저장소가 아니라고 보고 그냥 건너뛰었습니다
        await db.getFirstAsync("SELECT 1");
        const signedIn = await currentAccount();
        setLost(!!dbOwner(db) && !signedIn);
        setReceiving(!!signedIn && !lastSyncAt());
        const r = await syncNow(db);
        if (r && (r.pulled || force))
          setCloudNote(`맞췄어요 · 받음 ${r.pulled} · 올림 ${r.pushed}`);
        // 받은 단어를 바로 보여 줍니다
        if (r?.pulled) reload();
      } catch (e) {
        setCloudNote(e instanceof Error ? e.message : String(e));
      } finally {
        setReceiving(false);
      }
    },
    [db, reload],
  );

  // 카카오·Google 화면에서 돌아왔으면 로그인을 마무리하고 맞춥니다. 실패하면 이유를 보여 줍니다
  useEffect(() => {
    finishRedirect()
      .then((note) => {
        if (note === null) return;
        if (note) setSyncNote(note);
        return cloud(false);
      })
      .catch((e) => setSyncNote(e instanceof Error ? e.message : String(e)));
  }, [cloud]);

  // 다른 기기와 먼저 맞춘 뒤 Notion 에서 새로 적은 단어를 가져옵니다(force 가 아니면 6시간에 한 번).
  // 먼저 맞춰야 다른 기기에서 지운 Notion 단어장을 가져오기가 되살리지 않습니다. 가져온 단어는 바로 올립니다
  const sync = useCallback(
    async (force: boolean) => {
      await cloud(force);
      let imported = false;
      try {
        const r: SyncResult = await syncAllNotion(db, force);
        imported = r.added + r.updated > 0;
        if (imported)
          setSyncNote(
            `Notion 에서 새 단어 ${r.added}개 · 바뀐 단어 ${r.updated}개`,
          );
        else if (force) setSyncNote("Notion 에 새 단어가 없어요");
      } catch (e) {
        setSyncNote(e instanceof Error ? e.message : String(e));
      }
      if (imported) await cloud(false);
      reload();
      // 복습·가져오기로 바뀐 개수로 알림 문구를 다시 잡습니다
      scheduleReminders(db).catch(() => undefined);
    },
    [db, reload, cloud],
  );

  useFocusEffect(
    useCallback(() => {
      reload();
      sync(false);
    }, [reload, sync]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await sync(true);
    setRefreshing(false);
  };

  const due = decks.reduce((n, d) => n + (d.due_count ?? 0), 0);
  const fresh = Math.min(
    decks.reduce((n, d) => n + (d.new_count ?? 0), 0),
    DAILY_NEW_LIMIT,
  );
  const hasCards = decks.some((d) => d.card_count > 0);
  const xp = stats.correct * XP_PER_CORRECT;

  return (
    <FlatList
      contentContainerStyle={styles.page}
      data={decks}
      keyExtractor={(d) => d.id}
      refreshing={refreshing}
      onRefresh={onRefresh}
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.stats}>
            <StatTile
              icon="spark"
              off={!streak?.streak}
              value={streak ? String(streak.streak) : " "}
              label="일 연속"
            />
            <StatTile
              icon="star"
              value={level ? `Lv ${level.level}` : " "}
              label={level ? `${level.xp.toLocaleString()} XP` : " "}
              progress={level?.progress ?? 0}
            />
            <StatTile
              icon="buoy"
              off={!streak?.freezes}
              value={streak ? String(streak.freezes) : " "}
              label="연속 보호권"
            />
          </View>
          {!!streak?.frozenDays.length && (
            <Text style={styles.muted}>
              빠진 {streak.frozenDays.length}일을 연속 보호권으로 이었어요
            </Text>
          )}
          <View style={styles.today}>
            {/* 기록을 다 읽기 전에는 말하지 않습니다(단어장이 있는데 "단어장을 만들면"이 잠깐 보이지 않게) */}
            <VocanoScene
              message={
                receiving && !hasCards
                  ? "내 단어를 받아 오고 있어요.\n잠깐만 기다려 주세요!"
                  : streak &&
                    greeting({
                      hasCards,
                      reached: xp >= goal,
                      streak: streak.streak,
                      doneToday: streak.doneToday,
                      due,
                      fresh,
                    })
              }
            />
            <View style={styles.todayBody}>
              <View style={styles.plan}>
                <View style={[styles.pill, styles.pillDue]}>
                  <Text style={styles.pillText}>복습 {due}개</Text>
                </View>
                <View style={[styles.pill, styles.pillNew]}>
                  <Text style={[styles.pillText, styles.pillTextNew]}>
                    새 단어 최대 {fresh}개
                  </Text>
                </View>
              </View>
              <GoalBar xp={xp} goal={goal} />
              {stats.answered > 0 && (
                <Text style={styles.muted}>
                  오늘 {stats.answered}문제 풀었어요 (정답 {stats.correct})
                </Text>
              )}
              <Button
                title="오늘의 복습 시작"
                sfx="start"
                icon="play"
                onPress={() => router.push("/review")}
                disabled={!hasCards}
              />
              {leeches > 0 && (
                <Button
                  title={`보스전 · 자주 잊는 단어 ${leeches}개`}
                  sfx="start"
                  icon="sword-cross"
                  variant="plain"
                  onPress={() => router.push("/boss")}
                />
              )}
              {syncNote && <Text style={styles.muted}>{syncNote}</Text>}
            </View>
          </View>
          <View style={styles.row}>
            <Text style={[styles.section, styles.besideButton]}>내 단어장</Text>
            <Button
              title="+ 추가"
              variant="plain"
              onPress={() => router.push("/import")}
            />
          </View>
        </View>
      }
      ListEmptyComponent={
        !loaded || receiving ? (
          <View style={styles.box}>
            <Text style={styles.section}>
              {receiving
                ? "내 단어와 기록을 받아 오고 있어요"
                : "단어장을 여는 중이에요"}
            </Text>
            <Text style={styles.muted}>
              {receiving
                ? "처음 한 번은 조금 걸려요. 다 받으면 여기에 바로 보여요."
                : "오래 걸리면 앱을 완전히 닫았다가 다시 열어 주세요."}
            </Text>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : (
          <View style={styles.box}>
            <Text style={styles.section}>단어장을 만들어 볼까요</Text>
            {account && (
              <>
                <Text style={styles.muted}>
                  {cloudNote && `${cloudNote}\n`}전에 모은 단어가 안 보이면 다시
                  받아 보세요. 그래도 없으면 다른 방법으로 로그인한 것일 수
                  있어요.
                </Text>
                <Button
                  title="내 단어 다시 받기"
                  onPress={onRefresh}
                  disabled={refreshing}
                />
              </>
            )}
            <Text style={styles.muted}>
              준비된 단어장을 고르거나, 가지고 있는 단어를 넣으면 바로 시작할 수
              있어요.
            </Text>
            <Button
              title="준비된 단어장 고르기"
              onPress={() => router.push("/words")}
            />
            <Button
              title="내 단어 붙여넣기"
              variant="plain"
              onPress={() => router.push("/import")}
            />
            <Button
              title="Notion 에서 가져오기"
              variant="plain"
              onPress={() =>
                router.push({ pathname: "/import", params: { mode: "notion" } })
              }
            />
          </View>
        )
      }
      renderItem={({ item }) => (
        <Pressable
          sfx="open"
          style={({ pressed }) => [styles.deck, pressed && styles.deckPressed]}
          onPress={() =>
            router.push({ pathname: "/path/[id]", params: { id: item.id } })
          }
        >
          <MasteryRing
            ratio={
              item.card_count ? (item.mastered_count ?? 0) / item.card_count : 0
            }
          />
          <View style={styles.deckText}>
            <View style={styles.deckTop}>
              <Text style={styles.deckTitle}>{item.title}</Text>
              {!!item.due_count && (
                <View style={[styles.pill, styles.pillDue]}>
                  <Text style={styles.pillText}>복습 {item.due_count}</Text>
                </View>
              )}
            </View>
            <Text style={styles.muted}>
              {item.card_count}단어 · 새 {item.new_count ?? 0} · 배우는 중{" "}
              {item.learning_count ?? 0} · 익힘 {item.mastered_count ?? 0}
            </Text>
          </View>
        </Pressable>
      )}
      ListFooterComponent={
        <View style={styles.footer}>
          <View style={styles.box}>
            <Text style={styles.section}>복습 기록</Text>
            <Heatmap days={days} />
          </View>
          {retention.length > 0 && (
            <View style={styles.box}>
              <Text style={styles.section}>얼마나 기억하나</Text>
              <Text style={styles.muted}>
                익힌 단어를 다시 봤을 때 바로 맞힌 비율 (다시 보기까지 걸린 날)
              </Text>
              {retention.map((r) => (
                <Text key={r.label} style={styles.line}>
                  {r.label}: {r.rate}% ({r.total}번)
                </Text>
              ))}
            </View>
          )}
          <View style={styles.box}>
            <Text style={styles.section}>하루 목표</Text>
            <Text style={styles.muted}>
              맞힌 문제마다 {XP_PER_CORRECT} XP. 공부한 날 7일마다 연속 보호권이
              1개 생겨요(최대 2개)
            </Text>
            <View style={styles.chips}>
              {DAILY_GOALS.map((value) => (
                <Pressable
                  key={value}
                  onPress={() => {
                    setDailyGoal(value);
                    setGoal(value);
                  }}
                  style={[styles.chip, value === goal && styles.chipOn]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      value === goal && styles.chipTextOn,
                    ]}
                  >
                    {value} XP
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={styles.box}>
            <Text style={styles.section}>다른 기기와 맞추기</Text>
            {account ? (
              <>
                <Text style={styles.muted}>
                  {account.label}
                  {lastSyncAt() &&
                    ` · 마지막 ${new Date(
                      lastSyncAt() as string,
                    ).toLocaleString()}`}
                </Text>
                {cloudNote && <Text style={styles.muted}>{cloudNote}</Text>}
                <Text style={styles.muted}>첫 화면을 당기면 바로 맞춰요</Text>
                <Button
                  title="계정 · 로그아웃"
                  variant="plain"
                  onPress={() => router.push("/account")}
                />
              </>
            ) : (
              <>
                <Text style={styles.muted}>
                  {lost
                    ? "로그인이 풀렸어요. 단어는 이 기기에 그대로 있고, 다시 로그인하면 이어서 맞춰요"
                    : "로그인하면 iPhone 과 웹이 같은 단어장·복습 기록을 써요"}
                </Text>
                {cloudNote && <Text style={styles.muted}>{cloudNote}</Text>}
                <Button
                  title="로그인"
                  variant="plain"
                  onPress={() => router.push("/login")}
                />
              </>
            )}
          </View>
        </View>
      }
    />
  );
}

// 보카노가 건네는 한마디: 지금 가장 먼저 알릴 것 하나를 고릅니다
function greeting(now: {
  hasCards: boolean;
  reached: boolean;
  streak: number;
  doneToday: boolean;
  due: number;
  fresh: number;
}) {
  if (!now.hasCards) return "단어장을 만들면\n같이 바다를 건너요!";
  if (now.reached) return "오늘 목표를 채웠어요.\n더 건너도 좋아요!";
  if (now.due + now.fresh === 0)
    return "오늘 볼 단어를 다 봤어요.\n내일 또 만나요!";
  if (now.streak > 0 && !now.doneToday)
    return `오늘도 건너면\n${now.streak + 1}일 연속이에요!`;
  if (now.due > 0) return `복습할 단어 ${now.due}개가\n기다려요`;
  return `새 단어 ${now.fresh}개를\n배워 볼까요?`;
}

const styles = StyleSheet.create({
  page: { ...column, padding: GAP, gap: 10 },
  header: { gap: 14, marginBottom: 4 },
  footer: { gap: 14, marginTop: 10 },
  stats: { flexDirection: "row", gap: 8 },
  today: {
    backgroundColor: colors.surface,
    borderRadius: radius.box,
    borderWidth: 2,
    borderColor: colors.border,
    overflow: "hidden",
  },
  todayBody: { padding: GAP, gap: 12 },
  plan: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pill: {
    justifyContent: "center",
    minHeight: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
  },
  pillDue: { backgroundColor: colors.primarySoft },
  pillNew: { backgroundColor: colors.accentSoft },
  pillText: { fontSize: 14, fontWeight: "700", color: colors.primary },
  pillTextNew: { color: colors.accentText },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  section: { fontSize: 18, fontWeight: "700", color: colors.text },
  // 옆 단추의 옆면(4) 만큼 올려 단추 안의 글과 높이를 맞춥니다
  besideButton: { marginBottom: 4 },
  // 누를 수 있는 칸은 아래 테두리를 두껍게 해 도톰하게 보이고, 누르면 그만큼 내려앉습니다
  deck: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.box,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderColor: colors.border,
    padding: GAP,
  },
  deckPressed: {
    borderBottomWidth: 2,
    marginBottom: 3,
    transform: [{ translateY: 3 }],
  },
  deckText: { flex: 1, gap: 2 },
  // 복습할 단어가 있어 알약이 붙은 칸과 없는 칸의 높이가 같게 알약 높이만큼 둡니다
  deckTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 30,
  },
  deckTitle: { flex: 1, fontSize: 16, fontWeight: "700", color: colors.text },
  box: {
    backgroundColor: colors.surface,
    borderRadius: radius.box,
    borderWidth: 2,
    borderColor: colors.border,
    padding: GAP,
    gap: 8,
  },
  line: { fontSize: 16, color: colors.text },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    minHeight: 40,
    minWidth: 52,
    paddingHorizontal: 12,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 15, fontWeight: "600", color: colors.text },
  chipTextOn: { color: colors.surface },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
});
