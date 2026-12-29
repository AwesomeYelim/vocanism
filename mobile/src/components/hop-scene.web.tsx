import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  Component,
  memo,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
} from "react";
import {
  type BufferGeometry,
  type Group,
  type Mesh,
  type MeshLambertMaterial,
} from "three";

import { colors } from "@/components/theme";
import { type HopMove, type HopSceneProps, PAD_COLORS } from "@/game/hop";
import {
  bushGeometry,
  createVocano,
  palmGeometry,
  type VocanoItem,
} from "@/game/models";

// 줄 간격: 풀밭 한 칸 + 강 한 칸. 앞으로 갈수록 z 가 줄어듭니다
const LANE = 2;
const HOP_S = 0.22;
const SINK_S = 0.45;
const VOCANO_SCALE = 0.6;
const grassZ = (lane: number) => -lane * LANE;
const waterZ = (lane: number) => -lane * LANE - 1;
const padX = (pad: number, count: number) => (pad - (count - 1) / 2) * 1.5;

type Vec = [number, number, number];
// 캐릭터가 차례로 하는 동작. arc 는 뛰는 높이
type Step = { dur: number; to: Vec; arc?: number; then?: () => void };
// 발판이 읽는 상태: 가라앉은 발판과 정답 발판
type Marks = { lane: number; sunk: number; good: number };
// 물 튀김: 시작한 때(초)와 자리
type Splash = { at: number; x: number; z: number };

// 보카노. 분화구의 불씨가 통통 튀고, 뛰는 동안에는 더 크게 튑니다
function Vocano({
  item,
  moving,
}: {
  item: VocanoItem;
  moving: React.RefObject<boolean>;
}) {
  const model = useMemo(() => createVocano({ item }), [item]);
  const sparks = useMemo(
    () =>
      model.children
        .filter((part) => part.name === "spark")
        .map((part) => ({ part, y: part.position.y })),
    [model],
  );
  useFrame(({ clock }) => {
    const [speed, height] = moving.current ? [14, 0.35] : [3.5, 0.12];
    sparks.forEach(({ part, y }, i) => {
      const beat = Math.abs(Math.sin(clock.elapsedTime * speed + i * 2));
      part.position.y = y + beat * height;
    });
  });
  return <primitive object={model} scale={VOCANO_SCALE} />;
}

function Pad({
  lane,
  pad,
  count,
  marks,
  onPick,
}: {
  lane: number;
  pad: number;
  count: number;
  marks: React.RefObject<Marks>;
  onPick: (lane: number, pad: number) => void;
}) {
  const mesh = useRef<Mesh>(null);
  const bridge = count === 1;
  const base = bridge ? "#f0cf9b" : PAD_COLORS[pad];
  useFrame(({ clock }, dt) => {
    const m = mesh.current;
    if (!m) return;
    const mine = marks.current.lane === lane;
    // 발판은 물 위에서 살짝 흔들리고, 틀린 발판은 가라앉습니다
    const bob = bridge
      ? 0
      : Math.sin(clock.elapsedTime * 2 + lane + pad) * 0.03;
    const y = mine && marks.current.sunk === pad ? -1.2 : 0.02 + bob;
    m.position.y += (y - m.position.y) * Math.min(1, dt * 8);
    const good = mine && marks.current.good === pad;
    (m.material as MeshLambertMaterial).color.set(good ? "#3fa77c" : base);
  });
  return (
    <mesh
      ref={mesh}
      position={[padX(pad, count), 0.02, waterZ(lane)]}
      onClick={() => onPick(lane, pad)}
    >
      {bridge ? (
        <boxGeometry args={[1.7, 0.16, 1.2]} />
      ) : (
        <cylinderGeometry args={[0.6, 0.6, 0.24, 28]} />
      )}
      <meshLambertMaterial color={base} />
      {bridge ? (
        // 레슨 길의 다리처럼 양쪽에 갈색 난간
        [-0.85, 0.85].map((x) => (
          <mesh key={x} position={[x, 0.1, 0]}>
            <boxGeometry args={[0.14, 0.3, 1.2]} />
            <meshLambertMaterial color="#a87b5d" />
          </mesh>
        ))
      ) : (
        // 단추처럼 보이게 윗면에 밝은 테
        <mesh position={[0, 0.125, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.4, 0.48, 28]} />
          <meshBasicMaterial color="#fff" transparent opacity={0.6} />
        </mesh>
      )}
    </mesh>
  );
}

