import type {
  OAuthResponse,
  SignInWithOAuthCredentials,
  User,
  UserIdentity,
} from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";

import { releaseDatabase } from "@/db/leave";
import { beforeSignOut } from "@/review/reminder";
import { getSetting, removeSetting, setSetting } from "@/settings";
import { leaveAccount } from "@/sync/account-db";
import { supabase, SUPABASE_KEY, SUPABASE_URL } from "@/sync/supabase";

// 그 회사 화면에 다녀오는 로그인. 적힌 순서대로 단추를 보여 줍니다
const SOCIALS = ["kakao", "google", "apple"] as const;
export type Social = (typeof SOCIALS)[number];
export const METHOD_NAMES: Record<string, string> = {
  kakao: "카카오",
  google: "Google",
  apple: "Apple",
  email: "이메일",
};

// 로그인 서버(Supabase)에 켜 둔 방법만 보여 줍니다. 서버에서 켜면 앱을 다시 배포하지 않아도 단추가 나옵니다.
// 답을 받기 전이나 인터넷이 없을 때는 지난번에 받은 목록을 씁니다
const KNOWN = "login:socials";
export const knownSocials = () => {
  const known = (getSetting(KNOWN) ?? "google").split(",");
  return SOCIALS.filter((s) => known.includes(s));
};
export async function fetchSocials() {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
    headers: { apikey: SUPABASE_KEY },
  });
  const { external } = await res.json();
  const on = SOCIALS.filter((s) => external[s]);
  setSetting(KNOWN, on.join(","));
  return on;
}

// 지난번에 고른 방법. 다른 방법으로 들어가면 새 계정이 생길 수 있어 로그인 화면에 표시합니다
const LAST = "login:last";
export const lastMethod = () => getSetting(LAST);
// 로그인이 아니라 지금 계정에 방법을 하나 더 이으러 나갔다는 표시
const LINKING = "login:linking";

// 로그인 서버가 주는 영어 오류를 화면에 보여 줄 말로 바꿉니다. 모르는 것은 원인을 찾을 수 있게 원문 그대로 둡니다
const ERRORS: Record<string, string> = {
  invalid_credentials: "이메일이나 비밀번호가 맞지 않아요",
  access_denied: "로그인을 취소했어요",
  identity_already_exists:
    "이미 다른 vocanism 계정에 이어진 로그인이에요. 그 방법으로 로그인하면 그 계정이 열려요",
  manual_linking_disabled: "로그인 방법 잇기가 아직 켜져 있지 않아요",
};
const failure = (code?: string | null, message?: string | null) =>
  new Error(ERRORS[code ?? ""] ?? message ?? "로그인 서버가 답하지 않아요");

// 이메일·비밀번호 로그인. 전에 만든 계정만 됩니다.
// 새로 가입하는 것은 확인 메일을 보낼 수 있게 된 뒤에 엽니다(확인하지 않으면 남의 이메일로 계정을 먼저 만들어 둘 수 있음)
export async function signIn(email: string, password: string) {
  setSetting(LAST, "email");
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw failure(error.code, error.message);
}

export function signInWith(social: Social) {
  setSetting(LAST, social);
  removeSetting(LINKING);
  return visit(social, (c) => supabase.auth.signInWithOAuth(c));
}

// 지금 계정에 로그인 방법을 하나 더 잇습니다. 어느 방법으로 들어와도 같은 단어가 나옵니다
export function linkMethod(social: Social) {
  setSetting(LINKING, social);
  return visit(social, (c) => supabase.auth.linkIdentity(c));
}

// 지금 계정에 이어진 로그인 방법들
export async function linkedMethods() {
  const { data, error } = await supabase.auth.getUserIdentities();
  if (error) throw failure(error.code, error.message);
  return data.identities;
}

export async function unlinkMethod(identity: UserIdentity) {
  const { error } = await supabase.auth.unlinkIdentity(identity);
  if (error) throw failure(error.code, error.message);
}

