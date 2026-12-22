import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { memo, useEffect, useRef } from "react";
import type { Group, Mesh, MeshLambertMaterial } from "three";

import { type HopMove, type HopSceneProps, PAD_COLORS } from "@/game/hop";

// 줄 간격: 풀밭 한 칸 + 강 한 칸. 앞으로 갈수록 z 가 줄어듭니다
const LANE = 2;
const HOP_S = 0.2;
const SINK_S = 0.45;
const WAIT_S = 0.6;
const grassZ = (lane: number) => -lane * LANE;
const waterZ = (lane: number) => -lane * LANE - 1;
const padX = (pad: number, count: number) => (pad - (count - 1) / 2) * 1.5;

type Vec = [number, number, number];
// 캐릭터가 차례로 하는 동작. arc 는 뛰는 높이
type Step = { dur: number; to: Vec; arc?: number; then?: () => void };
// 발판이 읽는 상태: 가라앉은 발판과 정답 발판
type Marks = { lane: number; sunk: number; good: number };

function Fox({ group }: { group: React.RefObject<Group | null> }) {
  return (
    <group ref={group}>
      <mesh position={[0, 0.32, 0]}>
        <boxGeometry args={[0.46, 0.36, 0.62]} />
        <meshLambertMaterial color="#f97316" />
      </mesh>
      <mesh position={[0, 0.6, -0.3]}>
        <boxGeometry args={[0.42, 0.38, 0.38]} />
        <meshLambertMaterial color="#fb923c" />
      </mesh>
      <mesh position={[0, 0.52, -0.52]}>
        <boxGeometry args={[0.2, 0.16, 0.12]} />
        <meshLambertMaterial color="#fff7ed" />
      </mesh>
      {[-0.13, 0.13].map((x) => (
        <mesh key={x} position={[x, 0.86, -0.24]}>
          <boxGeometry args={[0.12, 0.16, 0.1]} />
          <meshLambertMaterial color="#7c2d12" />
        </mesh>
      ))}
      <mesh position={[0, 0.42, 0.42]}>
        <boxGeometry args={[0.18, 0.18, 0.3]} />
        <meshLambertMaterial color="#fff7ed" />
      </mesh>
      {[
        [-0.15, -0.2],
        [0.15, -0.2],
        [-0.15, 0.2],
        [0.15, 0.2],
      ].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, 0.08, z]}>
          <boxGeometry args={[0.12, 0.16, 0.12]} />
          <meshLambertMaterial color="#7c2d12" />
        </mesh>
      ))}
    </group>
  );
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
  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m) return;
    const mine = marks.current.lane === lane;
    const y = mine && marks.current.sunk === pad ? -1.2 : 0.05;
    m.position.y += (y - m.position.y) * Math.min(1, dt * 8);
    const good = mine && marks.current.good === pad;
    (m.material as MeshLambertMaterial).color.set(
      good ? "#22c55e" : PAD_COLORS[pad],
    );
  });
  return (
    <mesh
      ref={mesh}
      position={[padX(pad, count), 0.05, waterZ(lane)]}
      onClick={() => onPick(lane, pad)}
    >
      <boxGeometry args={[1.1, 0.2, 0.8]} />
      <meshLambertMaterial color={PAD_COLORS[pad]} />
    </mesh>
  );
}

// 줄 번호로 정해지는 나무 자리(다시 그려도 같은 자리)
const treesOf = (lane: number) =>
  [-5.5, -4.5, -3.8, 3.8, 4.5, 5.5].filter(
    (_, i) => (lane * 7 + i * 13) % 5 < 2,
  );

