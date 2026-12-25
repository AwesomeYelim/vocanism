import { router } from "expo-router";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
} from "react-native";

import { Button } from "@/components/button";
import { colors } from "@/components/theme";
import { signIn, signInWithGoogle, signUp } from "@/sync/sync";

// 이메일·비밀번호 로그인. 로그인하면 그 계정의 기기 저장소로 바뀌고(_layout), 첫 화면이 서버와 맞춥니다
export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const ready = /.+@.+\..+/.test(email.trim()) && password.length >= 6;

  const run = (auth: typeof signIn) => async () => {
    setBusy(true);
    setMessage(null);
    try {
      await auth(email.trim(), password);
      router.back();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setBusy(true);
    setMessage(null);
    try {
      // 웹은 여기서 Google 화면으로 넘어가고, 돌아오면 첫 화면에서 로그인이 끝납니다
      if (await signInWithGoogle()) router.back();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.flex}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <Text style={styles.muted}>
          로그인하면 iPhone 과 웹(vocanism.vercel.app/app)이 같은 단어장·복습 기록을
          써요. 로그인하지 않아도 이 기기에서는 지금처럼 쓸 수 있어요.
        </Text>
        <Button
          title="Google 로 계속하기"
          icon="google"
          variant="plain"
          onPress={google}
          disabled={busy}
        />
        <Text style={styles.or}>또는 이메일로</Text>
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
        <Text style={styles.label}>비밀번호 (6자 이상)</Text>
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
          onPress={run(signIn)}
          disabled={busy || !ready}
        />
        <Button
          title="처음이면 가입하기"
          variant="plain"
          onPress={run(signUp)}
          disabled={busy || !ready}
        />
        {message && <Text style={styles.message}>{message}</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { padding: 16, gap: 10 },
  label: { fontSize: 15, fontWeight: "600", color: colors.text, marginTop: 6 },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    color: colors.text,
  },
  or: { color: colors.muted, fontSize: 13, textAlign: "center", marginTop: 6 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  message: { fontSize: 15, color: colors.text, marginTop: 6 },
});
