import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";

import { Button } from "@/components/button";
import { Heatmap } from "@/components/heatmap";
import { MasteryRing } from "@/components/mastery-ring";
import { colors } from "@/components/theme";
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
import {
  currentEmail,
  finishGoogleRedirect,
  lastSyncAt,
  signOut,
  syncNow,
} from "@/sync/sync";
import {
  getReminderHour,
  reminderHint,
  scheduleReminders,
  setReminderHour,
} from "@/review/reminder";

const REMINDER_HOURS = [7, 9, 12, 18, 21, 23];
// 히트맵에 보여 줄 기간(약 4달)
const HEATMAP_DAYS = 18 * 7;

// 첫 화면: 오늘 할 양, 복습 시작, 연속 일수·기억률, 알림 시간, 내 단어장 목록
export default function Home() {
  const db = useDb();
  const [decks, setDecks] = useState<Deck[]>([]);
  const [stats, setStats] = useState({ answered: 0, correct: 0 });
  const [refreshing, setRefreshing] = useState(false);
  const [syncNote, setSyncNote] = useState<string | null>(null);

  // Google 로그인에서 돌아왔으면 마무리하고, 실패하면 이유를 보여 줍니다
  useEffect(() => {
    finishGoogleRedirect().catch((e) =>
      setSyncNote(`Google 로그인에 실패했어요: ${e instanceof Error ? e.message : e}`),
    );
  }, []);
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
  const [reminderHour, setHour] = useState(getReminderHour);
  const [reminderNote, setReminderNote] = useState(reminderHint);
  const [email, setEmail] = useState<string | null>(null);
  const [cloudNote, setCloudNote] = useState<string | null>(null);

  const reload = useCallback(() => {
    // 계정을 바꾸는 순간 앞 계정 저장소가 닫히면 그 조회는 실패하는데, 새 저장소로 화면이 다시 그려지므로 버립니다
    Promise.all([
      listDecks(db).then(setDecks),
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

  const chooseHour = async (hour: number | null) => {
    const { ok, note } = await setReminderHour(db, hour);
    if (ok) setHour(hour);
    setReminderNote(note ?? reminderHint);
  };

  // 로그인했으면 다른 기기와 맞춥니다(바뀐 줄만)
  const cloud = useCallback(
    async (force: boolean) => {
      try {
        setEmail(await currentEmail());
        // 저장소가 열린 뒤에 맞춥니다. 열리는 중(로그인하고 돌아온 직후 등)에는 저장소 이름이 비어 있어
        // syncNow 가 이 계정 저장소가 아니라고 보고 그냥 건너뛰었습니다
        await db.getFirstAsync("SELECT 1");
        const r = await syncNow(db);
        if (r && (r.pulled || force))
          setCloudNote(`맞췄어요 · 받음 ${r.pulled} · 올림 ${r.pushed}`);
      } catch (e) {
        setCloudNote(e instanceof Error ? e.message : String(e));
      }
    },
    [db],
  );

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
      // 로그인 상태는 Notion 가져오기를 기다리지 않고 바로 보여 줍니다(기다리는 동안 "로그인" 버튼으로 보이지 않게)
      currentEmail().then(setEmail);
      sync(false);
    }, [reload, sync]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await sync(true);
    setRefreshing(false);
  };

  const due = decks.reduce((n, d) => n + (d.due_count ?? 0), 0);
  const fresh = decks.reduce((n, d) => n + (d.new_count ?? 0), 0);
  const hasCards = decks.some((d) => d.card_count > 0);

  return (
    <FlatList
      contentContainerStyle={styles.page}
      data={decks}
      keyExtractor={(d) => d.id}
      refreshing={refreshing}
      onRefresh={onRefresh}
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.today}>
            <View style={styles.titleRow}>
              <Text style={styles.todayTitle}>오늘</Text>
              {level && (
                <Text style={styles.levelText}>
                  Lv {level.level} · {level.xp.toLocaleString()} XP
                </Text>
              )}
            </View>
            {level && (
              <View style={styles.levelBar}>
                <View
                  style={[
                    styles.levelFill,
                    { width: `${level.progress * 100}%` },
                  ]}
                />
              </View>
            )}
            <Text style={styles.todayLine}>
              복습할 단어 {due}개 · 새 단어 최대{" "}
              {Math.min(fresh, DAILY_NEW_LIMIT)}개
            </Text>
            <GoalBar xp={stats.correct * XP_PER_CORRECT} goal={goal} />
            {!!streak?.streak && (
              <View style={styles.iconLine}>
                <MaterialCommunityIcons name="fire" size={18} color="#ea580c" />
                <Text style={styles.todayLine}>
                  {streak.streak}일 연속
                  {!streak.doneToday && " · 오늘 복습하면 이어져요"}
                </Text>
              </View>
            )}
            {!!streak && (streak.freezes || streak.frozenDays.length) > 0 && (
              <View style={styles.iconLine}>
                <MaterialCommunityIcons
                  name="snowflake"
                  size={18}
                  color="#0ea5e9"
                />
                <Text style={styles.muted}>
                  연속 보호권 {streak.freezes}개
                  {streak.frozenDays.length > 0 &&
                    ` · 빠진 ${streak.frozenDays.length}일을 보호권으로 이었어요`}
                </Text>
              </View>
            )}
            {syncNote && <Text style={styles.muted}>{syncNote}</Text>}
            {stats.answered > 0 && (
              <Text style={styles.muted}>
                오늘 {stats.answered}문제 풀었어요 (정답 {stats.correct})
              </Text>
            )}
            <Button
              title="오늘의 복습 시작"
              onPress={() => router.push("/review")}
              disabled={!hasCards}
              style={styles.start}
            />
            {leeches > 0 && (
              <Button
                title={`보스전 · 자주 잊는 단어 ${leeches}개`}
                icon="space-invaders"
                variant="plain"
                onPress={() => router.push("/boss")}
              />
            )}
            <Heatmap days={days} />
          </View>
          {retention.length > 0 && (
            <View style={styles.box}>
              <Text style={styles.section}>얼마나 기억하나</Text>
              <Text style={styles.muted}>
                익힌 단어를 다시 봤을 때 바로 맞힌 비율 (다시 보기까지 걸린 날)
              </Text>
              {retention.map((r) => (
                <Text key={r.label} style={styles.todayLine}>
                  {r.label}: {r.rate}% ({r.total}번)
                </Text>
              ))}
            </View>
          )}
          <View style={styles.box}>
            <Text style={styles.section}>다른 기기와 맞추기</Text>
            {email ? (
              <>
                <Text style={styles.muted}>
                  {email}
                  {lastSyncAt() &&
                    ` · 마지막 ${new Date(
                      lastSyncAt() as string,
                    ).toLocaleString()}`}
                </Text>
                {cloudNote && <Text style={styles.muted}>{cloudNote}</Text>}
                <Text style={styles.muted}>첫 화면을 당기면 바로 맞춰요</Text>
                <Button
                  title="로그아웃"
                  variant="plain"
                  onPress={async () => {
                    await signOut();
                    setEmail(null);
                    setCloudNote(null);
                    // 웹 매일 알림은 로그아웃하면 꺼집니다
                    setHour(getReminderHour());
                    setReminderNote(reminderHint);
                  }}
                />
              </>
            ) : (
              <>
                <Text style={styles.muted}>
                  로그인하면 iPhone 과 웹이 같은 단어장·복습 기록을 써요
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
          <View style={styles.box}>
            <Text style={styles.section}>하루 목표</Text>
            <Text style={styles.muted}>
              맞힌 문제마다 {XP_PER_CORRECT} XP. 공부한 날 7일마다 연속 보호권이
              1개 생겨요(최대 2개)
            </Text>
            <View style={styles.chips}>
              {DAILY_GOALS.map((xp) => (
                <Pressable
                  key={xp}
                  onPress={() => {
                    setDailyGoal(xp);
                    setGoal(xp);
                  }}
                  style={[styles.chip, xp === goal && styles.chipOn]}
                >
                  <Text
                    style={[styles.chipText, xp === goal && styles.chipTextOn]}
                  >
                    {xp} XP
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={styles.box}>
            <Text style={styles.section}>매일 알림</Text>
            <View style={styles.chips}>
              {[null, ...REMINDER_HOURS].map((hour) => (
                <Pressable
                  key={String(hour)}
                  onPress={() => chooseHour(hour)}
                  style={[styles.chip, hour === reminderHour && styles.chipOn]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      hour === reminderHour && styles.chipTextOn,
                    ]}
                  >
                    {hour === null ? "끄기" : `${hour}시`}
                  </Text>
                </Pressable>
              ))}
            </View>
            {reminderNote && <Text style={styles.muted}>{reminderNote}</Text>}
          </View>
          <View style={styles.row}>
            <Text style={styles.section}>내 단어장</Text>
            <Button
              title="+ 추가"
              variant="plain"
              onPress={() => router.push("/import")}
            />
          </View>
        </View>
      }
      ListEmptyComponent={
        <View style={styles.box}>
          <Text style={styles.section}>단어장을 만들어 볼까요</Text>
          <Text style={styles.muted}>
            웹에 게시한 Notion 페이지 링크를 넣으면 토글마다 단어장이 생기고,
            이후 새로 적은 단어도 자동으로 들어와요. 이 기기(브라우저)에 한 번만
            가져오면 돼요.
          </Text>
          <Button
            title="Notion 페이지 가져오기"
            onPress={() =>
              router.push({ pathname: "/import", params: { mode: "notion" } })
            }
          />
          <Button
            title="단어 붙여넣기"
            variant="plain"
            onPress={() => router.push("/import")}
          />
        </View>
      }
      renderItem={({ item }) => (
        <Pressable
          style={({ pressed }) => [styles.deck, pressed && styles.pressed]}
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
            <Text style={styles.deckTitle}>{item.title}</Text>
            <Text style={styles.muted}>
              {item.card_count}단어 · 새 {item.new_count ?? 0} · 배우는 중{" "}
              {item.learning_count ?? 0} · 익힘 {item.mastered_count ?? 0}
              {item.due_count ? ` · 오늘 복습 ${item.due_count}` : ""}
            </Text>
          </View>
        </Pressable>
      )}
    />
  );
}

// 오늘 얻은 XP 와 하루 목표
function GoalBar({ xp, goal }: { xp: number; goal: number }) {
  const reached = xp >= goal;
  return (
    <View style={styles.goal}>
      <View style={styles.iconLine}>
        <MaterialCommunityIcons
          name={reached ? "flag-checkered" : "flag-outline"}
          size={18}
          color={reached ? colors.correct : colors.text}
        />
        <Text style={styles.todayLine}>
          {reached ? "오늘 목표 달성!" : "오늘 목표"} {xp}/{goal} XP
        </Text>
      </View>
      <View style={styles.levelBar}>
        <View
          style={[
            styles.levelFill,
            reached && styles.goalFill,
            { width: `${Math.min(1, xp / goal) * 100}%` },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  goal: { gap: 6 },
  goalFill: { backgroundColor: colors.correct },
  iconLine: { flexDirection: "row", alignItems: "center", gap: 6 },
  page: { padding: 16, gap: 10 },
  header: { gap: 20, marginBottom: 4 },
  today: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 20,
    gap: 8,
  },
  todayTitle: { fontSize: 22, fontWeight: "700", color: colors.text },
  titleRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },
  levelText: { fontSize: 15, fontWeight: "700", color: colors.primary },
  levelBar: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.border,
    overflow: "hidden",
  },
  levelFill: {
    height: "100%",
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  deckText: { flex: 1, gap: 2 },
  todayLine: { fontSize: 16, color: colors.text },
  start: { marginTop: 8 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  section: { fontSize: 18, fontWeight: "700", color: colors.text },
  deck: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 16,
  },
  pressed: { opacity: 0.6 },
  box: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 20,
    gap: 8,
  },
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
  deckTitle: { fontSize: 16, fontWeight: "600", color: colors.text },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
});