const Lane = memo(function Lane({
  lane,
  count,
  marks,
  onPick,
}: {
  lane: number;
  count: number;
  marks: React.RefObject<Marks>;
  onPick: (lane: number, pad: number) => void;
}) {
  return (
    <group>
      <mesh position={[0, -0.25, grassZ(lane)]}>
        <boxGeometry args={[16, 0.5, 1]} />
        <meshLambertMaterial color={lane % 2 ? "#86cf5f" : "#93d86c"} />
      </mesh>
      {treesOf(lane).map((x) => (
        <group key={x} position={[x, 0, grassZ(lane)]}>
          <mesh position={[0, 0.25, 0]}>
            <boxGeometry args={[0.25, 0.5, 0.25]} />
            <meshLambertMaterial color="#78350f" />
          </mesh>
          <mesh position={[0, 0.85, 0]}>
            <boxGeometry args={[0.7, 0.8, 0.7]} />
            <meshLambertMaterial color="#15803d" />
          </mesh>
        </group>
      ))}
      <mesh position={[0, -0.35, waterZ(lane)]}>
        <boxGeometry args={[16, 0.5, 1]} />
        <meshLambertMaterial color="#5bc0eb" />
      </mesh>
      {Array.from({ length: count }, (_, pad) => (
        <Pad
          key={pad}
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

function World({ lane, padCounts, move, onArrive, onPickPad }: HopSceneProps) {
  const fox = useRef<Group>(null);
  const steps = useRef<Step[]>([]);
  const from = useRef<Vec>([0, 0, grassZ(lane)]);
  const t = useRef(0);
  const marks = useRef<Marks>({ lane: -1, sunk: -1, good: -1 });
  const laneNow = useRef(lane);
  laneNow.current = lane;
  const arrive = useRef(onArrive);
  arrive.current = onArrive;
  const pick = useRef(onPickPad);
  pick.current = onPickPad;
  const { camera, size } = useThree();

  // 화면 폭에 발판 네 개가 다 들어오게 맞춥니다
  useEffect(() => {
    camera.zoom = Math.min(size.width / 7.6, size.height / 7);
    camera.updateProjectionMatrix();
  }, [camera, size]);

  const lastMove = useRef<HopMove | null>(null);
  useEffect(() => {
    if (!move || move === lastMove.current) return;
    lastMove.current = move;
    const count = padCounts[lane] ?? PAD_COLORS.length;
    const onPad: Vec = [padX(move.pad, count), 0.15, waterZ(lane)];
    const next: Vec = [0, 0, grassZ(lane + 1)];
    const done = () => arrive.current();
    steps.current = move.correct
      ? [
          {
            dur: HOP_S,
            to: onPad,
            arc: 0.7,
            then: () =>
              (marks.current = { lane, sunk: -1, good: move.answerPad }),
          },
          { dur: HOP_S, to: next, arc: 0.7, then: done },
        ]
      : [
          {
            dur: HOP_S,
            to: onPad,
            arc: 0.7,
            then: () =>
              (marks.current = {
                lane,
                sunk: move.pad,
                good: move.answerPad,
              }),
          },
          // 물에 빠졌다가, 정답 발판을 볼 시간을 두고, 다음 풀밭 위에서 떨어져 내립니다
          { dur: SINK_S, to: [onPad[0], -1.6, onPad[2]] },
          { dur: WAIT_S, to: [onPad[0], -1.6, onPad[2]] },
          { dur: 0, to: [0, 3, next[2]] },
          { dur: 0.3, to: next, then: done },
        ];
    t.current = 0;
  }, [move, lane, padCounts]);

  useFrame((_, dt) => {
    const f = fox.current;
    if (!f) return;
    const step = steps.current[0];
    if (step) {
      t.current += dt;
      const k = step.dur ? Math.min(1, t.current / step.dur) : 1;
      const [fx, fy, fz] = from.current;
      const [tx, ty, tz] = step.to;
      const air = Math.sin(Math.PI * k);
      f.position.set(
        fx + (tx - fx) * k,
        fy + (ty - fy) * k + (step.arc ?? 0) * air,
        fz + (tz - fz) * k,
      );
      // 뛰는 동안 위로 늘어났다가 내려앉습니다
      f.scale.set(1 - 0.12 * air, 1 + 0.25 * air, 1 - 0.12 * air);
      if (k >= 1) {
        from.current = step.to;
        t.current = 0;
        steps.current.shift();
        step.then?.();
      }
    } else {
      // 서 있을 때는 숨 쉬듯 살짝 움직입니다
      const breathe = Math.sin(performance.now() / 300) * 0.03;
      f.scale.set(1, 1 + breathe, 1);
    }
    // 카메라는 캐릭터가 선 줄을 부드럽게 따라갑니다(방향은 그대로, 위치만)
    const z = grassZ(laneNow.current) - 1.6;
    camera.position.z += (z + 6 - camera.position.z) * Math.min(1, dt * 4);
  });

  const onPick = useRef((l: number, pad: number) => {
    if (l === laneNow.current && !steps.current.length) pick.current(pad);
  }).current;

  const lanes = [];
  for (let l = Math.max(0, lane - 3); l <= lane + 7; l++) lanes.push(l);
  return (
    <>
      <ambientLight intensity={1.6} />
      <directionalLight position={[4, 8, 3]} intensity={1.4} />
      {/* 출발 줄 뒤쪽 풀밭 */}
      <mesh position={[0, -0.25, 2.5]}>
        <boxGeometry args={[16, 0.5, 4]} />
        <meshLambertMaterial color="#86cf5f" />
      </mesh>
      {lanes.map((l) => (
        <Lane
          key={l}
          lane={l}
          count={padCounts[l] ?? PAD_COLORS.length}
          marks={marks}
          onPick={onPick}
        />
      ))}
      <Fox group={fox} />
    </>
  );
}

export function HopScene(props: HopSceneProps) {
  return (
    <Canvas
      orthographic
      camera={{ position: [1.8, 7, 4.4], near: -50, far: 100 }}
      onCreated={({ camera }) => camera.lookAt(0, 0, -1.6)}
      style={{ background: "#bfe9ff" }}
    >
      <World {...props} />
    </Canvas>
  );
}
