import {
  Color,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
  Vector4,
} from "three";

import { hash } from "@/game/models";

// 구름 바다. 둥근 구름 덩이를 촘촘히 깔고, 밑에 무엇이 지나가면 부풀고 빛이 비칩니다.
// 물결은 그래픽 장치에서 셈하고(vertexShader), 찌가 뜰 높이만 같은 식으로 여기서 셉니다(heightAt)

export const SHADES = 5;
const RINGS = 6;
// 물결 하나가 퍼지는 시간(초)
const RING_TIME = 1.6;
// 가장 가까운 줄과 가장 먼 줄(z)
const [NEAR, FAR] = [11, -19];

const WAVE = `
uniform float t;
uniform vec4 shades[${SHADES}];
uniform vec3 rings[${RINGS}];
varying float top;
float wave(vec2 p){
  float y=.1*sin(p.x*1.9+.7*p.y+t*.5)+.09*sin(p.y*1.7-t*.4-p.x*1.1);
  for(int i=0;i<${SHADES};i++){vec4 s=shades[i];vec2 d=p-s.xy;y+=s.z*.34*s.w*exp(-dot(d,d)/(.34*s.w*s.w));}
  for(int i=0;i<${RINGS};i++){vec3 r=rings[i];float d=distance(p,r.xy)-r.z*2.6;y+=.2*exp(-d*d/.09)*max(0.,1.-r.z/${RING_TIME});}
  return y;
}`;

export function cloudSea(aspect: number) {
  const puffs: { at: Vector3; size: number; tone: number }[] = [];
  // 화면이 넓을수록 옆으로 더 깝니다
  const side = Math.max(2.6, 5 * aspect);
  for (let z = NEAR, row = 0; z > FAR; row++) {
    const s = 0.27 + Math.max(0, 3 - z) * 0.034;
    const half = side + Math.max(0, 6.4 - z) * 0.42 * Math.max(1, aspect * 1.6);
    for (let x = -half + (row % 2) * s * 0.6; x < half; x += s * 1.2) {
      const k = puffs.length;
      const size = s * (0.72 + 0.75 * hash(k, 3, 1) ** 2);
      puffs.push({
        at: new Vector3(
          x + (hash(k, 1, 1) - 0.5) * s * 0.9,
          (hash(k, 6, 1) - 0.4) * s * 0.55 - size * 0.8,
          z + (hash(k, 2, 1) - 0.5) * s * 0.9,
        ),
        size,
        tone: hash(k, 5, 1),
      });
    }
    z -= s * 0.95;
  }

  const uniforms = {
    t: { value: 0 },
    // x, z, 밝기(0~1), 폭
    shades: {
      value: Array.from({ length: SHADES }, () => new Vector4(0, 0, 0, 1)),
    },
    // x, z, 지난 시간
    rings: {
      value: Array.from({ length: RINGS }, () => new Vector3(0, 0, RING_TIME)),
    },
  };
  const fluff = new MeshStandardMaterial({
    roughness: 1,
    envMapIntensity: 0.8,
  });
  fluff.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${WAVE}`)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vec2 at=instanceMatrix[3].xz;
float phase=at.x*7.+at.y*13.;
transformed.y+=(wave(at)+.03*sin(t*.9+phase))/instanceMatrix[1][1];
transformed.x+=.04*sin(t*.5+phase)/instanceMatrix[0][0];
top=smoothstep(-.34,.36,(instanceMatrix*vec4(transformed,1.)).y);
float warm=0.;
for(int i=0;i<${SHADES};i++){vec4 s=shades[i];vec2 d=at-s.xy;warm+=s.z*exp(-dot(d,d)/(.42*s.w*s.w));}
vColor.rgb=mix(vColor.rgb,vec3(1.,.57,.147),clamp(warm*.75,0.,.8));`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float top;")
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\ndiffuseColor.rgb*=mix(vec3(.20,.24,.42),vec3(1.75,1.7,1.62),top);",
      )
      .replace(
        "#include <opaque_fragment>",
        "float edge=pow(1.-max(0.,dot(normalize(vViewPosition),normal)),2.2);outgoingLight=mix(outgoingLight,outgoingLight*1.15+vec3(.10,.13,.25)*top,edge);\n#include <opaque_fragment>",
      );
  };
  // 아래쪽은 앞줄에 가려 안 보이므로 윗부분만 만듭니다
  const mesh = new InstancedMesh(
    new SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.64),
    fluff,
    puffs.length,
  );
  const [low, high, matrix] = [
    new Color("#3c4c86"),
    new Color("#66739f"),
    new Matrix4(),
  ];
  puffs.forEach(({ at, size, tone }, i) => {
    matrix.makeScale(size, size * 0.92, size).setPosition(at);
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, new Color().copy(low).lerp(high, tone));
  });
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;

  const { t, shades, rings } = uniforms;
  return {
    mesh,
    shades: shades.value,
    ring(x: number, z: number) {
      // 가장 오래된 것을 다시 씁니다
      rings.value.reduce((a, b) => (b.z > a.z ? b : a)).set(x, z, 0);
    },
    move(dt: number) {
      t.value += dt;
      for (const ring of rings.value) ring.z = Math.min(RING_TIME, ring.z + dt);
    },
    heightAt(x: number, z: number) {
      let y =
        0.1 * Math.sin(x * 1.9 + 0.7 * z + t.value * 0.5) +
        0.09 * Math.sin(z * 1.7 - t.value * 0.4 - x * 1.1);
      for (const s of shades.value)
        y +=
          s.z *
          0.34 *
          s.w *
          Math.exp(-((x - s.x) ** 2 + (z - s.y) ** 2) / (0.34 * s.w ** 2));
      for (const r of rings.value) {
        const d = Math.hypot(x - r.x, z - r.y) - r.z * 2.6;
        y += 0.2 * Math.exp(-(d * d) / 0.09) * Math.max(0, 1 - r.z / RING_TIME);
      }
      return y;
    },
    dispose() {
      mesh.geometry.dispose();
      fluff.dispose();
      mesh.dispose();
    },
  };
}
export type Sea = ReturnType<typeof cloudSea>;
