import { Platform } from "react-native";

// 웹: 로그인하러 다른 사이트(Google·카카오)로 나가기 전에 저장소 파일을 완전히 놓습니다.
// 추정: iPhone 은 떠난 화면이 파일을 쥔 채로 한동안 남아, 돌아온 화면이 저장소를 못 열고 이력이 비어 보입니다
// ("The object is in an invalid state"). 실제 iPhone 에서 확인한 것은 아닙니다.
// 파일은 expo-sqlite 의 작업자(Worker)가 쥐는데 끄는 함수를 내주지 않아, 만들어질 때 붙잡아 두었다가
// 라이브러리가 안에서 쓰는 것과 같은 shutdown 을 보냅니다(expo-sqlite/web/SQLiteModule.ts).
// 작업자는 화면이 뜨자마자 만들어지므로 이 파일은 app/_layout.tsx 에서 불러야 합니다
let worker: Worker | undefined;
// 저장소를 놓았음. 이 화면은 이제 저장소를 못 쓰므로, 떠나지 못하고 다시 보이게 되면 새로 띄웁니다
let released = false;
const reopen = () => {
  if (released) window.location.reload();
};
if (Platform.OS === "web") {
  window.Worker = class extends window.Worker {
    constructor(url: string | URL, options?: WorkerOptions) {
      super(url, options);
      worker ??= this;
    }
  };
  // 뒤로 가기로 돌아와 예전 화면이 그대로 살아났을 때, 가려졌다가 다시 보일 때
  window.addEventListener("pageshow", (e) => e.persisted && reopen());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") reopen();
  });
}

// 놓았다는 답이 없어도 이 시간(ms) 뒤에는 나갑니다
const WAIT_MS = 800;
// 나가지 못하고 이 시간(ms)이 지나면(이동이 막힘) 새로 띄웁니다
const STAY_MS = 20_000;

export const releaseDatabase = () =>
  new Promise<void>((resolve) => {
    if (!worker || released) return resolve();
    released = true;
    worker.addEventListener("message", ({ data }) => {
      if (data?.type !== "workerShutdown") return;
      // 꺼 두지 않으면 그 뒤에 온 요청이 파일을 다시 쥡니다
      worker?.terminate();
      resolve();
    });
    worker.postMessage({ type: "shutdown" });
    setTimeout(resolve, WAIT_MS);
    // 가려져 있으면(로그인 화면에 다녀오는 중) 두고, 다시 보일 때 위의 처리가 새로 띄웁니다
    setTimeout(() => {
      if (document.visibilityState === "visible") reopen();
    }, STAY_MS);
  });
