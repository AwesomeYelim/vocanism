import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CubeCamera,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HalfFloatType,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  RepeatWrapping,
  RingGeometry,
  Scene,
  type Sprite,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  WebGLCubeRenderTarget,
  WebGLRenderer,
} from "three";

import { joints, layout } from "@/game/constellation";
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
import { DIM, type SpaceStar, type SpaceView } from "@/game/space-view";

// 우주 장면 하나. 단어의 별자리(가까이), 배운 별자리들(먼 하늘), 작은 달과 달토끼가 한 공간에 있고
// 화면이 바뀌면 카메라와 달토끼가 그 자리로 날아갑니다

const BASE = `${process.env.EXPO_BASE_URL ?? ""}/space/`;
const FOV = 40;
// 이보다 좁은 화면에서는 좌우가 잘리지 않게 더 넓게 봅니다
const NARROW = 0.462;
const HALF = Math.tan(MathUtils.degToRad(FOV / 2));

// 별자리가 뜨는 깊이와, 폭의 절반
const SKY = { z: -6, w: 2.1 };
// 별이 적으면 이 간격보다 벌어지지 않게 줄입니다
const GAP_Y = 0.8;
const STAR = 0.17;
// 먼 하늘
const FAR_Z = -42;
const FAR_SIZE = 1.5;

// 집에 있을 때: 카메라까지의 거리, 달의 맨 위, 달토끼의 크기.
// 달토끼는 빈자리 높이의 share 를 넘지 않게 작아집니다
const HOME = { far: 13, ground: -1.5, size: 0.84, share: 0.45 };
// 크기 1 인 달토끼의 키(발끝에서 귀 끝)와, 발끝에서 가운데까지
const TALL = 3.65;
const FEET = 0.335;
// 화면이 자리를 알려 주기 전(주소로 문제 화면을 바로 열 때)의 빈자리
const ZONE: [number, number] = [0.08, 0.84];
// 문제를 낼 때 달토끼의 크기와, 별에서 떨어진 자리
const NEAR = { size: 0.27, offset: new Vector3(0.48, -0.6, 0.5) };
// 문제를 낼 때 화면의 빈자리에 담을 높이와 폭
const NEAR_BOX = { height: 1.5, width: 1.42 };

// 다음 별로 건너가기(초): 두 별이 다 보이게 물러나고, FLY 동안 달토끼가 선을 그으며 건너고, CLOSE 부터 다가갑니다
const FLY = [0.3, 1.15];
const CLOSE = 1.05;
const TRIP = 1.9;
// 두 별 밖으로 더 보일 폭(왼쪽, 오른쪽의 달토끼, 위, 아래의 달토끼)과 가장 멀리 물러나는 거리
const TRIP_ROOM = { left: 0.4, right: 1, up: 0.45, down: 0.8, far: 16 };

// 별의 겉과 스스로 내는 빛: 꺼짐, 흐려짐, 켜짐
const OFF = [new Color("#6f7cb4"), new Color("#0d1230")];
const FAINT = [new Color("#c79a5c"), new Color("#4a2f10")];
const LIT = [new Color("#ffd069"), new Color("#ffae2b")];
const HALO_OFF = new Color("#6f86d6");
const HALO_LIT = new Color("#ffc868");

// 이 시간(ms)보다 오래 걸리는 화면이 이어지면 덜 촘촘하게 그립니다.
// iPhone 의 절전 모드는 빠른 기기도 초당 30번(33ms)으로 묶으므로 그보다 길게 잡습니다
const SLOW_FRAME = 40;
const FRAMES_TO_JUDGE = 45;
// 움직임이 없을 때는 초당 30번만 그려 배터리를 아낍니다
const REST_FRAME = 30;

const UP = new Vector3(0, 1, 0);

// 매 화면 값이 목표로 다가가는 정도(dt 가 달라도 빠르기가 같게)
const toward = (dt: number, speed: number) => 1 - Math.exp(-dt * speed);