// 카카오·Google·Apple 화면에 다녀옵니다. 웹은 페이지가 넘어갔다가 /app?code=… 로 돌아와 finishRedirect 가 마무리하고,
// 폰 앱은 앱 안 브라우저로 열어 돌아온 code 로 바로 끝냅니다. 폰 앱에서 끝났으면 true
async function visit(
  provider: Social,
  start: (credentials: SignInWithOAuthCredentials) => Promise<OAuthResponse>,
) {
  const web = Platform.OS === "web";
  const redirectTo = web
    ? `${window.location.origin}/app`
    : Linking.createURL("login");
  const { data, error } = await start({
    provider,
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      // 같이 쓰는 기기에서 앞 사람 계정으로 묻지 않고 들어가지 않게 계정을 고르게 합니다(Apple 은 이 값이 없음)
      queryParams:
        provider === "apple" ? undefined : { prompt: "select_account" },
    },
  });
  if (error || !data.url) throw failure(error?.code, error?.message);
  if (web) {
    // 돌아온 화면이 저장소를 바로 열 수 있게 먼저 놓습니다
    await releaseDatabase();
    window.location.assign(data.url);
    return false;
  }
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== "success") return false;
  await exchangeCode(new URL(result.url).searchParams);
  return true;
}

// 웹: 다녀온 주소(?code= 또는 ?error_description=)를 로그인으로 바꾸고,
// 다시 열 때 또 시도하지 않게 주소에서 지웁니다(화면 이동기가 처음 주소를 다시 쓰므로 이동기로 지움).
// 돌아오는 곳이 첫 화면이라 첫 화면이 부릅니다. 로그인되면 _layout 의 구독이 그 계정 저장소로 바꿉니다.
// 돌아온 것이 아니면 null, 맞으면 화면에 보여 줄 말(없으면 빈 글)을 돌려줍니다
// 로그인되는 순간 계정 저장소로 바뀌며 첫 화면이 새로 그려져 또 부르므로, 같은 주소는 한 번만 처리합니다
let finished: string | null = null;
export async function finishRedirect() {
  if (Platform.OS !== "web") return null;
  const { search } = window.location;
  const params = new URLSearchParams(search);
  if (!params.has("code") && !params.has("error_description")) return null;
  if (finished === search) return null;
  finished = search;
  const linked = getSetting(LINKING);
  removeSetting(LINKING);
  try {
    await exchangeCode(params);
    return linked ? `이제 ${METHOD_NAMES[linked]}로도 로그인할 수 있어요` : "";
  } finally {
    router.setParams({
      code: undefined,
      error: undefined,
      error_code: undefined,
      error_description: undefined,
    });
  }
}

async function exchangeCode(params: URLSearchParams) {
  if (params.has("error_description"))
    throw failure(
      params.get("error_code") ?? params.get("error"),
      params.get("error_description"),
    );
  const { error } = await supabase.auth.exchangeCodeForSession(
    params.get("code") ?? "",
  );
  if (error) throw failure(error.code, error.message);
}

// 지금 로그인한 계정. 이메일을 주지 않는 로그인도 있어 없으면 이름을 보여 줍니다
export type Account = { id: string; label: string };
const toAccount = (user?: User): Account | null =>
  user
    ? {
        id: user.id,
        label: user.email || user.user_metadata.name || "이름 없는 계정",
      }
    : null;
export async function currentAccount() {
  const { data } = await supabase.auth.getSession();
  return toAccount(data.session?.user);
}
// 지금 계정을 알려 주고, 로그인·로그아웃할 때마다(다른 탭에서 한 것도) 다시 알려 줍니다
export function watchAccount(onChange: (account: Account | null) => void) {
  const { data } = supabase.auth.onAuthStateChange((_event, session) =>
    onChange(toAccount(session?.user)),
  );
  return () => data.subscription.unsubscribe();
}

// 로그아웃해도 이 기기의 단어·기록은 그대로 둡니다.
// 이 기기만 로그아웃합니다(기본값은 같은 계정의 모든 기기라, 다른 기기가 한 시간 안에 로그인이 풀림).
// local 은 서버에 닿지 않아도 이 기기 세션을 먼저 지웁니다
export async function signOut() {
  // 웹은 이 기기 매일 알림도 끕니다(로그인한 계정 것이라). 못 꺼도 로그아웃은 합니다
  await beforeSignOut().catch(() => undefined);
  // 먼저 적어 둬야 _layout 이 저절로 풀린 로그인과 구분해 손님 저장소로 바꿉니다
  leaveAccount();
  await supabase.auth.signOut({ scope: "local" });
  removeSetting("sync:lastAt");
}
