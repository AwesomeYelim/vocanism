// 웹의 영어 발음. 서버가 만든 소리 파일(app/api/speech)을 <audio> 로 틉니다.
// iPhone 은 iOS 27 부터 기기의 음성 합성(speechSynthesis)을 무음 모드에서 소리 내지 않고(webkit.org/b/333519),
// 한 번 쓰고 나면 효과음까지 안 나는 일도 있어(webkit.org/b/325274) 파일을 못 틀 때만 씁니다

// 서버가 받는 길이(app/api/speech/route.ts 의 MAX_LENGTH). 더 긴 글은 음성 합성으로 읽습니다
const MAX_LENGTH = 80;
// 파일이 이 시간(ms) 안에 안 오면 음성 합성으로 읽습니다
const WAIT_MS = 6000;
// 음성 합성은 읽던 것을 멈춘 직후에 시킨 글을 빠뜨리는 일이 있어 이만큼(ms) 쉬었다 읽습니다
const AFTER_CANCEL_MS = 200;
// 소리 없는 아주 짧은 WAV
const SILENCE =
  "data:audio/wav;base64,UklGRlQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YTAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIA=";

const wait = (ms: number) => new Promise<null>((r) => setTimeout(r, ms, null));

// 받아 둔 소리(글 → 파일 주소)
const files = new Map<string, Promise<string>>();
function load(text: string) {
  const known = files.get(text);
  if (known) return known;
  const file = fetch(`/api/speech?text=${encodeURIComponent(text)}`).then(
    async (res) => {
      if (!res.ok) throw new Error(`서버 ${res.status}`);
      return URL.createObjectURL(await res.blob());
    },
  );
  // 못 받은 것은 다음에 다시 받습니다
  file.catch(() => files.delete(text));
  files.set(text, file);
  return file;
}

// 곧 읽을 글을 차례로 미리 받아 둡니다. 새로 부르면 앞에 시킨 것은 그만둡니다
let batch = 0;
export async function preload(texts: string[]) {
  const mine = ++batch;
  for (const text of texts) {
    if (mine !== batch) return;
    if (text.length <= MAX_LENGTH) await load(text).catch(() => undefined);
  }
}

// 모든 발음을 이 하나로 틉니다. iPhone 은 누른 순간에 한 번 튼 <audio> 라야 나중에 누르지 않고도 틀게 해 줍니다
let player: HTMLAudioElement | null = null;
export function unlock() {
  if (player) return;
  player = new Audio(SILENCE);
  player.play().catch(() => undefined);
}

let turn = 0;
// 영어로 읽습니다. 받는 사이에 다른 것을 읽으라고 하면 나중 것만 읽습니다
export async function say(text: string) {
  const mine = ++turn;
  player ??= new Audio();
  player.pause();
  try {
    if (text.length > MAX_LENGTH) throw new Error("긴 글");
    const file = await Promise.race([load(text), wait(WAIT_MS)]);
    if (mine !== turn) return;
    if (!file) throw new Error("늦음");
    player.src = file;
    await player.play();
    report("파일");
  } catch (e) {
    if (mine !== turn) return;
    report(`음성 합성 (${e instanceof Error ? `${e.name} ${e.message}` : e})`);
    await synthesize(text, mine);
  }
}

async function synthesize(text: string, mine: number) {
  const synth = window.speechSynthesis;
  if (synth.speaking || synth.pending) {
    synth.cancel();
    await wait(AFTER_CANCEL_MS);
    if (mine !== turn) return;
  }
  const speech = new SpeechSynthesisUtterance(text);
  speech.lang = "en-US";
  synth.speak(speech);
}

// 실제 iPhone 에서 파일로 잘 트는지 보려고, 앱을 연 뒤 처음 쓴 방법마다 한 번씩 서버 기록에 남깁니다(app/api/diag).
// 줄여 본 iPhone 에서 앱이 원래 크기로 커졌는지도 봅니다(폭 520/390 이면 됨, 520/520 이면 안 됨. public/index.html).
// 무슨 단어인지, 누구인지는 보내지 않습니다
const reported = new Set<string>();
function report(way: string) {
  if (reported.has(way)) return;
  reported.add(way);
  const root = document.getElementById("root");
  const widths = `${document.documentElement.clientWidth}/${root?.offsetWidth}`;
  fetch("/api/diag", {
    method: "POST",
    body: `발음: ${way} · 폭 ${widths}`,
  }).catch(() => undefined);
}
