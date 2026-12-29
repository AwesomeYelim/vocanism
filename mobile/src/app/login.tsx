import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { Button } from "@/components/button";
import { LoginButton } from "@/components/login-button";
import { Pressable } from "@/components/pressable";
import { useScreenFit } from "@/components/screen-fit";
import { colors, column, GAP, radius } from "@/components/theme";
import { countWords } from "@/db/repo";
import { useDb } from "@/db/shared-db";
import { messageOf } from "@/error-message";
import { chooseGuestWords, dbOwner } from "@/sync/account-db";
import {
  fetchSocials,
  knownSocials,
  lastMethod,
  signIn,
  signInWith,
} from "@/sync/login";

// 로그인 화면. 로그인하면 그 계정의 기기 저장소로 바뀌고(_layout), 첫 화면이 서버와 맞춥니다
export default function Login() {
  const db = useDb();
  const { bottom } = useScreenFit();
  const [socials, setSocials] = useState(knownSocials);
  const [last] = useState(lastMethod);
  // 로그인하지 않고 이 기기에 모아 둔 단어. 같이 쓰는 기기면 다른 사람 것일 수 있어 넣을지 고르게 합니다
  const [guestWords, setGuestWords] = useState(0);
  const [take, setTake] = useState(true);
  const [byEmail, setByEmail] = useState(last === "email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    fetchSocials()
      .then(setSocials)
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    // 로그인이 저절로 풀린 것이면 계정 저장소가 그대로 열려 있어 물을 것이 없습니다
    countWords(db).then((n) => setGuestWords(dbOwner(db) ? 0 : n));
  }, [db]);

  const ready = /.+@.+\..+/.test(email.trim()) && password.length >= 6;

  // 웹의 카카오·Google 은 여기서 그 회사 화면으로 넘어가고(false), 돌아오면 첫 화면에서 로그인이 끝납니다
  const run = (login: () => Promise<boolean | void>) => async () => {
    setBusy(true);
    setMessage(null);
    if (guestWords) chooseGuestWords(take ? "add" : "leave");
    try {
      if ((await login()) !== false) router.back();
    } catch (e) {
      setMessage(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.flex}>
      <ScrollView
        contentContainerStyle={[styles.page, { paddingBottom: 16 + bottom }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.muted}>
          로그인하면 iPhone 과 웹이 같은 단어장·복습 기록을 써요. 로그인하지
          않아도 이 기기에서는 지금처럼 쓸 수 있어요.
        </Text>
        {guestWords > 0 && (
          <Pressable
            sfx="flip"
            accessibilityRole="checkbox"
            accessibilityState={{ checked: take }}
            onPress={() => setTake(!take)}
            style={styles.guest}
          >
            <MaterialCommunityIcons
              name={take ? "checkbox-marked" : "checkbox-blank-outline"}
              size={24}
              color={take ? colors.primary : colors.muted}
            />
            <View style={styles.flex}>
              <Text style={[styles.label, styles.guestTitle]}>
                모아 둔 단어 {guestWords.toLocaleString()}개를 내 계정에 넣기
              </Text>
              <Text style={styles.muted}>
                다른 사람이 모은 단어라면 꺼 주세요. 이 기기에 그대로 남아요.
              </Text>
            </View>
          </Pressable>
        )}
        {socials.map((social) => (
          <View key={social} style={styles.method}>
            <LoginButton
              social={social}
              onPress={run(() => signInWith(social))}
              disabled={busy}
            />
            {last === social && (
              <Text style={styles.last}>지난번에 이 방법으로 로그인했어요</Text>
            )}
          </View>
        ))}
        {byEmail ? (
          <>
            <Text style={styles.label}>이메일</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
            />
            <Text style={styles.label}>비밀번호</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="password"
              textContentType="password"
            />
            <Button
              title={busy ? "확인 중…" : "로그인"}
              onPress={run(() => signIn(email.trim(), password))}
              disabled={busy || !ready}
            />
          </>
        ) : (
          <Pressable
            sfx="open"
            onPress={() => setByEmail(true)}
            style={styles.more}
          >
            <Text style={styles.moreText}>이메일로 로그인</Text>
          </Pressable>
        )}
        {message && <Text style={styles.message}>{message}</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { ...column, padding: GAP, gap: 12 },
  guest: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: GAP,
    borderRadius: radius.box,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  method: { gap: 4 },
  last: { color: colors.muted, fontSize: 13, textAlign: "center" },
  more: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  moreText: { fontSize: 15, fontWeight: "600", color: colors.muted },
  // 왼쪽 네모(24)와 첫 줄의 높이를 맞춥니다
  guestTitle: { lineHeight: 24 },
  // 아래 칸의 이름이라, 위 칸보다 아래 칸에 더 붙입니다
  label: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.text,
    marginBottom: -4,
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.input,
    padding: 12,
    fontSize: 16,
    color: colors.text,
  },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  message: { fontSize: 15, color: colors.text },
});
