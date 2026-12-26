// models.js(직접 만든 3D 모양)의 타입
import type { BufferGeometry, Group } from "three";

export type VocanoItem =
  | "plain"
  | "scarf"
  | "glasses"
  | "tube"
  | "flower"
  | "bow";
export const ITEMS: VocanoItem[];
export function createVocano(options?: {
  mood?: "smile" | "joy" | "sleep";
  item?: VocanoItem;
  colors?: Record<string, string>;
}): Group;
// 정점마다 색이 들어 있어 vertexColors 를 켠 재질로 그립니다
export function palmGeometry(): BufferGeometry;
export function bushGeometry(): BufferGeometry;
