import Svg, { Circle, Ellipse, Path } from "react-native-svg";

// 보스전의 괴물 "깜빡이": 외운 단어를 깜빡하게 만드는, 늘 졸린 눈의 괴물(직접 그린 그림)
export function BossMonster({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      {/* 뿔과 발 */}
      <Path
        d="M32 34 C 22 28, 16 16, 20 4 C 30 8, 42 14, 48 24 Z"
        fill="#ffe8cd"
      />
      <Path
        d="M88 34 C 98 28, 104 16, 100 4 C 90 8, 78 14, 72 24 Z"
        fill="#ffe8cd"
      />
      <Ellipse cx={40} cy={110} rx={16} ry={8} fill="#5f5a80" />
      <Ellipse cx={80} cy={110} rx={16} ry={8} fill="#5f5a80" />
      {/* 몸통과 배 */}
      <Path
        d="M60 18 C 94 18, 112 44, 110 72 C 108 98, 88 110, 60 110 C 32 110, 12 98, 10 72 C 8 44, 26 18, 60 18 Z"
        fill="#837da6"
      />
      <Ellipse cx={60} cy={88} rx={30} ry={18} fill="#b4afcf" />
      {/* 눈: 졸린 눈꺼풀이 반쯤 덮고 있습니다 */}
      <Circle cx={42} cy={54} r={15} fill="#ffffff" />
      <Circle cx={78} cy={54} r={15} fill="#ffffff" />
      <Circle cx={45} cy={59} r={6} fill="#1c2a40" />
      <Circle cx={75} cy={59} r={6} fill="#1c2a40" />
      <Path d="M26 53 A 16 16 0 0 1 58 53 Z" fill="#5f5a80" />
      <Path d="M62 53 A 16 16 0 0 1 94 53 Z" fill="#5f5a80" />
      {/* 하품하는 입과 이빨 */}
      <Ellipse cx={60} cy={84} rx={15} ry={10} fill="#3a3556" />
      <Path d="M50 77 L 54 84 L 58 75 Z" fill="#ffffff" />
      <Path d="M62 75 L 66 84 L 70 77 Z" fill="#ffffff" />
    </Svg>
  );
}
