// sfx.js(공용 효과음 라이브러리 복사본)의 타입. 쓰는 것만 적습니다
type PlayOptions = {
  vol?: number;
  rate?: number;
  offset?: number;
  dur?: number;
  fade?: number;
};
export function note(tonic: number, i: number): number;
export function keyHz(name: string): number;
// 읽어 둔 녹음(이름 → 소리). 장치를 새로 만들 때 loaded 로 넘기면 다시 받지 않습니다
type Recordings = Record<string, AudioBuffer>;
export function createSfx(
  ctx: BaseAudioContext,
  // 읽기만 하고 소리를 내지 않으면 null
  out: AudioNode | null,
  base?: string,
  loaded?: Recordings | null,
): {
  ready: Promise<unknown>;
  buf: Recordings;
  play(name: string, t: number, options?: PlayOptions): unknown;
  bell(
    hz: number,
    t: number,
    options?: { vol?: number; dur?: number },
  ): unknown;
  step(t: number, options?: { vol?: number }): unknown;
};
