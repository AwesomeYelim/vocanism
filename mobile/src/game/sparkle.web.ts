// 맞힌 자리에서 터지는 별 반짝이. 단어를 낚을 때 튀는 별 조각(space-world.ts 의 splash)과 같은 모양, 색, 움직임입니다.
// 3D 장면은 글과 단추의 뒤에 있어서, 단추 위의 반짝이는 맨 앞에 투명한 판(public/index.html 의 #sparkle)을 깔아 그립니다

const COLORS = ["#ffd069", "#fff3d0", "#ffd069"];
const COUNT = 36;
const LIFE = 1.15;
// 장면의 길이 1 이 화면에서 차지하는 점 수
const UNIT = 120;
const GRAVITY = 4.4 * UNIT;

// 통통한 네 갈래 별(models.js 의 starShape 와 같은 식)
function starPath() {
  const path = new Path2D();
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const reach = (Math.abs(c) ** 0.66 + Math.abs(s) ** 0.66) ** (-1 / 0.66);
    const r = reach / (1 + 0.14 * reach ** 10);
    path.lineTo(c * r, s * r);
  }
  return path;
}

type Bit = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  spin: number;
  age: number;
};
let bits: Bit[] = [];
let canvas: HTMLCanvasElement | null = null;
let star: Path2D | null = null;
let last = 0;

function draw(ms: number) {
  const dt = Math.min(0.05, (ms - last) / 1000);
  last = ms;
  const ctx = canvas!.getContext("2d")!;
  const ratio = canvas!.width / canvas!.clientWidth;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas!.width, canvas!.height);
  for (const bit of bits) {
    bit.age += dt;
    bit.vy += GRAVITY * dt;
    bit.x += bit.vx * dt;
    bit.y += bit.vy * dt;
    // 끝으로 갈수록 작아지고, 돌면서 옆면이 보일 때는 가늘어집니다
    const left = Math.max(0, Math.min(1, (LIFE - bit.age) / (LIFE / 2)));
    const size = bit.size * left * left * (3 - 2 * left);
    const turn = bit.spin + bit.age * 6;
    ctx.setTransform(ratio, 0, 0, ratio, bit.x * ratio, bit.y * ratio);
    ctx.rotate(turn * 0.6);
    ctx.scale(size * (0.3 + 0.7 * Math.abs(Math.cos(turn))), size);
    ctx.fillStyle = bit.color;
    ctx.fill(star!);
  }
  bits = bits.filter((bit) => bit.age < LIFE);
  if (bits.length) requestAnimationFrame(draw);
  else canvas!.remove();
}

// 누른 단추(들)에서 반짝이가 터집니다
export function sparkle(...from: unknown[]) {
  const places = from.filter((el) => el instanceof HTMLElement);
  if (!places.length) return;
  star ??= starPath();
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.id = "sparkle";
    canvas.setAttribute("aria-hidden", "true");
  }
  if (!canvas.isConnected) {
    document.body.append(canvas);
    const ratio = Math.min(window.devicePixelRatio, 2);
    canvas.width = canvas.clientWidth * ratio;
    canvas.height = canvas.clientHeight * ratio;
  }
  // 줄여 본 iPhone 에서도 맞게, 앱(#root)에서 차지하는 비율로 자리를 잡습니다
  const root = document.getElementById("root")!.getBoundingClientRect();
  const across = canvas.clientWidth / root.width;
  const down = canvas.clientHeight / root.height;
  const idle = !bits.length;
  for (const place of places) {
    const box = place.getBoundingClientRect();
    const left = (box.left - root.left) * across;
    const top = (box.top - root.top) * down;
    for (let i = 0; i < COUNT / places.length; i++) {
      const a = Math.random() * Math.PI * 2;
      bits.push({
        x: left + (0.1 + 0.8 * Math.random()) * box.width * across,
        y: top + (0.2 + 0.6 * Math.random()) * box.height * down,
        vx: Math.cos(a) * (0.4 + 0.9 * Math.random()) * UNIT,
        vy: -2.1 * (0.6 + 0.8 * Math.random()) * UNIT,
        size: (0.045 + 0.055 * Math.random()) * UNIT,
        color: COLORS[i % COLORS.length],
        spin: Math.random() * 6,
        age: 0,
      });
    }
  }
  if (idle) {
    last = performance.now();
    requestAnimationFrame(draw);
  }
}
