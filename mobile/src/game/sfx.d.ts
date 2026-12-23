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
export function createSfx(
  ctx: AudioContext,
  out: AudioNode,
  base?: string,
): {
  ready: Promise<unknown>;
  play(name: string, t: number, options?: PlayOptions): unknown;
  bell(
    hz: number,
    t: number,
    options?: { vol?: number; dur?: number },
  ): unknown;
  step(t: number, options?: { vol?: number }): unknown;
};
