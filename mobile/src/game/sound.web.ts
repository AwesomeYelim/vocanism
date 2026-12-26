import { createSfx, keyHz, note } from "@/game/sfx";
import type { UiSound } from "@/game/sound";

// 앱의 효과음(웹). 공용 효과음 라이브러리의 실제 녹음을 씁니다(public/sfx, 출처는 README).
// 브라우저는 화면을 한 번 누른 뒤에야 소리를 내므로, 녹음은 앱을 열 때 미리 받아 두고 누를 때 소리를 켭니다
type Kit = ReturnType<typeof createSfx>;

const HOP_S = 0.22;
// 콤보가 쌓일수록 정답 벨을 한 음씩 올립니다(이 칸까지)
const TOP_NOTE = 9;
const tonic = keyHz("C");

// 누르는 소리. 자주 나는 소리일수록 작게 둡니다
const UI: Record<UiSound, (kit: Kit, t: number) => void> = {
  // 전등 스위치 달칵
  tap: (kit, t) => kit.play("uiClick", t, { vol: 0.35 }),
  // 핸드벨 높은 음 하나
  start: (kit, t) => kit.bell(note(tonic, 3) * 2, t, { vol: 0.15, dur: 0.5 }),
  // 책 펼치는 소리, 책장 넘기는 소리
  open: (kit, t) => kit.play("pageOpen", t, { vol: 0.5 }),
  flip: (kit, t) => kit.play("pageFlip", t, { vol: 0.4 }),
  // 동전이 짤랑
  save: (kit, t) => kit.play("coin", t, { vol: 0.35 }),
};
// 누른 소리가 난 뒤 이 시간(ms) 안에 닫힌 화면은 그 단추가 닫은 것으로 보고 뒤로 가기 소리를 또 내지 않습니다
const CLOSED_BY_PRESS_MS = 700;

let ctx: AudioContext | null = null;
let kit: Kit | null = null;
let pressedAt = -Infinity;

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
  pressedAt = performance.now();
  return ctx.currentTime + 0.01;
}

// 정답 벨(콤보만큼 높게)
const bell = (kit: Kit, combo: number, t: number) =>
  kit.bell(note(tonic, Math.min(combo, TOP_NOTE)) * 2, t, {
    vol: 0.35,
    dur: 0.9,
  });

export const sound = {
  load,
  // 소리 장치의 지금 상태(발음 진단 글에 적음, components/speech-diag.tsx)
  state: (): string => ctx?.state ?? "없음",
  // 단추를 누른 소리(components/pressable.tsx)
  ui(name: UiSound) {
    const t = now();
    if (t !== null && kit) UI[name](kit, t);
  },
  // 화면 머리의 뒤로 단추나 밀어서 닫은 화면
  back() {
    if (performance.now() - pressedAt > CLOSED_BY_PRESS_MS) sound.ui("tap");
  },
  // 오늘의 친구를 누르면 발을 구르고 내려앉습니다(components/friend.tsx 의 움직임과 같은 때)
  hop() {
    const t = now();
    if (t === null || !kit) return;
    kit.step(t + 0.12, { vol: 0.5 });
    kit.play("thud", t + 0.52, { vol: 0.3 });
  },
  // 레슨 길에서 섬이 솟아오르는 물소리(낮고 작게). 누르지 않아도 나는 소리라 소리가 켜져 있을 때만 냅니다
  rise() {
    if (ctx?.state === "running")
      kit?.play("splash", ctx.currentTime + 0.25, { vol: 0.3, rate: 0.75 });
  },
  // 3D 건너기 화면에서 답을 낸 순간. hop 이면 발판으로 뛰는 소리부터, 맞으면 벨, 틀리면 물에 빠지는 소리
  answer(correct: boolean, combo: number, hop: boolean) {
    const t = now();
    if (t === null || !kit) return;
    if (hop) {
      kit.step(t, { vol: 0.5 });
      kit.play("thud", t + HOP_S, { vol: 0.25 });
    }
    const at = hop ? t + HOP_S : t;
    if (correct) {
      bell(kit, combo, at);
      if (hop) kit.step(at + HOP_S, { vol: 0.4 });
    } else kit.play("splash", at + 0.12, { vol: 0.7 });
  },
  // 물이 없는 화면(보스전, 3D 를 못 그린 복습)에서 답을 낸 순간. 맞으면 퍽 치고 벨, 틀리면 딸깍하고 낮게 쿵
  strike(correct: boolean, combo: number) {
    const t = now();
    if (t === null || !kit) return;
    if (correct) {
      kit.play("thud", t, { vol: 0.4 });
      bell(kit, combo, t + 0.05);
    } else {
      kit.play("click", t, { vol: 0.5 });
      kit.play("thud", t + 0.08, { vol: 0.4, rate: 0.8 });
    }
  },
  // 판을 다 끝냈을 때, 보스를 물리쳤을 때
  finish() {
    const t = now();
    if (t !== null) kit?.play("chime", t, { vol: 0.5 });
  },
};
