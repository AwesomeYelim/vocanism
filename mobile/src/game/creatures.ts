import {
  type BufferGeometry,
  CapsuleGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  SphereGeometry,
  SplineCurve,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { glow, starShape } from "@/game/models";

// 구름 바다에서 낚이는 것들: 별꼬리 물고기, 해파리, 고리 거북, 아기 고래. 모두 직접 만든 모양이고 +x 를 보고 헤엄칩니다.
// 많이 떠도 가볍게, 같이 움직이는 조각은 색을 점에 칠해 한 덩어리로 합칩니다

type Three = [number, number, number];
type Place = { at?: Three; turn?: Three; size?: number | Three };

const SIDES = [1, -1];
const GOLD = "#ffd069";
const INK = "#14172e";
const CHEEK = "#ff9d8a";

const tint = new Color();
function paint(
  shape: BufferGeometry,
  color: string,
  { at = [0, 0, 0], turn = [0, 0, 0], size = 1 }: Place = {},
) {
  const [x, y, z] = typeof size === "number" ? [size, size, size] : size;
  const part = shape
    .clone()
    .scale(x, y, z)
    .rotateX(turn[0])
    .rotateY(turn[1])
    .rotateZ(turn[2])
    .translate(...at);
  part.deleteAttribute("uv");
  const count = part.attributes.position.count;
  const { r, g, b } = tint.set(color);
  part.setAttribute(
    "color",
    new Float32BufferAttribute(
      Array.from({ length: count }, () => [r, g, b]).flat(),
      3,
    ),
  );
  return part;
}

const blob = (r: number, x = 1, y = 1, z = 1) =>
  new SphereGeometry(r, 28, 18).scale(x, y, z);
const lathe = (points: [number, number][]) =>
  new LatheGeometry(
    new SplineCurve(points.map(([x, y]) => new Vector2(x, y))).getPoints(32),
    40,
  );
const star = starShape();

// 꼬리에서 머리까지 돌려 깎은 몸통. 배는 크림색
function trunk(points: [number, number][], color: string, belly: string) {
  const part = paint(lathe(points), color, { turn: [0, 0, -Math.PI / 2] });
  const { position, color: painted } = part.attributes;
  const cream = new Color(belly);
  for (let i = 0; i < position.count; i++) {
    const [y, z] = [position.getY(i), position.getZ(i)];
    const down = -y / (Math.hypot(y, z) || 1);
    tint
      .fromBufferAttribute(painted as Float32BufferAttribute, i)
      .lerp(cream, MathUtils.smoothstep(down, 0.42, 0.56));
    painted.setXYZ(i, tint.r, tint.g, tint.b);
  }
  return part;
}

// 눈 하나(z 의 부호가 보는 쪽). 큰 반짝임과 작은 반짝임
function eye(r: number, [x, y, z]: Three, turn: number) {
  const side = Math.sign(z);
  return [
    paint(blob(r, 0.85, 1.15, 0.55), INK, {
      at: [x, y, z],
      turn: [0, turn, 0],
    }),
    paint(blob(r * 0.34), "#ffffff", {
      at: [x + r * 0.25, y + r * 0.45, z + side * r * 0.42],
    }),
    paint(blob(r * 0.17), "#cfe0ff", {
      at: [x - r * 0.3, y - r * 0.45, z + side * r * 0.45],
    }),
  ];
}
const blush = (r: number, at: Three, turn: number) =>
  paint(blob(r, 1.1, 0.7, 0.3), CHEEK, { at, turn: [0, turn, 0] });

// 움직이는 조각 하나. at 은 관절의 자리
type Part = { shape: BufferGeometry; at: Three };
type Design = {
  parts: Part[];
  // 몸길이(화면에서 고른 크기로 맞출 때)와, 낚싯줄이 걸리는 입
  span: number;
  mouth: Three;
  halo: [string, number, number];
  swim: (joints: Group[], t: number) => void;
};
const part = (shapes: BufferGeometry[], at: Three = [0, 0, 0]): Part => ({
  shape: mergeGeometries(shapes),
  at,
});

const fish = (color: string): Design => ({
  parts: [
    part([
      trunk(
        [
          [0, -0.52],
          [0.09, -0.46],
          [0.24, -0.2],
          [0.34, 0.12],
          [0.3, 0.36],
          [0.16, 0.5],
          [0, 0.54],
        ],
        color,
        "#fff3dc",
      ).scale(1, 1, 0.82),
      paint(blob(0.15, 1.4, 0.75, 0.3), color, {
        at: [-0.06, 0.33, 0],
        turn: [0, 0, -0.35],
      }),
      ...SIDES.flatMap((s) => [
        ...eye(0.085, [0.27, 0.06, s * 0.255], -s * 0.25),
        blush(0.055, [0.35, -0.07, s * 0.228], -s * 0.45),
      ]),
    ]),
    part([paint(star, GOLD, { at: [-0.17, 0, 0], size: 0.3 })], [-0.5, 0, 0]),
    ...SIDES.map((s) =>
      part(
        [
          paint(blob(0.13, 1.25, 0.6, 0.3), GOLD, {
            at: [-0.1, -0.05, s * 0.05],
          }),
        ],
        [0.02, -0.1, s * 0.25],
      ),
    ),
  ],
  span: 1.35,
  mouth: [0.5, 0, 0],
  halo: ["#ffd48a", 1.9, 0.35],
  swim([, tail, left, right], t) {
    tail.rotation.y = 0.6 * Math.sin(t * 7);
    const flap = 0.3 + 0.35 * Math.sin(t * 6);
    left.rotation.x = flap;
    right.rotation.x = -flap;
  },
});

const LEGS = [0, 1, 2, 3, 4, 5].map((i) => (i / 6) * Math.PI * 2 + 0.4);
const jelly = (color: string): Design => ({
  parts: [
    part([
      paint(
        lathe([
          [0, 0.42],
          [0.22, 0.38],
          [0.37, 0.2],
          [0.41, -0.02],
          [0.36, -0.1],
          [0.24, -0.04],
          [0, 0],
        ]),
        color,
      ),
      ...Array.from({ length: 9 }, (_, i) => (i / 9) * Math.PI * 2).map((a) =>
        paint(blob(0.085), color, {
          at: [0.34 * Math.cos(a), -0.06, 0.34 * Math.sin(a)],
        }),
      ),
      // 얼굴은 앞(+z)에서 헤엄치는 쪽으로 조금 돌아가 있습니다
      mergeGeometries(
        SIDES.flatMap((s) => [
          ...eye(0.055, [s * 0.12, 0.12, 0.365], s * 0.2),
          blush(0.045, [s * 0.21, 0.04, 0.325], 0),
        ]),
      ).rotateY(0.5),
    ]),
    ...LEGS.map((a) =>
      part(
        [
          ...[0, 1, 2].map((k) =>
            paint(new CapsuleGeometry(0.036 - k * 0.007, 0.13, 6, 12), color, {
              at: [0, -0.08 - 0.15 * k, 0],
            }),
          ),
          paint(star, GOLD, { at: [0, -0.51, 0], size: 0.06 }),
        ],
        [0.19 * Math.cos(a), -0.06, 0.19 * Math.sin(a)],
      ),
    ),
  ],
  span: 1.05,
  mouth: [0, 0.42, 0],
  halo: ["#cdbbff", 2, 0.45],
  swim([bell, ...legs], t) {
    const beat = Math.sin(t * 2.6);
    bell.scale.set(1 + 0.05 * beat, 1 - 0.07 * beat, 1 + 0.05 * beat);
    legs.forEach((leg, i) =>
      leg.rotation.set(
        0.2 * Math.cos(t * 2.2 + i * 2),
        0,
        0.3 * Math.sin(t * 2.6 + i),
      ),
    );
  },
});

const MINT = "#a5e8cd";
const turtle = (): Design => {
  // 등딱지를 두르는 별빛 고리
  const ring = paint(new TorusGeometry(0.6, 0.045, 12, 48), GOLD, {
    size: [1, 1, 0.35],
    turn: [Math.PI / 2, 0, 0],
  })
    .rotateX(-0.22)
    .rotateZ(0.16)
    .translate(0, 0.05, 0);
  const leg = (x: number, s: number, size: number) =>
    part(
      [
        paint(blob(0.15 * size, 0.62, 0.3, 1.3), MINT, {
          at: [-0.04, 0, s * 0.16 * size],
        }),
      ],
      [x, -0.06, s * (x > 0 ? 0.36 : 0.3)],
    );
  return {
    parts: [
      part([
        paint(blob(0.46, 1.05, 0.72, 0.95), "#3f9f9b", { at: [0, 0.06, 0] }),
        paint(blob(0.44, 1.02, 0.42, 0.94), "#fff0cf", { at: [0, -0.09, 0] }),
        ...[
          [0.2, 0.385],
          [0.32, 0.26],
        ].map(([y, r]) =>
          paint(new TorusGeometry(r, 0.024, 10, 40), "#8fd8bf", {
            at: [0, y, 0],
            turn: [Math.PI / 2, 0, 0],
            size: [1.08, 0.98, 1],
          }),
        ),
        ring,
        paint(blob(0.13, 1.8, 0.9, 0.9), MINT, { at: [0.55, 0, 0] }),
      ]),
      part(
        [
          paint(blob(0.24, 1.05, 0.98, 0.95), MINT),
          ...SIDES.flatMap((s) => [
            ...eye(0.068, [0.09, 0.05, s * 0.205], -s * 0.35),
            blush(0.05, [0.14, -0.07, s * 0.185], -s * 0.5),
          ]),
        ],
        [0.8, 0.06, 0],
      ),
      ...SIDES.map((s) => leg(0.3, s, 1.35)),
      ...SIDES.map((s) => leg(-0.32, s, 0.9)),
    ],
    span: 1.7,
    mouth: [1.02, 0.02, 0],
    halo: ["#8ff0d8", 2.2, 0.35],
    swim([, head, ...legs], t) {
      head.rotation.z = 0.1 * Math.sin(t * 1.5);
      legs.forEach((leg, i) => {
        const side = SIDES[i % 2];
        leg.rotation.x = side * 0.5 * Math.sin(t * 3 + (i < 2 ? 0 : 1.4));
        leg.rotation.y = side * 0.25 * Math.cos(t * 3);
      });
    },
  };
};

const BLUE = "#6d8ce6";
const whale = (): Design => ({
  parts: [
    part([
      trunk(
        [
          [0, -1.42],
          [0.11, -1.38],
          [0.19, -1.1],
          [0.42, -0.6],
          [0.66, 0],
          [0.74, 0.5],
          [0.62, 0.95],
          [0.34, 1.22],
          [0, 1.3],
        ],
        BLUE,
        "#fff1d8",
      ),
      ...SIDES.flatMap((s) => [
        ...eye(0.125, [0.8, 0.1, s * 0.655], -s * 0.4),
        blush(0.1, [0.93, -0.1, s * 0.61], -s * 0.5),
      ]),
      paint(star, GOLD, {
        at: [0.86, 0.57, 0],
        size: 0.17,
        turn: [-Math.PI / 2, 0.5, 0],
      }),
    ]),
    part(
      SIDES.map((s) =>
        paint(blob(0.3, 0.72, 0.2, 1.35), BLUE, {
          at: [-0.17, 0.03, s * 0.3],
          turn: [0, s * 0.55, 0],
        }),
      ),
      [-1.32, 0, 0],
    ),
    ...SIDES.map((s) =>
      part(
        [
          paint(blob(0.26, 0.75, 0.26, 1.35), BLUE, {
            at: [-0.1, -0.06, s * 0.24],
            turn: [0, s * 0.5, 0],
          }),
        ],
        [0.32, -0.32, s * 0.6],
      ),
    ),
  ],
  span: 3,
  mouth: [1.28, 0, 0],
  halo: ["#9db8ff", 5, 0.3],
  swim([, tail, ...fins], t) {
    tail.rotation.z = 0.35 * Math.sin(t * 2.4);
    fins.forEach(
      (fin, i) => (fin.rotation.x = SIDES[i] * (0.25 + 0.3 * Math.sin(t * 2))),
    );
  },
});

const DESIGNS = {
  amber: () => fish("#ffb84d"),
  coral: () => fish("#ff8f7a"),
  jelly: () => jelly("#a994ff"),
  turtle,
  whale,
};
export type Kind = keyof typeof DESIGNS;
const made: Partial<Record<Kind, Design>> = {};

// 글자마다 정해진 0~1
function chance(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++)
    h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  // 끝 글자만 다른 id 도 고르게 흩어지게 한 번 더 섞습니다
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
// 단어마다 어느 기기에서나, 언제 열어도 같은 동물입니다. 고래는 드뭅니다
export function kindOf(id: string): Kind {
  const at = chance(id);
  if (at < 0.3) return "amber";
  if (at < 0.54) return "coral";
  if (at < 0.75) return "jelly";
  return at < 0.92 ? "turtle" : "whale";
}

// 점에 칠한 색으로 스스로도 조금 빛나는 겉
function coat() {
  const skin = new MeshPhysicalMaterial({
    vertexColors: true,
    emissive: "#ffffff",
    emissiveIntensity: 0.18,
    roughness: 0.4,
    clearcoat: 0.6,
    clearcoatRoughness: 0.3,
    fog: false,
  });
  skin.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      "totalEmissiveRadiance*=diffuseColor.rgb;",
    );
  };
  return skin;
}

// 빛을 잃은 단어의 밝기
const FADED = 0.34;

export function creature(kind: Kind) {
  const { parts, span, mouth, halo, swim } = (made[kind] ??= DESIGNS[kind]());
  const group = new Group();
  const skin = coat();
  const joints = parts.map(({ shape, at }) => {
    const joint = new Group();
    joint.position.set(...at);
    joint.add(new Mesh(shape, skin));
    group.add(joint);
    return joint;
  });
  const [color, size, opacity] = halo;
  const light = glow(color, size, opacity);
  group.add(light);
  return {
    group,
    span,
    mouth: new Vector3(...mouth),
    swim: (t: number) => swim(joints, t),
    // 1 이면 밝고 0 이면 빛을 잃은 모습
    shine(k: number) {
      skin.color.setScalar(MathUtils.lerp(FADED, 1, k));
      light.material.opacity = opacity * k;
    },
    dispose() {
      skin.dispose();
      light.material.dispose();
    },
  };
}
export type Creature = ReturnType<typeof creature>;
