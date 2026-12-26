import {
  BufferGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  ConeGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// 직접 만든 3D 모양: 앱의 캐릭터 "보카노"와 섬의 야자나무·덤불.
// 복습 장면(components/hop-scene.web.tsx)과 그림 뽑기(art/index.html)가 같이 써서, 어느 화면에서나 같은 모습입니다

// 꼬마 화산 보카노. 이마로 흘러내린 용암이 vocanism 의 V 입니다.
// 밑면 가운데가 (0,0,0), 키 1.57(불씨까지 1.95), 앞은 +z 입니다
const COLORS = {
  body: "#ff8d76",
  lava: "#ffe8cd",
  crater: "#ffb38a",
  spark: "#ffb38a",
  dark: "#16263f",
  cheek: "#ffc4b3",
};

// 옆모습(반지름, 높이)
const PROFILE = [
  [0, 0],
  [0.62, 0],
  [0.8, 0.02],
  [0.92, 0.1],
  [0.95, 0.22],
  [0.9, 0.38],
  [0.8, 0.6],
  [0.69, 0.84],
  [0.59, 1.08],
  [0.51, 1.3],
  [0.455, 1.46],
  [0.4, 1.545],
  [0.32, 1.57],
  [0.24, 1.54],
  [0.16, 1.47],
  [0, 1.44],
];
const curve = new CatmullRomCurve3(
  PROFILE.map(([r, y]) => new Vector3(r, y, 0)),
  false,
  "centripetal",
);
// 겉면이 바라보는 쪽(옆모습에서)
const normalAt = (t) => {
  const d = curve
    .getPoint(Math.min(1, t + 0.004))
    .sub(curve.getPoint(t - 0.004))
    .normalize();
  return { r: d.y, y: -d.x };
};
// 높이 y 인 겉면의 자리
function heightToT(y) {
  let low = 0.2;
  let high = 0.86;
  for (let i = 0; i < 24; i++) {
    const t = (low + high) / 2;
    if (curve.getPoint(t).y < y) low = t;
    else high = t;
  }
  return (low + high) / 2;
}

// 용암이 어디까지 흘러내렸는지(각도 a, 0 이 앞). 앞은 V 로 깊게, 옆과 뒤는 얕은 물결로
function lavaEnd(a) {
  const d = Math.abs(a);
  if (d >= 0.62) return 0.63 + 0.03 * Math.cos((d - 0.62) * 7.2);
  // V 의 끝은 둥글게
  return 0.485 + (d < 0.09 ? 0.0105 + (d / 0.09) ** 2 * 0.0105 : d * 0.234);
}
function lavaGeometry() {
  const TOP = 0.86;
  const AROUND = 144;
  const DOWN = 16;
  const positions = [];
  const index = [];
  for (let i = 0; i <= AROUND; i++) {
    const a = (i / AROUND) * 2 * Math.PI - Math.PI;
    const end = lavaEnd(a);
    for (let j = 0; j <= DOWN; j++) {
      const s = j / DOWN;
      const t = TOP + (end - TOP) * s;
      const p = curve.getPoint(t);
      const n = normalAt(t);
      // 도톰하게 덮고 끝에서 얇아집니다
      const edge = Math.max(0, (s - 0.72) / 0.28);
      const thick = 0.052 * Math.sqrt(1 - edge ** 2) + 0.002;
      const r = p.x + n.r * thick;
      positions.push(Math.sin(a) * r, p.y + n.y * thick, Math.cos(a) * r);
      if (i === AROUND || j === DOWN) continue;
      const k = i * (DOWN + 1) + j;
      index.push(k, k + 1, k + DOWN + 1);
      index.push(k + 1, k + DOWN + 2, k + DOWN + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// 분화구에서 튀는 불씨(물방울 모양)
function sparkGeometry() {
  const points = [];
  for (let i = 0; i <= 18; i++) {
    const u = i / 18;
    const tip = u > 0.7 ? 1 - (u - 0.7) * 1.1 : 1;
    points.push(
      new Vector2(
        Math.sin(u * Math.PI) * (1 - u * 0.42) * 0.1 * tip,
        -Math.cos(u * Math.PI) * 0.1 + Math.max(0, u - 0.5) ** 1.6 * 0.24,
      ),
    );
  }
  return new LatheGeometry(points, 20);
}

// mood: 눈을 뜬 smile, 활짝 웃는 joy, 자는 sleep. item: 오늘의 소품(ITEMS). colors: 일부 색 바꾸기
export function createVocano({
  mood = "smile",
  item = "plain",
  colors = {},
} = {}) {
  const color = { ...COLORS, ...colors };
  const group = new Group();
  const lambert = (c, more) => new MeshLambertMaterial({ color: c, ...more });
  const add = (geometry, material) => {
    const mesh = new Mesh(geometry, material);
    group.add(mesh);
    return mesh;
  };
  // 겉면 위 (각도, 높이) 에 겉면을 따라 붙입니다. out 은 띄우는 거리
  const stick = (mesh, a, y, out = 0) => {
    const t = heightToT(y);
    const n = normalAt(t);
    const r = curve.getPoint(t).x + n.r * out;
    mesh.position.set(Math.sin(a) * r, y + n.y * out, Math.cos(a) * r);
    mesh.rotation.set(-Math.atan2(n.y, n.r) * 0.9, a, 0, "YXZ");
    return mesh;
  };

  const side = curve
    .getPoints(48)
    .map((p) => new Vector2(Math.max(0, p.x), p.y));
  add(new LatheGeometry(side, 64), lambert(color.body));
  add(lavaGeometry(), lambert(color.lava, { side: DoubleSide }));
  const crater = add(
    new CircleGeometry(0.3, 32),
    new MeshBasicMaterial({ color: color.crater }),
  );
  crater.rotation.x = -Math.PI / 2;
  crater.position.y = 1.515;

  const dark = lambert(color.dark);
  const white = new MeshBasicMaterial({ color: "#ffffff" });
  for (const s of [-1, 1]) {
    if (mood === "smile") {
      const eye = stick(
        add(new SphereGeometry(0.1, 24, 18), dark),
        s * 0.4,
        0.66,
      );
      eye.scale.set(0.8, 1.06, 0.42);
      const glint = add(new SphereGeometry(0.03, 12, 10), white);
      stick(glint, s * 0.4 + 0.045, 0.71, 0.045).scale.z = 0.5;
    } else {
      const lid = add(new TorusGeometry(0.085, 0.024, 10, 20, Math.PI), dark);
      stick(lid, s * 0.4, mood === "joy" ? 0.63 : 0.68, 0.012);
      if (mood === "sleep") lid.rotation.z = Math.PI;
    }
    const cheek = add(new SphereGeometry(0.075, 18, 12), lambert(color.cheek));
    stick(cheek, s * 0.72, 0.5, -0.004).scale.set(1.05, 0.62, 0.22);
  }
  if (mood === "joy") {
    const mouth = add(new CircleGeometry(0.1, 24, Math.PI, Math.PI), dark);
    stick(mouth, 0, 0.55, 0.014).scale.set(1.1, 0.95, 1);
  } else {
    const mouth = add(
      new TorusGeometry(0.078, 0.02, 10, 20, Math.PI * 0.86),
      dark,
    );
    stick(mouth, 0, 0.575, 0.012).rotation.z = Math.PI * 1.07;
  }

  if (mood !== "sleep")
    for (const [x, y, z, size] of [
      [0, 1.83, 0, 1.12],
      [-0.33, 1.72, 0.05, 0.5],
      [0.32, 1.76, -0.04, 0.42],
    ]) {
      const spark = add(
        sparkGeometry(),
        new MeshBasicMaterial({ color: color.spark }),
      );
      spark.name = "spark";
      spark.position.set(x, y, z);
      spark.scale.setScalar(size);
    }

  PUT_ON[item]({ group, add, stick, lambert });
  return group;
}

// 소품 입히기. 이름은 그림 파일 이름(assets/images/vocano)과 같습니다
const SEA = "#5e93c4";
const NAVY = "#26486f";
const PUT_ON = {
  plain() {},
  // 목도리
  scarf({ add, stick, lambert }) {
    const ring = add(new TorusGeometry(0.89, 0.085, 12, 56), lambert(SEA));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.32;
    ring.scale.z = 1.25;
    for (const [a, y, tilt] of [
      [0.62, 0.21, 0.2],
      [0.78, 0.23, -0.12],
    ]) {
      const tail = add(new CapsuleGeometry(0.07, 0.17, 6, 14), lambert(SEA));
      stick(tail, a, y, 0.07).rotation.z = tilt;
      tail.scale.z = 0.6;
    }
  },
  // 동그란 안경
  glasses({ add, stick, lambert }) {
    for (const s of [-1, 1])
      stick(
        add(new TorusGeometry(0.155, 0.02, 10, 32), lambert(NAVY)),
        s * 0.4,
        0.67,
        0.05,
      );
    const bridge = add(
      new TorusGeometry(0.145, 0.018, 8, 16, Math.PI),
      lambert(NAVY),
    );
    stick(bridge, 0, 0.67, 0.05).scale.y = 0.4;
  },
  // 물놀이 튜브
  tube({ add, lambert }) {
    const PIECES = 8;
    for (let i = 0; i < PIECES; i++) {
      const piece = add(
        new TorusGeometry(0.97, 0.16, 14, 12, (Math.PI * 2) / PIECES),
        lambert(i % 2 ? "#ffffff" : SEA),
      );
      piece.rotation.set(Math.PI / 2, 0, (i * Math.PI * 2) / PIECES);
      piece.position.y = 0.2;
    }
  },
  // 귀 옆에 꽂은 꽃
  flower({ group, stick, lambert }) {
    const spot = new Group();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const petal = new Mesh(
        new SphereGeometry(0.075, 14, 10),
        lambert("#ffffff"),
      );
      petal.position.set(Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0);
      petal.scale.z = 0.5;
      spot.add(petal);
    }
    const middle = new Mesh(
      new SphereGeometry(0.055, 14, 10),
      lambert("#f2b84b"),
    );
    middle.position.z = 0.04;
    spot.add(middle);
    // 용암 위에 얹으므로 그만큼 띄웁니다
    group.add(stick(spot, 0.78, 1.2, 0.09));
  },
  // 나비넥타이
  bow({ add, stick, lambert }) {
    for (const s of [-1, 1]) {
      const wing = add(new ConeGeometry(0.1, 0.19, 20), lambert(NAVY));
      stick(wing, s * 0.1, 0.36, 0.05).rotation.z = (s * Math.PI) / 2;
      wing.scale.z = 0.5;
    }
    stick(add(new SphereGeometry(0.05, 16, 12), lambert(NAVY)), 0, 0.36, 0.07);
  },
};
export const ITEMS = Object.keys(PUT_ON);

// 여러 도형을 색까지 하나로 합칩니다. 나무가 많아도 한 그루를 한 번에 그려 폰이 덜 바쁩니다
function merge(parts) {
  return mergeGeometries(
    parts.map(([geometry, color]) => {
      const { r, g, b } = new Color(color);
      const count = geometry.attributes.position.count;
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
      geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
      return geometry.toNonIndexed();
    }),
  );
}

// 바람에 기운 야자나무. 키 1.5
export function palmGeometry() {
  const trunk = new CatmullRomCurve3([
    new Vector3(0, 0, 0),
    new Vector3(0.05, 0.4, 0),
    new Vector3(0.16, 0.8, 0),
    new Vector3(0.32, 1.14, 0),
  ]);
  const top = trunk.getPoint(1);
  const parts = [[new TubeGeometry(trunk, 10, 0.075, 8), "#b98a68"]];
  for (let i = 0; i < 7; i++) {
    const leaf = new SphereGeometry(1, 12, 8);
    // 잎 하나: 납작하고 길게, 안쪽 끝이 줄기에 오게 옮긴 뒤 아래로 휘어 늘어뜨립니다
    leaf.scale(0.34, 0.035, 0.12).translate(0.32, 0, 0);
    const p = leaf.attributes.position;
    for (let k = 0; k < p.count; k++)
      p.setY(
        k,
        p.getY(k) + 0.1 - 0.75 * (p.getX(k) - 0.36) ** 2 - 0.12 * p.getX(k),
      );
    leaf.computeVertexNormals();
    leaf.rotateY((i / 7) * Math.PI * 2 + 0.3).translate(top.x, top.y, top.z);
    parts.push([leaf, i % 2 ? "#6fae87" : "#5c9a78"]);
  }
  for (const [x, z] of [
    [0.07, 0.07],
    [-0.06, 0.08],
  ])
    parts.push([
      new SphereGeometry(0.065, 10, 8).translate(top.x + x, top.y - 0.06, z),
      "#8f6248",
    ]);
  return merge(parts);
}

// 둥근 덤불에 살구색 꽃 몇 송이. 키 0.6
export function bushGeometry() {
  const parts = [
    [new SphereGeometry(0.34, 16, 12).translate(0, 0.26, 0), "#6fae87"],
    [new SphereGeometry(0.24, 14, 10).translate(0.3, 0.18, 0.08), "#7dba93"],
    [new SphereGeometry(0.22, 14, 10).translate(-0.28, 0.17, 0.1), "#5c9a78"],
  ];
  for (const [x, y, z] of [
    [-0.08, 0.5, 0.2],
    [0.16, 0.42, 0.26],
    [0.36, 0.34, 0.2],
    [-0.3, 0.3, 0.27],
  ])
    parts.push([new SphereGeometry(0.05, 8, 6).translate(x, y, z), "#ff8d76"]);
  return merge(parts);
}
