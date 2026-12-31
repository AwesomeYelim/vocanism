// 별자리 모양. 저장하지 않고 단어의 id 로 그때그때 정하므로 어느 기기에서나, 언제 열어도 같은 모양입니다

export type Spot = { x: number; y: number };

// 글자마다 정해진 0~1
function chance(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++)
    h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  // 끝 글자만 다른 id 도 고르게 흩어지게 한 번 더 섞습니다
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

// 앞 별과 옆으로 적어도 이만큼 떨어집니다(별이 한 줄로 서 보이지 않게)
const SWAY = 0.55;

// 별의 자리(가로·세로 -1~1). 위에서부터 한 높이에 하나씩만 두어 옆에 적는 단어가 서로 겹치지 않습니다
export function layout(ids: string[]): Spot[] {
  let before = 0;
  return ids.map((id, i) => {
    let x = chance(id) * 2 - 1;
    if (i > 0 && Math.abs(x - before) < SWAY)
      x = before + (before > 0 ? -1 : 1) * (SWAY + Math.abs(x) * 0.5);
    before = x;
    return { x, y: ids.length > 1 ? 1 - (2 * i) / (ids.length - 1) : 0 };
  });
}

// 별을 잇는 선(별 번호 둘씩). 이미 이은 별에서 가장 가까운 별을 하나씩 이어 갑니다
export function joints(spots: Spot[]) {
  const pairs: [number, number][] = [];
  const left = spots.map((_, i) => i).slice(1);
  const joined = spots.length ? [0] : [];
  while (left.length) {
    let best = { from: 0, to: 0, far: Infinity };
    for (const from of joined)
      for (const to of left) {
        const far = Math.hypot(
          spots[from].x - spots[to].x,
          spots[from].y - spots[to].y,
        );
        if (far < best.far) best = { from, to, far };
      }
    pairs.push([best.from, best.to]);
    joined.push(best.to);
    left.splice(left.indexOf(best.to), 1);
  }
  return pairs;
}