// 줄 번호로 정해지는 꾸밈 자리(다시 그려도 같은 자리)
const pick = (lane: number, i: number, mod: number) =>
  (lane * 7 + i * 13 + 3) % mod;
const plantsOf = (lane: number) =>
  [-5.7, -4.5, -3.3, 3.3, 4.5, 5.7].filter((_, i) => pick(lane, i, 5) < 2);
const flowersOf = (lane: number) =>
  [-3.2, -2.3, -1.2, 1.3, 2.4, 3.3].filter((_, i) => pick(lane, i, 7) < 2);
const WATER = "#7fb0d6";
const FOAM = "#eef5fa";
const PETALS = [colors.cream, colors.accent, "#ffffff"];
// 길가의 야자나무와 덤불. 모든 줄이 같은 모양을 나눠 씁니다
type Plants = { palm: BufferGeometry; bush: BufferGeometry };

const Lane = memo(function Lane({
  lane,
  count,
  plants,
  marks,
  onPick,
}: {
  lane: number;
  count: number;
  plants: Plants;
  marks: React.RefObject<Marks>;
  onPick: (lane: number, pad: number) => void;
}) {
  return (
    <group>
      {/* 풀밭 앞뒤로 살짝 보이는 모래톱 */}
      <mesh position={[0, -0.3, grassZ(lane)]}>
        <boxGeometry args={[18, 0.5, 1.2]} />
        <meshLambertMaterial color={colors.sand} />
      </mesh>
      <mesh position={[0, -0.25, grassZ(lane)]}>
        <boxGeometry args={[18, 0.5, 1]} />
        <meshLambertMaterial color={colors.grass} />
      </mesh>
      {plantsOf(lane).map((x, i) => (
        <mesh
          key={x}
          position={[x, 0, grassZ(lane)]}
          rotation={[0, pick(lane, i, 6), 0]}
          geometry={pick(lane, i + 1, 2) ? plants.palm : plants.bush}
        >
          <meshLambertMaterial vertexColors />
        </mesh>
      ))}
      {flowersOf(lane).map((x, i) => (
        <mesh key={x} position={[x, 0.05, grassZ(lane) + 0.3]}>
          <sphereGeometry args={[0.08, 10, 8]} />
          <meshLambertMaterial color={PETALS[pick(lane, i, 3)]} />
        </mesh>
      ))}
      <mesh position={[0, -0.32, waterZ(lane)]}>
        <boxGeometry args={[18, 0.5, 1]} />
        <meshLambertMaterial color={WATER} />
      </mesh>
      {/* 위쪽 물가에 흰 물결 */}
      <mesh position={[0, -0.06, waterZ(lane) - 0.34]}>
        <boxGeometry args={[18, 0.04, 0.1]} />
        <meshBasicMaterial color={FOAM} />
      </mesh>
      {Array.from({ length: count }, (_, pad) => (
        <Pad
          key={`${count}:${pad}`}
          lane={lane}
          pad={pad}
          count={count}
          marks={marks}
          onPick={onPick}
        />
      ))}
    </group>
  );
});

// 출발하는 바닷가: 풀밭 → 모래사장 → 바다
const Beach = memo(function Beach({ plants }: { plants: Plants }) {
  return (
    <group>
      {(
        [
          [colors.grass, -0.25, 1.3, 1.6],
          [colors.sand, -0.3, 1.9, 2.8],
          [WATER, -0.32, 9.3, 12],
        ] as const
      ).map(([color, y, z, depth]) => (
        <mesh key={color} position={[0, y, z]}>
          <boxGeometry args={[18, 0.5, depth]} />
          <meshLambertMaterial color={color} />
        </mesh>
      ))}
      <mesh position={[0, -0.06, 3.5]}>
        <boxGeometry args={[18, 0.04, 0.12]} />
        <meshBasicMaterial color={FOAM} />
      </mesh>
      {(
        [
          ["palm", -2.7, 1.5, 2.4],
          ["bush", 2.5, 1.2, 0],
          ["palm", 3.4, 1.9, 0.6],
        ] as const
      ).map(([kind, x, z, turn]) => (
        <mesh
          key={x}
          position={[x, 0, z]}
          rotation={[0, turn, 0]}
          geometry={plants[kind]}
        >
          <meshLambertMaterial vertexColors />
        </mesh>
      ))}
    </group>
  );
});

