// 앱의 색 "새벽 바다": 남색 바다, 살구빛 화산, 크림색 용암. 화면의 색은 모두 여기서 고릅니다.
// 섬 그림(art/index.html)과 3D 모양(game/models.js)도 같은 색을 씁니다
export const colors = {
  background: "#f6f4f0",
  surface: "#ffffff",
  border: "#e8e3da",
  text: "#1c2a40",
  muted: "#626b7c",
  // 바다: 주된 단추와 지금 고른 것
  primary: "#26486f",
  // 도톰한 단추의 옆면(앞면보다 한 단계 어두운 색)
  primaryEdge: "#152f4e",
  primarySoft: "#e5ebf2",
  // 화산: 차오르는 막대와 그림의 강조. 밝은 색이라 위에 흰 글씨를 쓰지 않습니다
  accent: "#ff8d76",
  accentSoft: "#ffebe4",
  // 옅은 살구 바탕 위에 쓰는 글씨
  accentText: "#a2432f",
  // 용암(불씨 안쪽)
  cream: "#ffe8cd",
  // 배경 그림의 하늘과 바다(먼 쪽 → 가까운 쪽), 모래와 풀밭
  sky: ["#d6e3ef", "#fbf1e7"],
  sea: ["#bcd3e6", "#7fa6cb"],
  sand: "#f8e6c8",
  grass: "#b3cfa3",
  // 아직 누를 수 없는 단추(앞면, 옆면, 글씨)
  off: "#a8b6c5",
  offEdge: "#8c9db0",
  offText: "#a7abb5",
  // 고르지 않은 탭의 아이콘(몸통, 강조)
  idle: "#8a92a1",
  idleSoft: "#d3d8e0",
  correct: "#2b8560",
  correctSoft: "#ddf0e6",
  // 옅은 초록·빨강 바탕 위에 쓰는 글씨
  correctText: "#1f6b4d",
  wrong: "#be3a4a",
  wrongSoft: "#fbe3e5",
  wrongText: "#9c2a3b",
  dangerSoft: "#fbe3e5",
  dangerEdge: "#f0c8cc",
  warnSoft: "#fff1d6",
  // 연속 일수·콤보(불씨) · 왕관과 레벨(별) · 연속 보호권(튜브)
  streak: "#c84f36",
  gold: "#e8a23c",
  freeze: "#3f7fb0",
};

// 칸의 모양도 여기서 고릅니다. 화면 가장자리와 칸 안쪽은 어디서나 GAP 만큼 비워 글의 왼쪽 끝이 맞습니다
export const GAP = 16;
export const radius = {
  // 테두리가 있는 큰 칸, 문제 카드
  box: 20,
  // 단추, 목록의 한 줄, 보기
  item: 16,
  // 글을 쓰는 칸, 칸 안의 작은 칸
  input: 12,
};
// 넓은 화면(PC)에서 글과 단추가 화면 끝까지 늘어나지 않게 가운데에 모읍니다(복습 3D 와 레슨 길은 화면을 다 씁니다)
export const column = {
  width: "100%",
  maxWidth: 640,
  alignSelf: "center",
} as const;
