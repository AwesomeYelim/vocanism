import type { UserIdentity } from "@supabase/supabase-js";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/button";
import { confirm } from "@/components/confirm";
import { MethodLogo } from "@/components/login-button";
import { useScreenFit } from "@/components/screen-fit";
import { colors, column, GAP, radius } from "@/components/theme";
import { messageOf } from "@/error-message";
import {
  type Account as SignedIn,
  currentAccount,
  fetchSocials,
  knownSocials,
  linkedMethods,
  linkMethod,
  METHOD_NAMES,
  signOut,
  unlinkMethod,
} from "@/sync/login";

// 계정: 로그인 방법을 더 연결하거나 해제하고, 로그아웃합니다
export default function Account() {
  const { bottom } = useScreenFit();
  const [account, setAccount] = useState<SignedIn | null>(null);
  const [linked, setLinked] = useState<UserIdentity[] | null>(null);
  const [socials, setSocials] = useState(knownSocials);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const say = (e: unknown) => setMessage(messageOf(e));
  const load = useCallback(async () => {
    const signedIn = await currentAccount();
    // 주소로 바로 열었거나 그사이 로그인이 풀렸으면 로그인 화면으로
    if (!signedIn) return router.replace("/login");
    setAccount(signedIn);
    setLinked(await linkedMethods());
  }, []);
  useEffect(() => {
    load().catch(say);
    fetchSocials()
      .then(setSocials)
      .catch(() => undefined);
  }, [load]);

  const run = async (task: () => Promise<unknown>) => {
    setBusy(true);
    setMessage(null);
    try {
      await task();
      await load();
    } catch (e) {
      say(e);
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    await signOut();
    router.back();
  };

  return (
    <ScrollView
      contentContainerStyle={[styles.page, { paddingBottom: 16 + bottom }]}
    >
      <View style={styles.box}>
        <Text style={styles.section}>내 계정</Text>
        <Text style={styles.line}>{account?.label ?? " "}</Text>
      </View>
      <View style={styles.box}>
        <Text style={styles.section}>로그인 방법</Text>
        <Text style={styles.muted}>
          여러 방법을 연결해 두면 어느 것으로 로그인해도 같은 단어가 나와요.
        </Text>
        {linked?.map((identity) => {
          const name = METHOD_NAMES[identity.provider] ?? identity.provider;
          return (
            <View key={identity.identity_id} style={styles.row}>
              <MethodLogo method={identity.provider} />
              <View style={styles.flex}>
                <Text style={styles.line}>{name}</Text>
                {!!identity.identity_data?.email && (
                  <Text style={styles.muted}>
                    {identity.identity_data.email}
                  </Text>
                )}
              </View>
              {/* 이메일은 여기서 해제해도 비밀번호가 남아 로그인이 되므로 단추를 보여 주지 않습니다 */}
              {linked.length > 1 && identity.provider !== "email" && (
                <Button
                  title="연결 해제"
                  variant="danger"
                  disabled={busy}
                  onPress={() =>
                    confirm(
                      "연결 해제",
                      `앞으로 ${name}로는 이 계정에 로그인할 수 없어요. 연결을 해제할까요?`,
                      "해제",
                      () => run(() => unlinkMethod(identity)),
                    )
                  }
                />
              )}
            </View>
          );
        })}
        {linked &&
          socials
            .filter((s) => !linked.some((i) => i.provider === s))
            .map((social) => (
              <Button
                key={social}
                title={`${METHOD_NAMES[social]} 연결하기`}
                icon="plus"
                variant="plain"
                disabled={busy}
                onPress={() => run(() => linkMethod(social))}
              />
            ))}
        {message && <Text style={styles.line}>{message}</Text>}
      </View>
      <Button title="로그아웃" variant="plain" onPress={leave} />
      <Text style={styles.muted}>
        로그아웃해도 단어와 기록은 지워지지 않고, 다시 로그인하면 나와요.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { ...column, padding: GAP, gap: 14 },
  box: {
    backgroundColor: colors.surface,
    borderRadius: radius.box,
    borderWidth: 2,
    borderColor: colors.border,
    padding: GAP,
    gap: 10,
  },
  section: { fontSize: 18, fontWeight: "700", color: colors.text },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 },
  line: { fontSize: 16, color: colors.text },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
});
