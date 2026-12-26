import type { ReactNode } from "react";
import Svg, { Circle, Path } from "react-native-svg";

// 직접 그린 아이콘. 보카노와 같은 둥근 모서리에 색은 둘뿐입니다(a 가 몸통, b 가 강조).
// 아래 탭과 숫자 칸처럼 앱의 얼굴이 되는 곳에 쓰고, 뒤로·목록 같은 흔한 단추는 MaterialCommunityIcons 를 그대로 씁니다
const DRAW = {
  home: (a: string, b: string) => (
    <>
      <Path
        d="M16 5.5L27 14.5V25A2.5 2.5 0 0 1 24.5 27.5H7.5A2.5 2.5 0 0 1 5 25V14.5Z"
        fill={a}
        stroke={a}
        strokeWidth={3}
        strokeLinejoin="round"
      />
      <Path d="M12.5 29V21A3.5 3.5 0 0 1 19.5 21V29Z" fill={b} />
    </>
  ),
  // 바다 위의 보카노
  island: (a: string, b: string) => (
    <>
      <Path
        d="M12.6 11.5C13.2 10.4 14 10 15 10H17C18 10 18.8 10.4 19.4 11.5L26 23.5H6Z"
        fill={a}
        stroke={a}
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
      <Path
        d="M12 12.5L16 18L20 12.5C19.3 10.6 18.5 9.5 17 9.5H15C13.5 9.5 12.7 10.6 12 12.5Z"
        fill={b}
      />
      <Circle cx={16} cy={5} r={2.2} fill={b} />
      <Path
        d="M3 28C5.2 26.3 7.4 26.3 9.6 28S14 29.7 16.2 28S20.6 26.3 22.8 28S27 29.7 29 28"
        fill="none"
        stroke={a}
        strokeWidth={2.6}
        strokeLinecap="round"
      />
    </>
  ),
  // 뿌리를 내린 새싹
  root: (a: string, b: string) => (
    <>
      <Path d="M16 16C16 10 11.5 6.5 5 6.5C5 13 9 16.5 16 16Z" fill={b} />
      <Path d="M16 14C16 8.5 20.5 5 27 5C27 11 23 14.5 16 14Z" fill={a} />
      <Path
        d="M16 12V27M16 19.5C16 23 12.5 24 9 27.5M16 19.5C16 23 19.5 24 23 27.5"
        fill="none"
        stroke={a}
        strokeWidth={2.9}
        strokeLinecap="round"
      />
    </>
  ),
  bubble: (a: string, b: string) => (
    <>
      <Path
        d="M9 5H23A5 5 0 0 1 28 10V17A5 5 0 0 1 23 22H16L10 27.5V22H9A5 5 0 0 1 4 17V10A5 5 0 0 1 9 5Z"
        fill={a}
        stroke={a}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
      <Circle cx={11.5} cy={13.5} r={2.3} fill={b} />
      <Circle cx={20.5} cy={13.5} r={2.3} fill={b} />
    </>
  ),
  flag: (a: string, b: string) => (
    <>
      <Path
        d="M9.5 6.5H25.5L22 12.2L25.5 18H9.5Z"
        fill={b}
        stroke={b}
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
      <Path d="M8 5V28" stroke={a} strokeWidth={3.2} strokeLinecap="round" />
    </>
  ),
  // 로고의 불씨
  spark: (a: string, b: string) => (
    <>
      <Path
        d="M16 2.5C21.5 10 25.5 14.5 25.5 20C25.5 25.5 21.3 29.5 16 29.5S6.5 25.5 6.5 20C6.5 14.5 10.5 10 16 2.5Z"
        fill={a}
      />
      <Path
        d="M16 15C18.4 18 20 20 20 22.3C20 24.7 18.2 26.3 16 26.3S12 24.7 12 22.3C12 20 13.6 18 16 15Z"
        fill={b}
      />
    </>
  ),
  star: (a: string, b: string) => (
    <>
      <Path
        d="M16 4.5L19.5 11.7L27.4 12.8L21.7 18.4L23 26.3L16 22.6L9 26.3L10.3 18.4L4.6 12.8L12.5 11.7Z"
        fill={a}
        stroke={a}
        strokeWidth={3}
        strokeLinejoin="round"
      />
      <Path
        d="M12.5 17.5C13.3 19.7 18.7 19.7 19.5 17.5"
        fill="none"
        stroke={b}
        strokeWidth={2.4}
        strokeLinecap="round"
      />
    </>
  ),
  // 빠진 하루를 구해 주는 튜브
  buoy: (a: string, b: string) => (
    <>
      <Circle
        cx={16}
        cy={16}
        r={9.5}
        fill="none"
        stroke={a}
        strokeWidth={7.5}
      />
      <Path
        d="M16 2.8V10M16 22V29.2M2.8 16H10M22 16H29.2"
        stroke={b}
        strokeWidth={5}
      />
    </>
  ),
  check: (a: string, b: string) => (
    <>
      <Circle cx={16} cy={16} r={13} fill={a} />
      <Path
        d="M10 16.5L14.3 20.8L22.5 12"
        fill="none"
        stroke={b}
        strokeWidth={3.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
} satisfies Record<string, (a: string, b: string) => ReactNode>;

export type BrandIconName = keyof typeof DRAW;

export function BrandIcon({
  name,
  size,
  color,
  accent,
}: {
  name: BrandIconName;
  size: number;
  color: string;
  accent: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      {DRAW[name](color, accent)}
    </Svg>
  );
}
