import {
  ACESFilmicToneMapping,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CubeCamera,
  DirectionalLight,
  Fog,
  Group,
  HalfFloatType,
  IcosahedronGeometry,
  InstancedMesh,
  type Material,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  PointLight,
  Quaternion,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  TextureLoader,
  TubeGeometry,
  Vector3,
  WebGLCubeRenderTarget,
  WebGLRenderer,
} from "three";

import { type Creature, creature, kindOf } from "@/game/creatures";
import {
  glow,
  hash,
  lampRoom,
  nebula,
  planet,
  rabbit,
  skyDome,
  starPoints,
  starShape,
} from "@/game/models";
import { cloudSea, type Sea } from "@/game/sea";
import type { SpaceView, SpaceWord } from "@/game/space-view";

// 우주 장면 하나. 작은 달에 앉은 달토끼가 구름 바다에서 단어를 낚고, 낚은 것들은 하늘에서 헤엄칩니다.
// 화면이 바뀌면 카메라가 글과 단추 사이의 빈자리에 달토끼와 찌가 다 들어오게 움직입니다

const BASE = `${process.env.EXPO_BASE_URL ?? ""}/space/`;
const FOV = 40;
// 이보다 좁은 화면에서는 좌우가 잘리지 않게 더 넓게 봅니다
const NARROW = 0.462;
const HALF = Math.tan(MathUtils.degToRad(FOV / 2));
// 바다를 내려다보는 각도
const PITCH = 0.18;

// 달토끼, 낚싯대, 찌가 다 들어오는 칸: 가운데, 높이, 폭
const BOX = { middle: new Vector3(0.1, 0.95, 0), tall: 2.75, wide: 3.2 };
// 칸을 보는 거리. 빈자리가 아주 작을 때는 다 담지 않고 달토끼가 보이는 데서 멈춥니다
const DISTANCE = { near: 8.2, far: 14, finish: 19 };
// 판 끝에 달토끼가 빈자리 높이에서 차지하는 만큼(나머지는 낚은 것들)
const FINISH_SHARE = 0.4;
// 화면이 자리를 알려 주기 전(주소로 문제 화면을 바로 열 때)의 빈자리
const ZONE: [number, number] = [0.08, 0.84];

// 찌가 뜨는 자리와, 달토끼가 앉은 자리
const FLOAT = { x: 0.95, z: 0.9 };
const SEAT = new Vector3(-0.86, 0.79, 0.12);
const HERO_SIZE = 0.42;
// 구름 밑의 것들이 기다리는 자리(묻는 단어가 여럿일 때 찌 둘레)
const NEARBY = [
  [0.95, 0.75],
  [0.3, 1.25],
  [1.55, 1.2],
  [0.65, 1.95],
  [1.35, 2],
];

// 찌를 거두고(REEL 초) 다시 던집니다(CAST 초 뒤 물에 닿음)
const REEL = 0.22;
const CAST = 0.55;
// 낚인 것이 튀어 올라 매달려 있다가(HANG 초까지) 하늘로 갑니다(FLY 초에 닿음)
const RISE = 0.6;
const HANG = 0.95;
const FLY = 2.3;
const PEAK = new Vector3(0.7, 1.25, 1.7);
const PEAK_SIZE = 0.72;

// 하늘에서 헤엄치는 깊이와 길이(화면의 점 수)
const SKY = {
  home: { z: -2, size: 46 },
  ask: { z: -9, size: 26 },
  finish: { z: -2, size: 42 },
};
// 이보다 많으면 첫 화면에는 다 띄우지 않습니다
const HOME_MAX = 9;

// 튀는 구름과 별 조각
const PUFFS = 20;
const STARS = 36;

// 이 시간(ms)보다 오래 걸리는 화면이 이어지면 덜 촘촘하게 그립니다.
// iPhone 의 절전 모드는 빠른 기기도 초당 30번(33ms)으로 묶으므로 그보다 길게 잡습니다
const SLOW_FRAME = 40;
const FRAMES_TO_JUDGE = 45;
// 움직임이 없을 때는 초당 30번만 그려 배터리를 아낍니다
const REST_FRAME = 30;

// 매 화면 값이 목표로 다가가는 정도(dt 가 달라도 빠르기가 같게)
const toward = (dt: number, speed: number) => 1 - Math.exp(-dt * speed);
const { clamp, lerp, smoothstep } = MathUtils;

type Swimmer = SpaceWord & {
  body: Creature;
  // 화면에서 헤엄칠 자리와 크기
  place: Vector3;
  size: number;
  // 낚인 뒤 지난 시간(하늘에 있던 것은 FLY)
  time: number;
  // 하늘로 떠나기 시작한 자리
  from: Vector3;
  seed: number;
  name: HTMLElement;
};

