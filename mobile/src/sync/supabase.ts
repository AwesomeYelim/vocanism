import "react-native-url-polyfill/auto";
import "expo-sqlite/localStorage/install";

import { createClient } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";

// 로그인과 기기 간 동기화용 Supabase. 공개(publishable) 키라 앱에 넣어도 되고,
// 데이터는 표마다 "내 것만" 규칙(RLS, supabase/migrations/001_init.sql)으로 지켜집니다
export const SUPABASE_URL = "https://psbetvimhdordxdvftes.supabase.co";
export const SUPABASE_KEY = "sb_publishable_BNpXkcfWr4ZAc3eJXVRQLA_bkNxeI0B";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    // 로그인 상태는 기기 안(브라우저는 localStorage, 폰은 SQLite 저장소)에 둡니다
    storage: globalThis.localStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    // 카카오·Google 로그인은 돌아온 주소의 code 를 로그인으로 바꾸는 방식(PKCE)입니다(login.ts)
    flowType: "pkce",
  },
});

// 폰 앱은 화면에 떠 있을 때만 로그인 토큰을 갱신합니다
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (state) => {
    if (state === "active") supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
