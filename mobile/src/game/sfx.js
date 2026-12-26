// 공용 효과음 라이브러리(C:\Users\User\.claude\gtools\sfx)에서 복사한 파일. 고칠 때는 라이브러리 쪽을 고치고 다시 복사한다
// 공용 효과음 라이브러리. 합성음 대신 실제 녹음(핸드벨·썰매방울·책장·발소리, CC0 / CC BY 4.0)을 Web Audio 로 튼다.
// 웹 페이지는 자기 사이트의 파일만 읽을 수 있으므로, 프로젝트마다 이 파일과 samples/ 를 복사해 쓴다(README.md).
// 출처와 라이선스는 CREDITS.md. CC BY 녹음(핸드벨·썰매방울)을 쓰면 페이지 어딘가에 크레딧 한 줄을 넣는다.

// 녹음마다 파일과, 음높이가 있는 것은 그 녹음의 실제 주파수(재생 속도로 다른 음을 만들 때 기준)
export const SAMPLES = {
  bell: { file: 'handbell-g6.mp3', hz: 1571 }, // 핸드벨 G6. 거의 한 음만 울려서 속도를 바꿔도 맑다
  bellB: { file: 'handbell-b6.mp3', hz: 1984 }, // 핸드벨 B6. 같은 벨의 다른 음(높은 음 쪽에 쓰면 덜 늘어진다)
  sleigh: { file: 'sleigh-bells.mp3' }, // 썰매방울 흔드는 소리 3초. 잘라서 짧게 쓴다
  pageOpen: { file: 'page-open.mp3' }, // 책 펼치는 소리
  pageFlip: { file: 'page-flip.mp3' }, // 책장 넘기는 소리
  thud: { file: 'soft-thud.mp3' }, // 가죽 주머니를 내려놓는 둔탁한 소리
  click: { file: 'latch-click.mp3' }, // 작은 금속 걸쇠 딸깍
  uiClick: { file: 'ui-click.mp3' }, // 전등 스위치 달칵(0.2초). 닫기·뒤로 같은 버튼에
  chime: { file: 'wind-chime.mp3', hz: 486 }, // 풍경 한 번 흔들기 2.6초. 486Hz 가 가장 크게 울려 속도로 조를 맞출 수 있다
  sit: { file: 'cloth-sit.mp3' }, // 옷깃이 풀썩, 앉거나 무릎 꿇을 때 0.8초
  splash: { file: 'water-splash.mp3' }, // 물에 첨벙 빠지는 소리 1초
  bleat: { file: 'lamb-bleat.mp3' }, // 새끼 양이 떨며 우는 소리 0.6초
  coin: { file: 'coin.mp3' }, // 동전 몇 개가 짤랑 0.3초
  glass: { file: 'bottle-clink.mp3' }, // 유리병 두 개가 톡 부딪히는 소리 0.3초
  step1: { file: 'footstep-1.mp3' }, step2: { file: 'footstep-2.mp3' }, step3: { file: 'footstep-3.mp3' }, step4: { file: 'footstep-4.mp3' }, step5: { file: 'footstep-5.mp3' },
};
const STEPS = ['step1', 'step2', 'step3', 'step4', 'step5'];

// 장조 5음 음계(도 레 미 솔 라). 어느 화음 위에서도 크게 부딪히지 않아 배경 음악과 섞기 좋다
export const PENTA = [0, 2, 4, 7, 9];
// 으뜸음 tonic(Hz)에서 5음 음계 i 번째 음. i 가 5를 넘으면 한 옥타브 위, 음수면 아래
export const note = (tonic, i) => tonic * 2 ** ((PENTA[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5)) / 12);
// 장조 이름 → 5옥타브 으뜸음(Hz). 예: keyHz('G') = 783.99
const NAMES = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
export const keyHz = name => 523.25 * 2 ** (NAMES[name] / 12);

// ctx: AudioContext, out: 효과음을 보낼 노드(볼륨·잔향을 거는 쪽), base: samples 폴더 주소
// loaded: 앞서 만든 묶음의 buf. 멈춘 AudioContext 를 버리고 새로 만들 때 넣으면 녹음을 다시 받지 않는다
export function createSfx(ctx, out, base = 'assets/sfx/', loaded = null) {
  const buf = loaded || {};
  const ready = loaded ? Promise.resolve() : Promise.all(Object.entries(SAMPLES).map(([k, s]) => fetch(base + s.file)
    .then(r => r.arrayBuffer()).then(a => new Promise((ok, no) => ctx.decodeAudioData(a, ok, no)))
    .then(b => { buf[k] = b; }).catch(() => { /* 못 읽은 녹음은 소리 없이 넘어간다 */ })));

  // 녹음 하나를 t 에 튼다. dur(실제 초)를 주면 그때까지 fade 초 동안 줄여 끊김 없이 멈춘다
  function play(name, t, { vol = 1, rate = 1, offset = 0, dur = 0, fade = .12 } = {}) {
    const b = buf[name]; if (!b) return null;
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = b; s.playbackRate.value = rate; s.connect(g); g.connect(out);
    const len = dur || (b.duration - offset) / rate;
    g.gain.setValueAtTime(vol, t); g.gain.setValueAtTime(vol, t + Math.max(0, len - fade)); g.gain.linearRampToValueAtTime(0, t + len);
    s.start(t, offset); s.stop(t + len + .02);
    return s;
  }
  // 핸드벨로 hz 음을 낸다. 원래 음과 가까운 녹음을 골라 속도를 덜 바꾼다
  function bell(hz, t, { vol = .5, dur = 0 } = {}) {
    const k = hz > 1760 ? 'bellB' : 'bell';
    return play(k, t, { vol, rate: hz / SAMPLES[k].hz, dur, fade: dur ? Math.min(.6, dur * .5) : .12 });
  }
  // 썰매방울을 dur 초만큼 짧게. 매번 다른 대목을 잘라 같은 소리가 되풀이되지 않게 한다
  function jingle(t, { vol = .4, dur = .5 } = {}) {
    const b = buf.sleigh; if (!b) return null;
    return play('sleigh', t, { vol, dur, offset: Math.random() * Math.max(0, b.duration - dur - .4), fade: Math.min(.25, dur * .5) });
  }
  // 발소리 한 번. 다섯 녹음 중 하나를 조금씩 다른 높이로
  function step(t, { vol = .5 } = {}) {
    return play(STEPS[Math.floor(Math.random() * STEPS.length)], t, { vol, rate: .9 + Math.random() * .2 });
  }
  return { ready, play, bell, jingle, step, buf };
}