type Node = {
  id: string;
  group: Group;
  star: Mesh<BufferGeometry, MeshStandardMaterial>;
  halo: Sprite;
  label: HTMLElement;
  // 갈 자리
  place: Vector3;
  // 지금 밝기와 갈 밝기
  light: number;
  goal: number;
  // 막 켜졌을 때 번쩍임(1 → 0)
  flash: number;
  // 지금 크기(묻는 별은 크고 나머지는 작음)
  size: number;
};
type Link = {
  mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  a: Node;
  b: Node;
  shown: number;
  // 같은 어근의 별을 이은 선
  kin: boolean;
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
  scene.environmentIntensity = 0.55;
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
  const STARS = 3200;
  const speck = {
    positions: new Float32Array(STARS * 3),
    size: new Float32Array(STARS),
    warm: new Float32Array(STARS),
    light: new Float32Array(STARS),
  };
  const v = new Vector3();
  for (let i = 0; i < STARS; i++) {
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

  const sun = new DirectionalLight("#fff0d8", 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -3,
    right: 3,
    top: 3,
    bottom: -3,
    near: 1,
    far: 30,
  });
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.02;
  const back = new DirectionalLight("#7fa2ff", 1.5);
  back.position.set(6, 3, -8);
  scene.add(sun, sun.target, back);

  // ---- 행성: 달토끼가 사는 달과 멀리 보이는 둘
  const loader = new TextureLoader();
  const surface = (name: string, color = true) => {
    const texture = loader.load(`${BASE}${name}.webp`);
    texture.wrapS = RepeatWrapping;
    texture.anisotropy = 8;
    if (color) texture.colorSpace = SRGBColorSpace;
    return texture;
  };
  const moon = planet({
    radius: 3,
    map: surface("moon"),
    bump: surface("moon-bump", false),
    bumpScale: 7,
    rim: "#9db8ff",
  });
  moon.position.set(0, -4.5, 0);
  const amber = planet({
    radius: 1.3,
    map: surface("amber"),
    rim: "#ffcf96",
    ring: "#e9cfa4",
  });
  amber.position.set(-4.6, -1.2, -16);
  const mint = planet({ radius: 0.5, map: surface("mint"), rim: "#8ff0e0" });
  mint.position.set(4.2, -2.1, -13);
  scene.add(moon, amber, mint);

  // ---- 달토끼와, 별이 켜질 때 퍼지는 고리
  const hero = rabbit();
  scene.add(hero);
  const ripple = new Mesh(
    new RingGeometry(0.975, 1, 96),
    new MeshBasicMaterial({
      color: "#ffe2a0",
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  ripple.visible = false;
  scene.add(ripple);

  // ---- 가까운 별자리
  const body = starShape();
  const thread = new CylinderGeometry(0.012, 0.012, 1, 8);
  // 두 자리를 잇게 놓습니다. 별에 닿지 않을 만큼(gap) 짧게
  const stretch = (mesh: Mesh, a: Vector3, b: Vector3, gap: number) => {
    mesh.position.copy(a).lerp(b, 0.5);
    mesh.quaternion.setFromUnitVectors(UP, v.copy(b).sub(a).normalize());
    mesh.scale.y = Math.max(0.01, a.distanceTo(b) - gap);
  };
  // 달토끼가 건너온 길
  const trail = new Mesh(
    thread,
    new MeshBasicMaterial({ color: "#ffd48a", transparent: true }),
  );
  trail.visible = false;
  scene.add(trail);
  let nodes: Node[] = [];
  let links: Link[] = [];
  let shape = "";
  // 지금 별들의 자리를 이 화면에 맞춰 정했는지
  let framed = false;

  // 별자리를 화면 높이의 top~bottom 에 놓습니다(eyeY 는 첫 화면 카메라의 높이)
  function placeStars(eyeY: number, top: number, bottom: number) {
    const tall = 2 * (HOME.far - SKY.z) * tan();
    const half = Math.min(
      ((bottom - top) * tall) / 2,
      ((nodes.length - 1) * GAP_Y) / 2,
    );
    const middle = eyeY - ((top + bottom) / 2 - 0.5) * tall;
    // 넓은 화면에서는 옆으로 더 펼칩니다
    const wide = SKY.w * MathUtils.clamp(camera.aspect / 0.5, 1, 1.7);
    layout(nodes.map((n) => n.id)).forEach((spot, i) =>
      nodes[i].place.set(spot.x * wide, middle + spot.y * half, SKY.z),
    );
  }

  // 자리를 정한 별들을 가까운 것끼리 잇습니다
  function joinStars() {
    for (const { mesh } of links) {
      scene.remove(mesh);
      mesh.material.dispose();
    }
    const join = (a: Node, b: Node, kin: boolean) => {
      const mesh = new Mesh(
        thread,
        new MeshBasicMaterial({
          color: kin ? "#7ff0da" : "#ffd48a",
          transparent: true,
        }),
      );
      scene.add(mesh);
      return { mesh, a, b, shown: 0, kin };
    };
    const same = nodes.filter((n) => view.kin?.includes(n.id));
    links = [
      ...joints(nodes.map((n) => n.place)).map(([a, b]) =>
        join(nodes[a], nodes[b], false),
      ),
      ...same.slice(1).map((n, i) => join(same[i], n, true)),
    ];
  }

  function setStars(stars: SpaceStar[]) {
    const next = stars.map((s) => s.id).join();
    if (next !== shape) {
      shape = next;
      for (const node of nodes) {
        scene.remove(node.group);
        node.label.remove();
        node.star.material.dispose();
        node.halo.material.dispose();
      }
      nodes = stars.map(({ id, light }) => {
        const group = new Group();
        const star = new Mesh(
          body,
          new MeshStandardMaterial({ roughness: 0.4 }),
        );
        const halo = glow("#ffffff", 1.1);
        group.add(star, halo);
        scene.add(group);
        const label = document.createElement("span");
        labels.append(label);
        return {
          id,
          group,
          star,
          halo,
          label,
          place: new Vector3(),
          light,
          goal: light,
          flash: 0,
          size: 1,
        };
      });
      framed = false;
    }
    stars.forEach(({ light, label }, i) => {
      const node = nodes[i];
      if (light === 1 && node.goal < 1) node.flash = 1;
      node.goal = light;
      node.label.textContent = label ?? "";
    });
  }

  // ---- 먼 하늘의 별자리들. 가운데에서 바깥으로 돌아 나가며 하나씩 놓습니다
  const past = new Group();
  scene.add(past);
  let pastShape: SpaceStar[][] | undefined;
  let pastPoints: ReturnType<typeof starPoints> | null = null;

  function setPast(groups: SpaceStar[][]) {
    if (groups === pastShape) return;
    pastShape = groups;
    for (const old of past.children as LineSegments[]) {
      old.geometry.dispose();
      (old.material as LineBasicMaterial).dispose();
    }
    past.clear();
    pastPoints = null;
    const count = groups.reduce((n, g) => n + g.length, 0);
    if (!count) return;
    const dots = {
      positions: new Float32Array(count * 3),
      size: new Float32Array(count),
      warm: new Float32Array(count).fill(0.8),
      light: new Float32Array(count),
    };
    const lines: number[] = [];
    let n = 0;
    groups.forEach((group, i) => {
      // 해바라기 씨처럼 고르게 퍼지는 자리
      const turn = i * 2.39996 + 0.9;
      const far = 3.4 * Math.sqrt(i + 1.6);
      const cx = Math.cos(turn) * far * 1.15;
      const cy = Math.sin(turn) * far + 9;
      const spots = layout(group.map((s) => s.id)).map((s) => ({
        x: cx + s.x * FAR_SIZE,
        y: cy + s.y * FAR_SIZE,
      }));
      group.forEach(({ light }, k) => {
        dots.positions.set([spots[k].x, spots[k].y, FAR_Z], n * 3);
        dots.size[n] = light === 1 ? 5 : 4;
        dots.light[n++] = light === 1 ? 0.8 : 0.3;
      });
      for (const [a, b] of joints(spots))
        lines.push(
          spots[a].x,
          spots[a].y,
          FAR_Z,
          spots[b].x,
          spots[b].y,
          FAR_Z,
        );
    });
    pastPoints = starPoints(dots);
    const thread = new BufferGeometry();
    thread.setAttribute(
      "position",
      new BufferAttribute(new Float32Array(lines), 3),
    );
    past.add(
      pastPoints,
      new LineSegments(
        thread,
        new LineBasicMaterial({
          color: "#b9a477",
          transparent: true,
          opacity: 0.16,
        }),
      ),
    );
  }

  // ---- 카메라와 달토끼가 갈 곳
  let view: SpaceView = { stage: "away" };
  const goal = { eye: new Vector3(), hero: new Vector3(), size: HOME.size };
  const now = {
    eye: new Vector3(),
    hero: new Vector3(),
    size: HOME.size,
    turn: -0.28,
  };
  const spot = new Vector3();
  // 앞 문제의 별에서 지금 묻는 별로 건너가는 중(time 은 떠난 뒤로 지난 시간)
  type Trip = {
    from: Node;
    to: Node;
    eye: Vector3;
    start: Vector3;
    time: number;
  };
  let trip: Trip | null = null;
  let width = 1;
  let height = 1;

  const tan = () => Math.tan(MathUtils.degToRad(camera.fov / 2));

  // 첫 화면: 달토끼는 빈자리 맨 아래에 서고, 별자리는 그 귀 위에서 빈자리 맨 위까지
  function aimHome([top, bottom]: [number, number]) {
    const tall = 2 * HOME.far * tan();
    const floor = bottom - 0.03;
    goal.size = Math.min(HOME.size, ((floor - top) * tall * HOME.share) / TALL);
    goal.hero.set(0, HOME.ground + FEET * goal.size, 0);
    goal.eye.set(0, HOME.ground + (floor - 0.5) * tall, HOME.far);
    const ears = floor - (goal.size * TALL) / tall;
    placeStars(goal.eye.y, top + 0.03, ears - 0.035);
  }

  function aim() {
    const { stage, zone } = view;
    const home = stage === "home" || stage === "finish";
    if (home || !framed) aimHome((home && zone) || ZONE);
    if (!framed) {
      framed = true;
      joinStars();
      for (const { group, place } of nodes) group.position.copy(place);
    }
    // 고개를 들어 별만 봅니다
    if (stage === "away") goal.eye.set(0, 15, HOME.far);
    const asked = nodes.filter((n) => view.focus?.includes(n.id));
    if (stage !== "ask" || !asked.length) return;

    const [low, high] = [asked[0].place.clone(), asked[0].place.clone()];
    for (const { place } of asked) {
      low.min(place);
      high.max(place);
    }
    const [top, bottom] = zone ?? ZONE;
    const middle = low.clone().lerp(high, 0.5);
    // 별 여럿(새 단어, 짝 맞추기)은 한가운데에 달토끼를 두고 둘러싼 별들이 보이게,
    // 별 하나는 그 오른쪽 아래의 달토끼까지 빈자리에 다 들어오게 물러납니다
    const many = asked.length > 1;
    const tall = many ? high.y - low.y + 0.6 : NEAR_BOX.height;
    const wide = many ? high.x - low.x + 0.8 : NEAR_BOX.width;
    const far = MathUtils.clamp(
      Math.max(
        tall / ((bottom - top) * 2 * tan()),
        wide / (2 * tan() * camera.aspect),
      ),
      3,
      11,
    );
    goal.size = NEAR.size;
    goal.hero.copy(middle).add(many ? v.set(0, -FEET, 0.5) : NEAR.offset);
    goal.eye.set(
      middle.x + (many ? 0 : 0.31),
      middle.y -
        (many ? 0 : 0.22) +
        ((top + bottom) / 2 - 0.5) * 2 * far * tan(),
      SKY.z + far,
    );
    if (trip) aimTrip(trip, bottom - top, (top + bottom) / 2 - 0.5);
  }

  // 떠난 별과 갈 별, 그 옆의 달토끼가 빈자리에 다 들어오는 카메라 자리
  function aimTrip({ from, to, eye }: Trip, share: number, shift: number) {
    const [a, b] = [from.place, to.place];
    const left = Math.min(a.x, b.x) - TRIP_ROOM.left;
    const right = Math.max(a.x, b.x) + TRIP_ROOM.right;
    const low = Math.min(a.y, b.y) - TRIP_ROOM.down;
    const high = Math.max(a.y, b.y) + TRIP_ROOM.up;
    const far = Math.min(
      TRIP_ROOM.far,
      Math.max(
        (high - low) / (share * 2 * tan()),
        (right - left) / (2 * tan() * camera.aspect),
      ),
    );
    eye.set(
      (left + right) / 2,
      (low + high) / 2 + shift * 2 * far * tan(),
      SKY.z + far,
    );
  }

  function resize() {
    width = host.clientWidth;
    height = host.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    specks.material.uniforms.r.value = ratio;
    if (pastPoints) pastPoints.material.uniforms.r.value = ratio;
    camera.aspect = width / height;
    camera.fov = MathUtils.radToDeg(
      2 * Math.atan(HALF * Math.max(1, NARROW / camera.aspect)),
    );
    camera.updateProjectionMatrix();
    framed = false;
    aim();
    wake();
  }

  // ---- 매 화면
  let clock = 0;
  let last = 0;
  let drawn = 0;
  let request = 0;
  let restless = 1;
  let hop = 0;
  const speed = new Vector3();

  function moveHero(dt: number) {
    const { stage, mood } = view;
    const flying = stage === "ask";
    const sad = mood === "wrong";
    const glad = mood === "right" || stage === "finish";
    // 기울기를 정할 빠르기. 건너갈 때는 출발과 도착에서 0 이고 가운데에서 가장 큽니다
    speed.copy(goal.hero).sub(now.hero);
    if (trip && trip.time < TRIP) {
      const gone = MathUtils.smoothstep(trip.time, FLY[0], FLY[1]);
      now.hero.lerpVectors(trip.start, goal.hero, gone);
      speed
        .copy(goal.hero)
        .sub(trip.start)
        .multiplyScalar(2 * gone * (1 - gone));
    } else now.hero.lerp(goal.hero, toward(dt, 3.2));
    now.size += (goal.size - now.size) * toward(dt, 3.2);
    const turn = stage === "home" ? -0.28 : stage === "finish" ? 0 : -0.42;
    now.turn += (turn - now.turn) * toward(dt, 3);
    hop += ((glad ? 1 : 0) - hop) * toward(dt, 5);

    const t = clock;
    const jump = Math.abs(Math.sin(t * 5)) * hop;
    hero.position.copy(now.hero);
    hero.position.y += flying
      ? 0.03 * Math.sin(t * 1.7) + 0.05 * jump
      : 0.35 * jump;
    hero.scale.setScalar(now.size);
    // 날아가는 쪽으로 몸을 기울입니다
    const lean = MathUtils.clamp(speed.x * 0.5, -0.7, 0.7);
    hero.rotation.set(
      flying ? 0.08 + MathUtils.clamp(speed.length() * 0.2, 0, 0.5) : 0,
      now.turn + 0.08 * Math.sin(t * 0.7),
      -lean + (flying ? 0.08 * Math.sin(t * 0.9) : 0),
    );
    const pull = toward(dt, 7);
    const ease = (from: number, to: number) => from + (to - from) * pull;
    hero.head.rotation.set(
      ease(hero.head.rotation.x, sad ? 0.32 : flying ? -0.2 : -0.05),
      0.1 * Math.sin(t * 0.6),
      ease(hero.head.rotation.z, sad ? -0.14 : 0.05 * Math.sin(t * 0.8)),
    );
    hero.ears.forEach((ear, i) => {
      const side = i ? 1 : -1;
      const droop = sad ? 1.15 : 0.16;
      ear.rotation.z = ease(ear.rotation.z, -side * droop);
    });
    const [lamp, other] = hero.arms;
    // 등을 든 손은 별 쪽으로 들고, 맞히면 번쩍 듭니다. 첫 화면에서는 다른 손을 흔듭니다
    lamp.rotation.z = ease(
      lamp.rotation.z,
      -(sad ? 0.3 : glad ? 2.5 : flying ? 1.75 : 0.75) - 0.08 * Math.sin(t * 3),
    );
    other.rotation.z = ease(
      other.rotation.z,
      sad ? 0.3 : glad ? 2.4 : flying ? 1.9 : 1.75 + 0.25 * Math.sin(t * 5),
    );
    hero.lamp.rotation.z = -lamp.rotation.z - hero.rotation.z;
    const blink = t % 3.7 < 0.13 ? 0.12 : sad ? 0.55 : 1;
    for (const eye of hero.eyes) eye.scale.y = blink;
    sun.target.position.copy(hero.position);
    sun.position.copy(hero.position).add(v.set(-5, 7.5, 7));
  }

  function lightStars(dt: number) {
    const asking = view.stage === "ask";
    const away = view.stage === "away";
    const moving = !!trip && trip.time < TRIP;
    const back = !!trip && trip.time < CLOSE;
    ripple.visible = false;
    trail.visible = asking && !!trip;
    if (trip) {
      const { from, to, time } = trip;
      const gone = MathUtils.smoothstep(time, FLY[0], FLY[1]);
      spot.copy(from.place).lerp(to.place, gone);
      stretch(trail, from.place, spot, STAR);
      // 가까이서도 멀리서도 같은 굵기로 보이게
      trail.scale.x = trail.scale.z = (now.eye.z - SKY.z) * 0.2;
      // 다 건너면 어디서 왔는지 보일 만큼만 남깁니다
      trail.material.opacity =
        1 - 0.7 * MathUtils.smoothstep(time, CLOSE, TRIP);
    }
    for (const node of nodes) {
      node.light += (node.goal - node.light) * toward(dt, 6);
      node.flash = Math.max(0, node.flash - dt * 1.3);
      const { light, flash, star, halo, group } = node;
      group.position.lerp(node.place, toward(dt, 4));
      const asked = asking && view.focus?.includes(node.id);
      const phase = clock * 1.4 + node.place.x * 5;
      const faint = Math.min(1, light / DIM);
      const lit = Math.max(0, (light - DIM) / (1 - DIM));
      const { color, emissive } = star.material;
      color.copy(OFF[0]).lerp(FAINT[0], faint).lerp(LIT[0], lit);
      emissive.copy(OFF[1]).lerp(FAINT[1], faint).lerp(LIT[1], lit);
      halo.material.color.copy(HALO_OFF).lerp(HALO_LIT, faint);
      // 묻는 별은 켜질 때까지 숨을 쉬듯 커졌다 작아집니다
      const beckon = asked && light < 1 ? 0.5 + 0.5 * Math.sin(clock * 4) : 0;
      halo.material.opacity = Math.min(
        1,
        0.16 + 0.5 * light + 0.35 * beckon + 0.4 * flash,
      );
      // 문제를 낼 때 다른 별은 글을 가리지 않게 작게, 건너가는 동안은 어디인지 보이게 조금 크게
      const end = asked || (back && node === trip?.from);
      const size = !asking
        ? 1
        : end
        ? moving
          ? 1.7
          : 1.3
        : moving
        ? 0.8
        : 0.45;
      node.size += (size - node.size) * toward(dt, 5);
      star.scale.setScalar(STAR * node.size * (1 + 0.1 * beckon + 0.5 * flash));
      star.rotation.set(
        0.18 * Math.sin(phase * 0.8),
        0.5 * Math.sin(phase) + Math.PI * 2 * flash ** 2,
        0.1 * Math.sin(phase * 0.6),
      );
      halo.scale.setScalar(
        STAR * (asking && !asked ? 4 : 7) * (1 + 1.4 * flash ** 2),
      );
      if (flash > 0 && asked) {
        ripple.visible = true;
        ripple.position.copy(group.position);
        ripple.scale.setScalar(0.08 + 0.75 * (1 - flash ** 2));
        ripple.material.opacity = 0.7 * flash;
      }
    }
    for (const link of links) {
      const on = Math.min(link.a.light, link.b.light);
      const show = link.kin ? 0.9 : on > 0.95 ? 0.75 : on > 0.2 ? 0.2 : 0.1;
      link.shown += (show - link.shown) * toward(dt, 3);
      const { mesh } = link;
      const [a, b] = [link.a.group.position, link.b.group.position];
      mesh.material.opacity = away ? 0 : link.shown;
      stretch(mesh, a, b, STAR * 3);
      // 가까이서는 가늘게
      mesh.scale.x = mesh.scale.z = asking && !moving ? 0.5 : 1;
    }
  }

  // 별 이름은 첫 화면과 판 끝에서만, 별의 안쪽 옆에 보입니다
  function placeLabels() {
    const show = view.stage === "home" || view.stage === "finish";
    labels.style.opacity = show ? "1" : "0";
    if (!show) return;
    for (const { label, group, goal } of nodes) {
      spot.copy(group.position).project(camera);
      const x = ((spot.x + 1) / 2) * width;
      const y = ((1 - spot.y) / 2) * height;
      label.className = goal === 1 ? "on" : "";
      label.style.transform = `translate(${x}px,${y}px) translate(${
        group.position.x > 0 ? "calc(-100% - 1.1em)" : "1.1em"
      },-50%)`;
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

    if (trip) trip.time += dt;
    const back = !!trip && trip.time < CLOSE;
    now.eye.lerp(back ? trip!.eye : goal.eye, toward(dt, back ? 5 : 3.5));
    camera.position.copy(now.eye);
    moveHero(dt);
    lightStars(dt);
    // 무늬가 한 점으로 모이는 양 극이 화면 밖(달의 왼쪽·오른쪽 끝)에 오게 축을 눕힙니다
    moon.ball.rotation.set(0, 0, Math.PI / 2);
    moon.ball.rotateY(1.3 + clock * 0.02);
    amber.ball.rotation.y = clock * 0.05;
    const home = now.eye.z > 11;
    amber.visible = mint.visible = home;
    past.visible = view.stage !== "ask";
    // 하늘은 아주 멀어서 카메라를 따라옵니다. 고개를 드는 만큼만 천천히 흐릅니다
    sky.position.copy(camera.position);
    sky.rotation.x = -now.eye.y * 0.02;
    specks.material.uniforms.t.value = clock;
    if (pastPoints) {
      pastPoints.material.uniforms.t.value = clock;
      pastPoints.material.uniforms.r.value = ratio;
    }
    renderer.render(scene, camera);
    placeLabels();
    host.dataset.ready = "true";
    onDrawn();

    restless = Math.max(
      now.eye.distanceTo(goal.eye),
      now.hero.distanceTo(goal.hero),
      ...nodes.map((n) => n.flash),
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

  // 별 하나를 묻다가 다른 별 하나로 넘어가면 건너가는 모습을 보여 줍니다
  const askedOne = ({ stage, focus }: SpaceView) =>
    stage === "ask" && focus?.length === 1 ? focus[0] : null;

  return {
    show(next: SpaceView) {
      if (next.kin !== view.kin) framed = false;
      const [left, asked] = [askedOne(view), askedOne(next)];
      view = next;
      if (next.stars) setStars(next.stars);
      if (next.past) setPast(next.past);
      if (left !== asked) {
        const from = nodes.find((n) => n.id === left);
        const to = nodes.find((n) => n.id === asked);
        trip =
          from && to
            ? {
                from,
                to,
                eye: new Vector3(),
                start: now.hero.clone(),
                time: 0,
              }
            : null;
      }
      aim();
      // 처음에는 날아오지 않고 그 자리에서 시작합니다
      if (first) {
        first = false;
        now.eye.copy(goal.eye);
        now.hero.copy(goal.hero);
        now.size = goal.size;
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