function makeLayer() {
  const host = document.createElement("div");
  host.id = "space";
  host.setAttribute("aria-hidden", "true");
  const canvas = document.createElement("canvas");
  const labels = document.createElement("div");
  labels.className = "labels";
  host.append(canvas, labels);
  document.body.prepend(host);
  return { host, canvas, labels };
}

// 점 여러 개를 지나는 가는 대롱. 모양이 바뀌면 이미 있는 점만 옮깁니다
function pipe(radius: number, material: Material) {
  const STEPS = 14;
  const AROUND = 6;
  const curve = new CatmullRomCurve3([
    new Vector3(),
    new Vector3(0, 1, 0),
    new Vector3(0, 2, 0),
  ]);
  const mesh = new Mesh(
    new TubeGeometry(curve, STEPS, radius, AROUND),
    material,
  );
  mesh.frustumCulled = false;
  const [center, out, side, up] = [0, 0, 0, 0].map(() => new Vector3());
  return {
    mesh,
    bend(points: Vector3[]) {
      curve.points = points;
      const { position, normal } = mesh.geometry.attributes;
      for (let i = 0; i <= STEPS; i++) {
        curve.getPoint(i / STEPS, center);
        curve.getTangent(i / STEPS, out);
        side.set(0, 0, 1).cross(out).normalize();
        up.copy(out).cross(side);
        for (let j = 0; j <= AROUND; j++) {
          const a = (j / AROUND) * Math.PI * 2;
          const at = i * (AROUND + 1) + j;
          out
            .copy(side)
            .multiplyScalar(Math.cos(a))
            .addScaledVector(up, Math.sin(a));
          normal.setXYZ(at, out.x, out.y, out.z);
          out.multiplyScalar(radius).add(center);
          position.setXYZ(at, out.x, out.y, out.z);
        }
      }
      position.needsUpdate = normal.needsUpdate = true;
    },
  };
}

