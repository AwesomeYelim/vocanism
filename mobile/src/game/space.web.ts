import type { SpaceView } from "@/game/space-view";
import type { World } from "@/game/space-world";

// 우주 장면(웹). 캔버스 하나를 앱(#root)의 뒤에 깔아 두고 모든 화면이 같이 씁니다.
// 앱 밖에 두면 줄여 본 iPhone 에서 앱을 키워 그리는 것(public/index.html 의 --fit)에 장면이 끌려가지 않습니다.
// 3D 라이브러리가 커서 첫 화면의 글과 단추가 뜬 뒤에 따로 받습니다

// 그래픽 장치를 잃으면(iPhone 이 오래 숨어 있던 앱의 메모리를 거둬 감) 화면이 다시 보일 때 새로 만듭니다.
// 만든 지 SOON_MS 안에 잃거나 만들지 못하는 일이 이만큼 이어지면 그릴 수 없는 기기로 봅니다
const MAX_FAILS = 3;
const SOON_MS = 10_000;

let world: World | null = null;
let loading = false;
let failed = false;
let fails = 0;
let madeAt = 0;
let last: SpaceView | null = null;
const listeners = new Set<() => void>();

function fail() {
  failed = true;
  listeners.forEach((changed) => changed());
}

function reopen() {
  if (Date.now() - madeAt > SOON_MS) fails = 0;
  if (++fails > MAX_FAILS) fail();
  else if (document.hidden)
    document.addEventListener("visibilitychange", open, { once: true });
  else setTimeout(open, 500);
}

async function open() {
  if (world || loading || failed) return;
  loading = true;
  try {
    const { createWorld } = await import("@/game/space-world");
    world = createWorld({
      onLost: () => {
        world?.dispose();
        world = null;
        reopen();
      },
    });
    madeAt = Date.now();
    if (last) world.show(last);
  } catch {
    // 한 번이라도 그린 적이 있으면 잠깐의 일일 수 있어 다시 해 봅니다
    if (madeAt) reopen();
    else fail();
  } finally {
    loading = false;
  }
}

export const space = {
  failed: () => failed,
  subscribe(changed: () => void) {
    listeners.add(changed);
    return () => {
      listeners.delete(changed);
    };
  },
  show(view: SpaceView) {
    last = view;
    if (world) world.show(view);
    else open();
  },
};
