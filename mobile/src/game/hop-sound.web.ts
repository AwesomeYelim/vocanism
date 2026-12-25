import { createSfx, keyHz, note } from "@/game/sfx";

// 건너기 화면의 효과음(웹). 공용 효과음 라이브러리의 실제 녹음을 씁니다(public/sfx, 출처는 README).
// 브라우저는 화면을 한 번 누른 뒤에야 소리를 내므로, 녹음은 화면을 열 때 미리 받아 두고 답을 누를 때 소리를 켭니다
const HOP_S = 0.22;
// 콤보가 쌓일수록 정답 벨을 한 음씩 올립니다(이 칸까지)
const TOP_NOTE = 9;
const tonic = keyHz("C");

let ctx: AudioContext | null = null;
let kit: ReturnType<typeof createSfx> | null = null;

function load() {
  if (ctx) return;
  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return;
  ctx = new Ctx();
  const out = ctx.createGain();
  out.gain.value = 0.3;
  out.connect(ctx.destination);
  kit = createSfx(ctx, out, `${process.env.EXPO_BASE_URL ?? ""}/sfx/`);
  // 화면이 가려지면 멈추고, 돌아오면 다음에 누를 때 다시 켭니다
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) ctx?.suspend();
  });
}

// 누른 순간(소리가 허락된 때)에만 부릅니다
function now() {
  load();
  if (!ctx || !kit) return null;
  if (ctx.state !== "running") ctx.resume();
  return ctx.currentTime + 0.01;
}

export const hopSound = {
  load,
  // 소리 장치의 지금 상태(발음 진단 글에 적음, components/speech-diag.tsx)
  state: (): string => ctx?.state ?? "없음",
  // 답을 낸 순간. hop 이면 발판으로 뛰는 소리부터, 맞으면 벨(콤보만큼 높게), 틀리면 물에 빠지는 소리
  answer(correct: boolean, combo: number, hop: boolean) {
    const t = now();
    if (t === null || !kit) return;
    if (hop) {
      kit.step(t, { vol: 0.5 });
      kit.play("thud", t + HOP_S, { vol: 0.25 });
    }
    const at = hop ? t + HOP_S : t;
    if (correct) {
      kit.bell(note(tonic, Math.min(combo, TOP_NOTE)) * 2, at, {
        vol: 0.35,
        dur: 0.9,
      });
      if (hop) kit.step(at + HOP_S, { vol: 0.4 });
    } else kit.play("splash", at + 0.12, { vol: 0.7 });
  },
  // 판을 다 끝냈을 때
  finish() {
    const t = now();
    if (t !== null) kit?.play("chime", t, { vol: 0.5 });
  },
};
