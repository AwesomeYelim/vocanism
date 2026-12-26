import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, Text } from "react-native";
import Svg, { Path } from "react-native-svg";

import { Pressable } from "@/components/pressable";
import { colors } from "@/components/theme";
import type { Social } from "@/sync/login";

// 회사마다 정해 둔 색·로고·글을 지켜야 해서 앱의 다른 단추와 모양이 다릅니다. 바꾸기 전에 규정을 확인하세요
// 카카오: https://developers.kakao.com/docs/latest/ko/kakaologin/design-guide
// Google: https://developers.google.com/identity/branding-guidelines
const LOOK: Record<
  Social,
  { title: string; face: string; line: string; text: string }
> = {
  kakao: {
    title: "카카오 로그인",
    face: "#FEE500",
    line: "#FEE500",
    text: "rgba(0, 0, 0, 0.85)",
  },
  google: {
    title: "Google 계정으로 로그인",
    face: "#FFFFFF",
    line: "#747775",
    text: "#1F1F1F",
  },
  apple: {
    title: "Apple로 로그인",
    face: "#000000",
    line: "#000000",
    text: "#FFFFFF",
  },
};

export function LoginButton({
  social,
  onPress,
  disabled,
}: {
  social: Social;
  onPress: () => void;
  disabled?: boolean;
}) {
  const look = LOOK[social];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: look.face, borderColor: look.line },
        (pressed || disabled) && styles.dim,
      ]}
    >
      <MethodLogo method={social} appleColor={look.text} />
      <Text style={[styles.title, { color: look.text }]}>{look.title}</Text>
    </Pressable>
  );
}

// 로그인 방법의 로고(이메일은 봉투)
export function MethodLogo({
  method,
  appleColor = colors.text,
}: {
  method: string;
  appleColor?: string;
}) {
  if (method === "kakao")
    return (
      <Svg width={20} height={20} viewBox="0 0 18 18">
        <Path
          fill="#000000"
          d="M9 .6C4.029.6 0 3.713 0 7.552c0 2.388 1.558 4.493 3.932 5.745l-.999 3.648c-.088.322.28.579.563.392l4.377-2.889c.37.036.745.057 1.127.057 4.971 0 9-3.113 9-6.953C18 3.713 13.971.6 9 .6"
        />
      </Svg>
    );
  if (method === "google")
    return (
      <Svg width={20} height={20} viewBox="0 0 18 18">
        <Path
          fill="#4285F4"
          d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z"
        />
        <Path
          fill="#34A853"
          d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z"
        />
        <Path
          fill="#FBBC05"
          d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z"
        />
        <Path
          fill="#EA4335"
          d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z"
        />
      </Svg>
    );
  return (
    <MaterialCommunityIcons
      name={method === "apple" ? "apple" : "email-outline"}
      size={22}
      color={method === "apple" ? appleColor : colors.muted}
    />
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  dim: { opacity: 0.6 },
  title: { fontSize: 16, fontWeight: "600" },
});
