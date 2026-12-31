import { DarkTheme } from "expo-router";

// 앱의 색: 짙은 남색 우주, 별빛 노랑, 크림색 글. 화면의 색은 모두 여기서 고릅니다.
// 3D 모양(game/models.js)과 웹 껍데기(public/index.html)도 같은 색을 씁니다
export const colors = {
  background: "#070a1c",
  // 칸. 뒤의 별이 비치지 않게 불투명합니다
  surface: "#151b3b",
  border: "#2a3262",
  text: "#f6f1e6",
  muted: "#a7b0d3",
  // 별빛: 큰 단추와 지금 고른 것
  primary: "#ffd069",
  // 노란 바탕 위에 쓰는 글씨
  onPrimary: "#171c3a",
  // 고른 줄·누른 칸·스피커 단추의 바탕
  primarySoft: "#2b3264",
  // 우주 위에 바로 놓는 반투명 단추
  glass: "#a7b8ff24",
  // 보기 단추(밝은 크림색)와 그 글씨
  option: "#f6f1e6",
  optionText: "#171c3a",
  // 아직 누를 수 없는 단추(바탕, 글씨)
  off: "#2a3056",
  offText: "#8a93bb",
  // 아직 없는 것, 덜 중요한 아이콘
  idle: "#7f89b5",
  // 배우는 중 / 맞음
  correct: "#7fd8c4",
  // 틀림. 어두운 바탕 위의 글씨이자 밝은 단추의 바탕
  wrong: "#ff9c86",
  dangerSoft: "#4d2438",
  warnSoft: "#3a3222",
};

// 칸의 모양도 여기서 고릅니다. 화면 가장자리와 칸 안쪽은 어디서나 GAP 만큼 비워 글의 왼쪽 끝이 맞습니다
export const GAP = 16;
export const radius = {
  // 큰 칸
  box: 22,
  // 목록의 한 줄, 보기
  item: 18,
  // 글을 쓰는 칸, 칸 안의 작은 칸
  input: 12,
};
// 넓은 화면(PC)에서 글과 단추가 화면 끝까지 늘어나지 않게 가운데에 모읍니다(뒤의 우주는 화면을 다 씁니다)
export const column = {
  width: "100%",
  maxWidth: 640,
  alignSelf: "center",
} as const;
// 우주 위에 칸 없이 바로 쓰는 글이 별빛에 묻히지 않게 두르는 그림자
export const onSky = {
  textShadowColor: "#070a1c",
  textShadowOffset: { width: 0, height: 0 },
  textShadowRadius: 12,
} as const;
// 화면 이동기(머리 줄과 화면의 바탕)의 색. 바탕을 비워 두어 웹에서는 뒤의 우주가 보입니다
export const navigation = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.primary,
    background: "transparent",
    card: "transparent",
    text: colors.text,
    border: "transparent",
  },
};
