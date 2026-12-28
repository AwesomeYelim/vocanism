import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { phonemize } from 'phonemizer';

// 영어 단어를 읽은 소리(WAV)를 만듭니다. 모델은 Kokoro-82M(Apache 2.0)이고 빌드 때 받습니다(libs/fetch-voice.mjs).
// 기기의 음성 합성(speechSynthesis)은 iPhone 의 무음 모드에서 소리가 나지 않아서, 소리 파일로 만들어 들려줍니다
const DIR = path.join(process.cwd(), 'voice');
const RATE = 24000;
// 목소리 파일은 발음 기호 수(최대 510)마다 숫자 256개입니다
const STYLE = 256;
const MAX_TOKENS = 509;
// 외우는 단어라 보통 말보다 조금 천천히
const SPEED = 0.9;
// 앞뒤의 조용한 부분을 잘라 누르자마자 들리게 합니다. 이보다 작은 소리는 조용한 것으로 봅니다
const QUIET = 0.01;
const KEEP_S = 0.05;
// 단어마다 크기가 다르지 않게 가장 큰 순간을 맞춥니다
const PEAK = 0.9;

// espeak 의 발음 기호를 모델이 배운 기호로 바꿉니다(github.com/hexgrad/misaki 의 espeak.py 와 같은 표)
const SYMBOLS: [RegExp, string][] = [
  [/ʔn̩|ʔn/g, 'tᵊn'],
  [/ʔ/g, 't'],
  [/aɪ/g, 'I'],
  [/aʊ/g, 'W'],
  [/eɪ/g, 'A'],
  [/oʊ/g, 'O'],
  [/ɔɪ/g, 'Y'],
  [/dʒ/g, 'ʤ'],
  [/tʃ/g, 'ʧ'],
  [/əl/g, 'ᵊl'],
  [/ʲ/g, ''],
  [/ɚ/g, 'əɹ'],
  [/ɜːɹ|ɜː/g, 'ɜɹ'],
  [/r/g, 'ɹ'],
  [/[xç]/g, 'k'],
  [/ɐ/g, 'ə'],
  [/ɬ/g, 'l'],
  [/ː/g, ''],
];

let voice: ReturnType<typeof load> | null = null;
async function load() {
  // onnxruntime 은 사용 통계를 Microsoft 로 보내는데, 불러오기 전에 이 값을 정해야 꺼집니다(docs/Privacy.md)
  process.env.ORT_DISABLE_TELEMETRY = '1';
  const { InferenceSession, Tensor } = await import('onnxruntime-node');
  const [session, style, tokenizer] = await Promise.all([
    // 배포 서버의 CPU 는 하나라, 여러 줄로 나누면 서로 기다리느라 오히려 느려집니다
    InferenceSession.create(path.join(DIR, 'model.onnx'), {
      intraOpNumThreads: 1,
    }),
    readFile(path.join(DIR, 'voice.bin')),
    readFile(path.join(DIR, 'tokenizer.json'), 'utf8'),
  ]);
  return {
    Tensor,
    session,
    style: new Float32Array(new Uint8Array(style).buffer),
    vocab: JSON.parse(tokenizer).model.vocab as Record<string, number>,
  };
}

// 소리(-1~1)를 앞뒤를 자르고 크기를 맞춰 16비트 WAV 로
function toWav(sound: Float32Array) {
  const loud = (x: number) => Math.abs(x) > QUIET;
  const keep = RATE * KEEP_S;
  const from = Math.max(0, sound.findIndex(loud) - keep);
  const body = sound.subarray(from, sound.findLastIndex(loud) + keep);
  const gain = PEAK / body.reduce((max, x) => Math.max(max, Math.abs(x)), 0);

  const wav = Buffer.alloc(44 + body.length * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + body.length * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(body.length * 2, 40);
  body.forEach((x, i) =>
    wav.writeInt16LE(Math.round(x * gain * 32767), 44 + i * 2),
  );
  return wav;
}

export async function readAloud(text: string) {
  const { Tensor, session, style, vocab } = await (voice ??= load());
  const phonemes = SYMBOLS.reduce(
    (out, [from, to]) => out.replace(from, to),
    (await phonemize(text, 'en-us')).join(' '),
  );
  // 끝에 마침표를 붙이면 한 단어도 말끝을 맺어 읽습니다
  const ids = [...`${phonemes}.`]
    .map((symbol) => vocab[symbol])
    .filter((id) => id !== undefined)
    .slice(0, MAX_TOKENS);
  const { waveform } = await session.run({
    input_ids: new Tensor(
      'int64',
      BigInt64Array.from([0, ...ids, 0].map(BigInt)),
      [1, ids.length + 2],
    ),
    style: new Tensor(
      'float32',
      style.slice(ids.length * STYLE, (ids.length + 1) * STYLE),
      [1, STYLE],
    ),
    speed: new Tensor('float32', [SPEED], [1]),
  });
  return toWav(waveform.data as Float32Array);
}
