// models.js(직접 만든 3D 모양)의 타입
import type {
  BufferGeometry,
  CubeTexture,
  Group,
  Mesh,
  Points,
  Scene,
  ShaderMaterial,
  Sprite,
  Texture,
} from "three";

export function hash(x: number, y: number, s: number): number;
export function glow(color: string, size: number, opacity?: number): Sprite;

export function starShape(): BufferGeometry;
export function planet(options: {
  radius: number;
  map: Texture;
  bump?: Texture;
  bumpScale?: number;
  // 대기의 색
  rim: string;
  ring?: string;
}): Group & { ball: Mesh };

export function nebula(): Mesh<BufferGeometry, ShaderMaterial>;
export function skyDome(
  cube: CubeTexture,
): Mesh<BufferGeometry, ShaderMaterial>;
export function starPoints(options: {
  positions: Float32Array;
  size: Float32Array;
  warm: Float32Array;
  light: Float32Array;
}): Points<BufferGeometry, ShaderMaterial>;
export function lampRoom(): Scene;

export type Rabbit = Group & {
  head: Group;
  eyes: Mesh[];
  // 왼쪽(등을 든 쪽), 오른쪽 순서
  ears: Group[];
  arms: Group[];
  legs: Group[];
  lamp: Group;
};
export function rabbit(): Rabbit;