export function createWorld({
  onDrawn,
  onLost,
}: {
  onDrawn: () => void;
  onLost: () => void;
}) {
  const { host, canvas, labels } = makeLayer();
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true });
  } catch (e) {
    host.remove();
    throw e;
  }
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  let ratio = Math.min(window.devicePixelRatio, 2);

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 400);
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(lampRoom(), 0.03).texture;
  scene.environmentIntensity = 0.5;
  scene.fog = new Fog("#0b1230");
  pmrem.dispose();

  // ---- 하늘. 성운은 한 번만 그려 두고 입힙니다
  const cloud = nebula();
  const cube = new WebGLCubeRenderTarget(512, { type: HalfFloatType });
  const cloudScene = new Scene();
  cloudScene.add(cloud);
  new CubeCamera(1, 200, cube).update(renderer, cloudScene);
  cloud.geometry.dispose();
  cloud.material.dispose();
  const sky = new Group();
  const SPECKS = 3200;
  const speck = {
    positions: new Float32Array(SPECKS * 3),
    size: new Float32Array(SPECKS),
    warm: new Float32Array(SPECKS),
    light: new Float32Array(SPECKS),
  };
  const v = new Vector3();
  for (let i = 0; i < SPECKS; i++) {
    v.set(hash(i, 1, 5) - 0.5, hash(i, 2, 5) - 0.5, hash(i, 3, 5) - 0.5)
      .normalize()
      .multiplyScalar(150)
      .toArray(speck.positions, i * 3);
    speck.size[i] = 1.4 + 3.4 * hash(i, 4, 5) ** 7;
    speck.warm[i] = hash(i, 5, 5);
    speck.light[i] = 0.62;
  }
  const specks = starPoints(speck);
  sky.add(skyDome(cube.texture), specks);
  scene.add(sky);

  const sun = new DirectionalLight("#fff0d8", 2.5);
  sun.position.set(-5, 8, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -4,
    right: 4,
    top: 4,
    bottom: -3,
    near: 1,
    far: 26,
  });
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.02;
  const back = new DirectionalLight("#7fa2ff", 1.6);
  back.position.set(6, 3, -8);
  scene.add(sun, back);

  // ---- 달토끼가 앉은 작은 달과, 멀리 보이는 고리 행성
  const loader = new TextureLoader();
  const surface = (name: string, color = true) => {
    const texture = loader.load(`${BASE}${name}.webp`);
    texture.wrapS = RepeatWrapping;
    texture.anisotropy = 8;
    if (color) texture.colorSpace = SRGBColorSpace;
    return texture;
  };
  const moon = planet({
    radius: 1.05,
    map: surface("moon"),
    bump: surface("moon-bump", false),
    bumpScale: 4,
    rim: "#9db8ff",
  });
  // 무늬가 한 점으로 모이는 양 극이 안 보이게 축을 눕힙니다
  moon.ball.rotation.set(0, 1.3, Math.PI / 2);
  moon.position.set(-1, -0.42, 0);
  const amber = planet({
    radius: 1.5,
    map: surface("amber"),
    rim: "#ffcf96",
    ring: "#e9cfa4",
  });
  amber.position.set(0, 2.3, -19);
  amber.traverse((part) => {
    if (part instanceof Mesh) part.material.fog = false;
  });
  scene.add(moon, amber);

  // ---- 구름 바다. 넓은 화면으로 바뀌면 옆으로 더 넓게 다시 깝니다
  let sea: Sea | null = null;
  let seaAspect = 0;
  // 구름 밑을 지나는 것이 비추는 빛
  const below = new PointLight("#ffc868", 0, 3.4, 1.4);
  scene.add(below);
  function spreadSea(aspect: number) {
    if (aspect <= seaAspect) return;
    if (sea) {
      scene.remove(sea.mesh);
      sea.dispose();
    }
    seaAspect = aspect;
    sea = cloudSea(aspect);
    scene.add(sea.mesh);
  }

  // ---- 달토끼: 달 끝에 앉아 두 손으로 낚싯대를 듭니다. 등은 옆에 내려놓습니다
  const hero = rabbit();
  hero.scale.setScalar(HERO_SIZE);
  hero.legs.forEach((leg, i) => leg.rotation.set(-1.25, i ? 0.22 : -0.22, 0));
  scene.add(hero);
  scene.attach(hero.lamp);
  hero.lamp.scale.setScalar(0.34);
  hero.lamp.rotation.set(0, 0, 0);
  hero.lamp.position.set(-1.62, 0.67, 0.42);
  const shiny = (color: string, emissive: string, power: number) =>
    new MeshPhysicalMaterial({
      color,
      emissive,
      emissiveIntensity: power,
      roughness: 0.42,
      clearcoat: 0.6,
      fog: false,
    });
  const rod = pipe(0.021, shiny("#d9a441", "#d9a441", 0.1));
  rod.mesh.castShadow = true;
  const line = pipe(
    0.0055,
    new MeshBasicMaterial({
      color: "#fff0c8",
      transparent: true,
      opacity: 0.8,
      fog: false,
    }),
  );
  // 별 모양의 찌
  const star = starShape();
  const float = new Mesh(star, shiny("#ffd069", "#ffae2b", 0.55));
  float.scale.setScalar(0.1);
  const floatGlow = glow("#ffc868", 0.6, 0.6);
  scene.add(rod.mesh, line.mesh, float, floatGlow);

  // ---- 튀는 구름과 별 조각
  const bit = () => ({
    at: new Vector3(),
    speed: new Vector3(),
    life: 0,
    size: 0,
  });
  const puffs = {
    mesh: new InstancedMesh(
      new IcosahedronGeometry(1, 2),
      new MeshStandardMaterial({ color: "#8d9bc8", roughness: 1 }),
      PUFFS,
    ),
    bits: Array.from({ length: PUFFS }, bit),
  };
  const sparks = {
    mesh: new InstancedMesh(star, new MeshBasicMaterial({ fog: false }), STARS),
    bits: Array.from({ length: STARS }, bit),
  };
  const [gold, cream] = ["#ffd069", "#fff3d0"].map((color) =>
    new Color(color).multiplyScalar(1.3),
  );
  sparks.bits.forEach((_, i) =>
    sparks.mesh.setColorAt(i, i % 3 ? gold : cream),
  );
  for (const { mesh } of [puffs, sparks]) {
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
  }
  function splash({ x, z }: { x: number; z: number }, big: number) {
    for (const [group, lift, least, more] of [
      [puffs, 1.4, 0.035, 0.06],
      [sparks, 2.1, 0.035, 0.05],
    ] as const) {
      group.mesh.visible = true;
      for (const one of group.bits) {
        const a = Math.random() * Math.PI * 2;
        const out = (0.4 + Math.random() * 0.9) * big;
        one.at.set(x, 0.1, z);
        one.speed.set(
          Math.cos(a) * out,
          lift * (0.6 + Math.random() * 0.8) * Math.sqrt(big),
          Math.sin(a) * out * 0.7,
        );
        one.life = 1;
        one.size = (least + Math.random() * more) * Math.sqrt(big);
      }
    }
  }
  const matrix = new Matrix4();
  const spin = new Quaternion();
  const axis = new Vector3(0.5, 0.8, 0.33).normalize();
  const scale = new Vector3();
  function moveBits(dt: number) {
    for (const { mesh, bits } of [puffs, sparks]) {
      if (!mesh.visible) continue;
      bits.forEach((one, i) => {
        one.life = Math.max(0, one.life - dt / 1.15);
        one.speed.y -= 4.4 * dt;
        one.at.addScaledVector(one.speed, dt);
        spin.setFromAxisAngle(axis, clock * 6 + i);
        scale.setScalar(one.size * smoothstep(one.life, 0, 0.5));
        mesh.setMatrixAt(i, matrix.compose(one.at, spin, scale));
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = bits.some((one) => one.life > 0);
    }
  }

  // ---- 낚은 것들
  let swimmers: Swimmer[] = [];
  function setWords(words: SpaceWord[], stage: SpaceView["stage"]) {
    // 첫 화면에는 빛을 잃은 것까지, 문제를 풀 때는 이번 판에 낚은 것만 하늘에 있습니다
    const shown = words
      .filter((w) => (stage === "home" ? w.light > 0 : w.light === 1))
      .slice(0, stage === "home" ? HOME_MAX : undefined);
    const kept: Swimmer[] = [];
    for (const old of swimmers) {
      if (shown.some((w) => w.id === old.id)) {
        kept.push(old);
        continue;
      }
      scene.remove(old.body.group);
      old.body.dispose();
      old.name.remove();
    }
    swimmers = shown.map((word) => {
      const old = kept.find((s) => s.id === word.id);
      if (old) return Object.assign(old, word);
      const body = creature(kindOf(word.id));
      const name = document.createElement("span");
      labels.append(name);
      body.group.visible = false;
      scene.add(body.group);
      // 문제를 풀다 새로 생긴 것은 방금 낚인 것입니다
      const caught = stage === "ask" && view.stage === "ask";
      if (caught) {
        // 앞의 것이 아직 매달려 있으면 바로 하늘로 보냅니다
        for (const s of kept) if (s.time < HANG) leave(s);
        splash(FLOAT, body.span > 2 ? 2 : 1);
        sea?.ring(FLOAT.x, FLOAT.z);
      }
      return {
        ...word,
        body,
        name,
        place: new Vector3(),
        size: 1,
        time: caught ? 0 : FLY,
        from: new Vector3(),
        seed:
          6 *
          hash(
            word.id.charCodeAt(0),
            word.id.charCodeAt(word.id.length - 1),
            3,
          ),
      };
    });
    for (const s of swimmers) s.name.textContent = s.label ?? "";
  }
  function leave(s: Swimmer) {
    s.time = HANG;
    s.from.copy(s.body.group.position);
  }

  // ---- 그동안 배운 단어들: 해바라기 씨처럼 고르게 퍼지는 먼 별빛
  let past: SpaceWord[] | undefined;
  let pastPoints: ReturnType<typeof starPoints> | null = null;
  function setPast(words: SpaceWord[]) {
    if (words === past) return;
    past = words;
    if (pastPoints) {
      sky.remove(pastPoints);
      pastPoints.geometry.dispose();
      pastPoints.material.dispose();
      pastPoints = null;
    }
    if (!words.length) return;
    const count = words.length;
    const dots = {
      positions: new Float32Array(count * 3),
      size: new Float32Array(count),
      warm: new Float32Array(count).fill(0.8),
      light: new Float32Array(count),
    };
    words.forEach(({ light }, i) => {
      const turn = i * 2.39996 + 0.9;
      const far = 2.2 * Math.sqrt(i + 1.6);
      dots.positions.set(
        [Math.cos(turn) * far * 1.15, Math.sin(turn) * far + 9, -70],
        i * 3,
      );
      dots.size[i] = light === 1 ? 5 : 4;
      dots.light[i] = light === 1 ? 0.8 : 0.3;
    });
    pastPoints = starPoints(dots);
    sky.add(pastPoints);
  }

  // ---- 카메라가 볼 곳. 보는 각도는 늘 같고, 빈자리의 높이에는 그림을 위아래로 밀어(shift) 맞춥니다
  let view: SpaceView = { stage: "away" };
  type Aim = { look: Vector3; far: number; shift: number };
  const goal: Aim = { look: BOX.middle.clone(), far: 10, shift: 0 };
  const now: Aim = { look: BOX.middle.clone(), far: 10, shift: 0 };
  let width = 1;
  let height = 1;

  const point = (eye: PerspectiveCamera, { look, far, shift }: Aim) => {
    eye.position.set(
      look.x,
      look.y + far * Math.sin(PITCH),
      look.z + far * Math.cos(PITCH),
    );
    eye.rotation.set(-PITCH, 0, 0);
    eye.setViewOffset(width, height, 0, -shift * height, width, height);
    eye.updateMatrixWorld();
  };

  function aim() {
    const { stage } = view;
    if (stage === "away") {
      // 고개를 들어 하늘만 봅니다
      goal.look.set(0.1, 30, 0);
      return;
    }
    const [top, bottom] = view.zone ?? ZONE;
    // 빈자리 아래(글과 단추의 뒤)는 어둡게(public/index.html)
    host.style.setProperty("--low", `${bottom * 100}%`);
    const share = bottom - top;
    const tan = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const fit = (part: number) =>
      Math.max(
        BOX.tall / (part * 2 * tan),
        BOX.wide / (2 * tan * camera.aspect),
      );
    goal.look.copy(BOX.middle);
    goal.far =
      stage === "finish"
        ? clamp(fit(share * FINISH_SHARE), DISTANCE.near, DISTANCE.finish)
        : clamp(fit(share), DISTANCE.near, DISTANCE.far);
    // 달토끼가 화면 높이에서 차지하는 만큼
    const tall = BOX.tall / (goal.far * 2 * tan);
    const low = bottom - tall / 2;
    const middle = (top + bottom) / 2;
    goal.shift =
      (stage === "finish"
        ? low
        : stage === "home"
        ? (low + middle) / 2
        : middle) - 0.5;
    const ears = 0.5 + goal.shift - tall / 2;
    placeSwimmers(stage, top, Math.max(ears, top + share * 0.3), tan);
  }

  // 하늘의 자리를 화면 높이의 top~bottom 에 나눕니다
  const aimed = new PerspectiveCamera();
  function placeSwimmers(
    stage: "home" | "ask" | "finish",
    top: number,
    ears: number,
    tan: number,
  ) {
    const count = swimmers.length;
    if (!count) return;
    aimed.fov = camera.fov;
    aimed.aspect = camera.aspect;
    point(aimed, goal);
    const { z, size } = SKY[stage];
    const share = (view.zone ?? ZONE)[1] - top;
    // 맨 위의 어두운 띠(public/index.html)를 피합니다
    if (stage !== "ask") top += 0.03;
    // 문제를 풀 때는 낚싯줄 오른쪽 위, 나머지는 달토끼 머리 위
    const [left, right, low] =
      stage === "ask"
        ? [0.62, 0.97, top + share * 0.45]
        : [
            stage === "finish" ? 0.04 : 0.1,
            stage === "finish" ? 0.98 : 0.9,
            ears,
          ];
    const cols =
      stage === "finish"
        ? clamp(Math.floor(width / 185), 1, Math.ceil(count / 2))
        : clamp(
            Math.ceil(
              Math.sqrt(
                (count * (right - left) * width) / ((low - top) * height),
              ),
            ),
            1,
            count,
          );
    const rows = Math.ceil(count / cols);
    const [cellW, cellH] = [(right - left) / cols, (low - top) / rows];
    swimmers.forEach((s, i) => {
      const [col, row] = [i % cols, Math.floor(i / cols)];
      const pixels = Math.min(size, cellH * height * 0.95);
      const x =
        stage === "finish"
          ? left + col * cellW + size / 2 / width
          : left + (col + 0.5 + (hash(i, 1, 8) - 0.5) * 0.4) * cellW;
      const y =
        top +
        (row + 0.5 + (stage === "finish" ? 0 : (hash(i, 2, 8) - 0.5) * 0.5)) *
          cellH;
      // 화면의 그 점에서 깊이 z 인 자리
      s.place.set(x * 2 - 1, 1 - y * 2, 0.5).unproject(aimed);
      s.place.sub(aimed.position);
      s.place.multiplyScalar((z - aimed.position.z) / s.place.z);
      const depth = s.place.length();
      s.place.add(aimed.position);
      s.size = (pixels * ((2 * depth * tan) / height)) / s.body.span;
    });
  }

  function resize() {
    width = host.clientWidth;
    height = host.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = MathUtils.radToDeg(
      2 * Math.atan(HALF * Math.max(1, NARROW / camera.aspect)),
    );
    spreadSea(camera.aspect);
    aim();
    wake();
  }

  // ---- 매 화면
  let clock = 0;
  let last = 0;
  let drawn = 0;
  let request = 0;
  let restless = 1;
  // 낚싯대가 휜 정도, 기뻐하는 정도, 시무룩한 정도
  const mood = { bend: 0, glad: 0, sad: 0 };
  // 찌: reach 0 낚싯대 끝에 매달림 → 1 물 위. from 은 거두기 시작할 때의 reach, time 은 새로 던지기로 한 뒤 지난 시간
  const cast = { reach: 1, from: 1, time: REEL + CAST, dip: 0 };
  const hand = new Vector3();
  const middle = new Vector3();
  const tip = new Vector3();
  const end = new Vector3();
  const sag = new Vector3();
  const grip = new Vector3();

  const hanging = () => swimmers.find((s) => s.time < HANG);

  function moveHero(dt: number) {
    const held = hanging();
    const glad = !!held || view.mood === "right" || view.stage === "finish";
    const sad = view.mood === "wrong";
    const pull = toward(dt, 8);
    mood.glad = lerp(mood.glad, glad ? 1 : 0, pull);
    mood.sad = lerp(mood.sad, sad ? 1 : 0, pull);
    mood.bend = lerp(
      mood.bend,
      held ? 1 - 0.8 * (held.time / HANG) : 0.45 * cast.dip,
      toward(dt, 14),
    );
    const t = clock;
    const jump = mood.glad * Math.abs(Math.sin(t * 8)) * 0.07;
    hero.position.copy(SEAT);
    hero.position.y += jump;
    hero.rotation.set(
      -0.05 - mood.bend * 0.16 + 0.02 * Math.sin(t * 1.4),
      0.86,
      0,
    );
    hero.head.rotation.set(
      0.06 - 0.3 * mood.glad + 0.24 * mood.sad,
      -0.22 - 0.13 * mood.glad,
      0.04 * Math.sin(t * 0.9),
    );
    hero.ears.forEach(
      (ear, i) => (ear.rotation.z = (i ? -1 : 1) * (0.16 + 0.94 * mood.sad)),
    );
    hero.arms.forEach((arm, i) =>
      arm.rotation.set(
        -1.15 - mood.bend * 0.25 - mood.glad * 0.5,
        0,
        (i ? -1 : 1) * 0.42,
      ),
    );
    const blink = t % 3.7 < 0.13 ? 0.12 : 1 - 0.45 * mood.sad;
    for (const eye of hero.eyes) eye.scale.y = blink;
    hero.updateMatrixWorld(true);

    const bend = mood.bend + 0.03 * Math.sin(t * 2);
    // 가까운 쪽 손(models.js 의 팔 끝)에 쥡니다
    hand.set(0, -0.46, 0).applyMatrix4(hero.arms[0].matrixWorld);
    tip.set(0.98 - bend * 0.12, 2.18 - bend * 0.62, 0.85);
    middle.set(0.18, 1.76 - bend * 0.05, 0.72);
    grip.copy(hand).add(end.set(-0.1, -0.08, -0.04));
    rod.bend([grip, hand, middle, tip]);
  }

  function moveFloat(dt: number) {
    const t = clock;
    const held = hanging();
    cast.time += dt;
    cast.dip = Math.max(0, cast.dip - dt * 1.4);
    const before = cast.reach;
    if (held) cast.reach = cast.from = 0;
    else {
      cast.reach =
        cast.time < REEL
          ? cast.from * (1 - cast.time / REEL)
          : clamp((cast.time - REEL) / CAST, 0, 1);
      if (before < 1 && cast.reach === 1) {
        sea!.ring(FLOAT.x, FLOAT.z);
        splash(FLOAT, 0.3);
      }
    }
    float.visible = floatGlow.visible = !held;
    let slack = 0.03;
    if (held)
      end.copy(held.body.mouth).applyMatrix4(held.body.group.matrixWorld);
    else {
      const k = smoothstep(cast.reach, 0, 1);
      const water =
        sea!.heightAt(FLOAT.x, FLOAT.z) +
        0.1 -
        cast.dip * (0.09 + 0.05 * Math.sin(t * 17));
      float.position
        .set(
          tip.x + 0.05 * Math.sin(t * 1.9),
          tip.y - 0.4,
          tip.z + 0.04 * Math.cos(t * 1.6),
        )
        .lerp(end.set(FLOAT.x, water, FLOAT.z), k);
      const arc = 0.5 * Math.sin(Math.PI * k);
      float.position.y += arc;
      float.position.z += arc;
      float.rotation.set(
        0.1,
        0.5 * Math.sin(t * 1.3),
        0.14 * Math.sin(t * 2.1) + cast.dip * 0.3 * Math.sin(t * 15),
      );
      floatGlow.position.copy(float.position);
      end.copy(float.position);
      end.y += 0.1;
      slack = 0.22 * k * (1 - clamp(mood.bend * 1.6, 0, 1));
    }
    sag.copy(tip).lerp(end, 0.5);
    sag.x -= slack * 0.4;
    sag.y -= slack;
    line.bend([tip, sag, end]);
  }

  // 구름 밑의 빛. 첫 화면에서는 아직 안 배운 단어들이 지나다니고, 문제를 낼 때는 묻는 단어가 찌로 다가옵니다
  let missed = 0;
  function moveShades(dt: number) {
    const { stage, words = [], focus = [], bites = [] } = view;
    const hidden =
      stage === "ask"
        ? focus.filter((id) => words.find((w) => w.id === id)?.light !== 1)
        : stage === "home"
        ? words.filter((w) => !w.light).map((w) => w.id)
        : [];
    missed = Math.max(0, missed - dt / 1.2);
    const single = stage === "ask" && focus.length === 1;
    sea!.shades.forEach((shade, i) => {
      const on = i < hidden.length;
      const t = clock * 0.35 + i * 2.1;
      const [x, z] = single
        ? NEARBY[0]
        : stage === "ask"
        ? NEARBY[i]
        : [1.1 + 1.1 * Math.sin(t), 0.4 + 1.5 * Math.cos(t * 0.8)];
      // 틀리면 옆으로 달아났다가 돌아옵니다
      const away = 1.3 * Math.sin(Math.PI * missed);
      const drift = single ? 0.12 : 0.2;
      const pull = toward(dt, 2.6);
      shade.x = lerp(shade.x, x + away + drift * Math.sin(t * 2.2), pull);
      shade.y = lerp(shade.y, z + drift * Math.cos(t * 1.7), pull);
      const power = !on
        ? 0
        : single
        ? 0.85
        : bites.includes(hidden[i])
        ? 0.9
        : 0.5;
      shade.z = lerp(
        shade.z,
        power * (1 - 0.6 * Math.sin(Math.PI * missed)),
        pull,
      );
      shade.w = single ? 1 : 0.8;
    });
    const [near] = sea!.shades;
    below.intensity = near.z * 5;
    below.position.set(near.x, 0.35, near.y + 0.3);
  }

  const ease = (k: number) => k * k * (3 - 2 * k);
  function moveSwimmers(dt: number) {
    const t = clock;
    const pull = toward(dt, 2.4);
    for (const s of swimmers) {
      const { group } = s.body;
      s.body.swim(t + s.seed);
      s.body.shine(s.light === 1 ? 1 : 0);
      const before = s.time;
      s.time = Math.min(FLY, s.time + dt);
      const large = s.body.span > 2 ? 1.5 : 1;
      const peak = (PEAK_SIZE * large) / s.body.span;
      if (s.time < HANG) {
        // 물 밖으로 튀어 올라 낚싯줄에 매달립니다
        const k = clamp(s.time / RISE, 0, 1);
        const e = 1 - (1 - k) ** 3;
        group.position.set(
          lerp(FLOAT.x, PEAK.x, e) + 0.2 * Math.sin(k * Math.PI),
          lerp(-0.5, PEAK.y, e),
          lerp(FLOAT.z, PEAK.z, e),
        );
        group.scale.setScalar(peak * smoothstep(k, 0, 0.35));
        group.rotation.set(0, -0.7 + (1 - e) * 5, (1 - e) * 1.2);
        group.visible = true;
        continue;
      }
      if (before < HANG) leave(s);
      const turn = s.seed > 3 && view.stage !== "finish" ? Math.PI + 0.5 : -0.5;
      end.copy(s.place);
      end.x += 0.06 * s.size * Math.sin(t * 0.5 + s.seed * 3);
      end.y += 0.1 * s.size * Math.sin(t * 1.1 + s.seed);
      if (s.time < FLY) {
        // 둥글게 날아 하늘의 제자리로
        const k = ease((s.time - HANG) / (FLY - HANG));
        group.position.lerpVectors(s.from, end, k);
        group.position.y += 0.9 * Math.sin(Math.PI * k);
        group.scale.setScalar(lerp(peak, s.size, k));
        group.rotation.set(0, lerp(-0.7, turn, k), 0);
      } else if (!group.visible) {
        // 하늘에 있던 것은 처음부터 제자리에
        group.visible = true;
        group.position.copy(end);
        group.rotation.y = turn;
        group.scale.setScalar(s.size);
      } else {
        group.position.lerp(end, pull);
        group.rotation.y = lerp(group.rotation.y, turn, pull);
        group.rotation.z = 0.08 * Math.sin(t * 1.3 + s.seed);
        group.scale.setScalar(lerp(group.scale.x, s.size, pull));
      }
    }
  }

  // 이름은 판 끝에서만, 동물의 오른쪽에 씁니다
  function placeLabels() {
    const show = view.stage === "finish";
    labels.style.opacity = show ? "1" : "0";
    if (!show) return;
    for (const { name, place } of swimmers) {
      end.copy(place).project(camera);
      const x = ((end.x + 1) / 2) * width + SKY.finish.size / 2 + 14;
      const y = ((1 - end.y) / 2) * height;
      name.style.transform = `translate(${x}px,${y}px) translate(0,-50%)`;
    }
  }

  function frame(ms: number) {
    request = requestAnimationFrame(frame);
    const passed = ms - last;
    if (restless < 0.004 && passed < REST_FRAME) return;
    last = ms;
    const dt = Math.min(0.05, passed / 1000);
    clock += dt;
    judge(passed);

    const pull = toward(dt, 3.5);
    now.look.lerp(goal.look, pull);
    now.far = lerp(now.far, goal.far, pull);
    now.shift = lerp(now.shift, goal.shift, pull);
    point(camera, now);
    const fog = scene.fog as Fog;
    fog.near = now.far - 0.6;
    fog.far = now.far + 17.4;

    // 하늘만 보일 때는 바다를 그리지 않습니다
    const down = now.look.y < 10;
    for (const thing of [sea!.mesh, moon, amber, hero, hero.lamp])
      thing.visible = down;
    if (down) {
      sea!.move(dt);
      moveShades(dt);
      moveHero(dt);
      moveFloat(dt);
      moveSwimmers(dt);
      moveBits(dt);
      amber.ball.rotation.y = clock * 0.05;
      // 하늘이 빈 첫 화면에서만 왼쪽에 보이고, 글이나 동물이 놓이는 화면에서는 밖으로 비킵니다
      const edge = -2.6 - 5 * Math.max(0, camera.aspect - NARROW);
      amber.position.x = lerp(
        amber.position.x,
        view.stage === "home" && !swimmers.length ? edge - 1.1 : edge * 4,
        toward(dt, 1.6),
      );
    }
    // 하늘은 아주 멀어서 카메라를 따라옵니다
    sky.position.copy(camera.position);
    for (const points of [specks, pastPoints])
      if (points) {
        points.material.uniforms.t.value = clock;
        points.material.uniforms.r.value = ratio;
      }
    renderer.render(scene, camera);
    placeLabels();
    host.dataset.ready = "true";
    onDrawn();

    restless = Math.max(
      now.look.distanceTo(goal.look),
      Math.abs(now.far - goal.far),
      Math.abs(now.shift - goal.shift),
      // 하늘만 보일 때는 아래의 움직임이 멈춰 있어 세지 않습니다
      ...(down
        ? [
            cast.dip,
            missed,
            cast.reach < 1 || sparks.mesh.visible ? 1 : 0,
            ...swimmers.map((s) => FLY - s.time),
          ]
        : []),
    );
    // 다른 화면의 배경은 다 움직였으면 멈춰 둡니다
    if (view.stage === "away" && restless < 0.02) sleep();
  }

  // 느린 기기에서는 점을 덜 촘촘하게, 그래도 느리면 그림자를 끕니다
  let slow = 0;
  function judge(passed: number) {
    if (restless < 0.004 || passed > 200) return;
    slow += passed;
    if (++drawn < FRAMES_TO_JUDGE) return;
    const average = slow / drawn;
    slow = drawn = 0;
    if (average < SLOW_FRAME) return;
    if (ratio > 1) {
      ratio = Math.max(1, ratio * 0.75);
      resize();
    } else renderer.shadowMap.enabled = sun.castShadow = false;
  }

  // 무엇을 보여 줄지 듣기 전에는 그리지 않습니다
  let first = true;
  function wake() {
    if (first || request || document.hidden) return;
    last = performance.now();
    restless = 1;
    request = requestAnimationFrame(frame);
  }
  function sleep() {
    cancelAnimationFrame(request);
    request = 0;
  }

  const onVisible = () => (document.hidden ? sleep() : wake());
  const lost = (e: Event) => {
    e.preventDefault();
    onLost();
  };
  const watch = new ResizeObserver(resize);
  document.addEventListener("visibilitychange", onVisible);
  canvas.addEventListener("webglcontextlost", lost);
  watch.observe(host);
  resize();
  // 셰이더도 미리 만들어 둡니다
  renderer.compile(scene, camera);

  return {
    show(next: SpaceView) {
      const before = view;
      if (next.words) setWords(next.words, next.stage);
      if (next.past) setPast(next.past);
      view = next;
      for (const s of swimmers)
        s.name.className = next.kin?.includes(s.id) ? "kin" : "";
      if (next.stage === "ask") {
        // 새 문제면 찌를 거뒀다가 다시 던집니다
        if (next.focus?.join() !== before.focus?.join())
          Object.assign(cast, { from: cast.reach, time: 0 });
        if (next.mood === "wrong" && before.mood !== "wrong") missed = 1;
        // 맞혔지만 아직 안 낚인 것은 찌를 물고 흔듭니다
        if ((next.bites?.length ?? 0) > (before.bites?.length ?? 0)) {
          cast.dip = 1;
          splash(FLOAT, 0.5);
          sea?.ring(FLOAT.x, FLOAT.z);
        }
      }
      aim();
      // 처음에는 날아오지 않고 그 자리에서 시작합니다
      if (first) {
        first = false;
        now.look.copy(goal.look);
        now.far = goal.far;
        now.shift = goal.shift;
      }
      wake();
    },
    dispose() {
      sleep();
      watch.disconnect();
      document.removeEventListener("visibilitychange", onVisible);
      canvas.removeEventListener("webglcontextlost", lost);
      renderer.dispose();
      host.remove();
    },
  };
}

export type World = ReturnType<typeof createWorld>;