// 물에 빠질 때 튀는 물방울
const DROPS = [0, 1, 2, 3, 4, 5, 6, 7];
function SplashDrops({ splash }: { splash: React.RefObject<Splash | null> }) {
  const group = useRef<Group>(null);
  useFrame(({ clock }) => {
    const g = group.current;
    const s = splash.current;
    if (!g) return;
    const t = s ? clock.elapsedTime - s.at : 1;
    g.visible = !!s && t < 0.6;
    if (!s || !g.visible) return;
    g.position.set(s.x, 0, s.z);
    g.children.forEach((drop, i) => {
      const a = (i / DROPS.length) * Math.PI * 2;
      drop.position.set(
        Math.cos(a) * t * 1.6,
        t * 3.2 - t * t * 7,
        Math.sin(a) * t * 1.6,
      );
    });
  });
  return (
    <group ref={group} visible={false}>
      {DROPS.map((i) => (
        <mesh key={i}>
          <sphereGeometry args={[0.08, 10, 8]} />
          <meshLambertMaterial color={FOAM} />
        </mesh>
      ))}
    </group>
  );
}

function World({
  item,
  lane,
  padCounts,
  move,
  onArrive,
  onPickPad,
}: HopSceneProps) {
  const plants = useMemo<Plants>(
    () => ({ palm: palmGeometry(), bush: bushGeometry() }),
    [],
  );
  const body = useRef<Group>(null);
  const shadow = useRef<Mesh>(null);
  const steps = useRef<Step[]>([]);
  const from = useRef<Vec>([0, 0, grassZ(lane)]);
  const t = useRef(0);
  const moving = useRef(false);
  const marks = useRef<Marks>({ lane: -1, sunk: -1, good: -1 });
  const splash = useRef<Splash | null>(null);
  const laneNow = useRef(lane);
  laneNow.current = lane;
  const arrive = useRef(onArrive);
  arrive.current = onArrive;
  const pickPad = useRef(onPickPad);
  pickPad.current = onPickPad;
  const { camera, size, clock } = useThree();

  // 화면 폭에 발판 네 개가 다 들어오게 맞춥니다. 가로로 넓은 화면에서는 높이에 맞춰 앞뒤 줄이 보이게 합니다
  useEffect(() => {
    camera.zoom = Math.min(size.width / 7.6, size.height / 11);
    camera.updateProjectionMatrix();
  }, [camera, size]);

  const lastMove = useRef<HopMove | null>(null);
  useEffect(() => {
    if (!move || move === lastMove.current) return;
    lastMove.current = move;
    const count = padCounts[lane] ?? PAD_COLORS.length;
    const onPad: Vec = [padX(move.pad, count), 0.12, waterZ(lane)];
    steps.current = move.correct
      ? [
          {
            dur: HOP_S,
            to: onPad,
            arc: 0.7,
            then: () =>
              (marks.current = { lane, sunk: -1, good: move.answerPad }),
          },
          {
            dur: HOP_S,
            to: [0, 0, grassZ(lane + 1)],
            arc: 0.7,
            then: () => arrive.current(),
          },
        ]
      : [
          {
            dur: HOP_S,
            to: onPad,
            arc: 0.7,
            then: () => {
              marks.current = { lane, sunk: move.pad, good: move.answerPad };
              splash.current = {
                at: clock.elapsedTime + 0.15,
                x: onPad[0],
                z: onPad[2],
              };
            },
          },
          // 물에 빠진 채로 둡니다. 다음 문제로 넘어가면(lane 이 바뀌면) 다음 풀밭에 다시 나옵니다
          { dur: SINK_S, to: [onPad[0], -1.8, onPad[2]] },
        ];
    t.current = 0;
  }, [move, lane, padCounts, clock]);

  // 틀린 뒤 다음 문제로 넘어왔으면 그 줄 풀밭 위에서 떨어져 내립니다
  useEffect(() => {
    const z = grassZ(lane);
    if (from.current[2] === z) return;
    steps.current = [
      { dur: 0, to: [0, 3, z] },
      { dur: 0.3, to: [0, 0, z] },
    ];
    t.current = 0;
  }, [lane]);

  useFrame((_, dt) => {
    const b = body.current;
    if (!b) return;
    const step = steps.current[0];
    moving.current = !!step;
    let face = 0;
    if (step) {
      t.current += dt;
      const k = step.dur ? Math.min(1, t.current / step.dur) : 1;
      const [fx, fy, fz] = from.current;
      const [tx, ty, tz] = step.to;
      const air = Math.sin(Math.PI * k);
      b.position.set(
        fx + (tx - fx) * k,
        fy + (ty - fy) * k + (step.arc ?? 0) * air,
        fz + (tz - fz) * k,
      );
      // 뛰는 동안 위로 늘어났다가 내려앉습니다
      b.scale.set(1 - 0.12 * air, 1 + 0.22 * air, 1 - 0.12 * air);
      // 가는 쪽을 봅니다(보카노는 +z 를 봄)
      if (step.arc) face = Math.atan2(tx - fx, tz - fz);
      if (k >= 1) {
        from.current = step.to;
        t.current = 0;
        steps.current.shift();
        step.then?.();
      }
    } else {
      // 서 있을 때는 화면 쪽을 보고 숨 쉬듯 살짝 움직입니다
      const breathe = Math.sin(performance.now() / 300) * 0.03;
      b.scale.set(1, 1 + breathe, 1);
      face = 0.5;
    }
    let turn = face - b.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    b.rotation.y += turn * Math.min(1, dt * 14);
    // 바닥 그림자는 높이 뛸수록 작아지고, 물에 빠지면 사라집니다
    const s = shadow.current;
    if (s) {
      s.position.set(b.position.x, 0.02, b.position.z);
      s.visible = b.position.y > -0.2;
      s.scale.setScalar(Math.max(0.4, 1 - b.position.y * 0.5));
    }
    // 카메라는 캐릭터가 선 줄을 부드럽게 따라갑니다(방향은 그대로, 위치만)
    const z = grassZ(laneNow.current) + 4.5;
    camera.position.z += (z - camera.position.z) * Math.min(1, dt * 4);
  });

  const onPick = useRef((l: number, pad: number) => {
    if (l === laneNow.current && !steps.current.length) pickPad.current(pad);
  }).current;

  const lanes = [];
  for (let l = Math.max(0, lane - 5); l <= lane + 10; l++) lanes.push(l);
  return (
    <>
      {/* 앞에서도 빛이 들어와 보카노의 얼굴이 밝습니다 */}
      <hemisphereLight args={["#ffffff", "#e9dccf", 2]} />
      <directionalLight position={[2, 6, 6]} intensity={1.4} />
      <Beach plants={plants} />
      {lanes.map((l) => (
        <Lane
          key={l}
          lane={l}
          count={padCounts[l] ?? PAD_COLORS.length}
          plants={plants}
          marks={marks}
          onPick={onPick}
        />
      ))}
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.56, 24]} />
        <meshBasicMaterial color={colors.text} transparent opacity={0.2} />
      </mesh>
      <group ref={body}>
        <Vocano item={item} moving={moving} />
      </group>
      <SplashDrops splash={splash} />
    </>
  );
}

// 장면 안의 오류(WebGL 을 못 씀)가 복습 화면 전체를 지우지 않게 여기서 멈추고 알립니다
class SceneBoundary extends Component<
  { onFail: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function HopScene(props: HopSceneProps) {
  return (
    <SceneBoundary onFail={props.onFail}>
      <Canvas
        orthographic
        // 색 보정을 끄면 발판·풀밭 색이 화면의 다른 색과 같게 선명하게 나옵니다
        flat
        camera={{ position: [1.8, 7, 3.2], near: -50, far: 100 }}
        onCreated={({ camera }) => camera.lookAt(0, 0, -2.8)}
        // 줄여 본 iPhone 에서는 앱을 키워 그리는데(public/index.html), 장면까지 키우면 누른 자리가 어긋나 발판이 눌리지 않습니다.
        // 키운 만큼 되돌려 장면은 화면 크기 그대로 그립니다
        style={{ background: WATER, zoom: "calc(1 / var(--fit, 1))" }}
      >
        <World {...props} />
      </Canvas>
    </SceneBoundary>
  );
}
