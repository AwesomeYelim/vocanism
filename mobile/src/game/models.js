// 앱의 3D 모양: 달토끼, 행성, 별빛, 밤하늘. 모두 직접 만든 모양입니다.
// 우주 장면(game/space-world.ts)과 그림 뽑기(art/index.html)가 같이 씁니다. 타입은 models.d.ts
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const SIDES = [-1, 1];

// 0~1 사이의, 늘 같은 어림수
export const hash = (x, y, s) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

// ---- 별빛

let dot;
const dotTexture = () => {
  if (dot) return dot;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const light = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [stop, alpha] of [
    [0, 1],
    [0.08, 0.95],
    [0.18, 0.34],
    [0.5, 0.07],
    [1, 0],
  ])
    light.addColorStop(stop, `rgba(255,255,255,${alpha})`);
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 128, 128);
  return (dot = new THREE.CanvasTexture(canvas));
};

// 번지는 빛
export function glow(color, size, opacity = 1) {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: dotTexture(),
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  sprite.scale.setScalar(size);
  return sprite;
}

// 통통한 네 갈래 별(반지름 1). 로고의 i 위에 있는 별과 같은 모양입니다
export function starShape() {
  const RINGS = 8;
  const TURN = 64;
  const POINT = 0.66;
  const at = [];
  const index = [];
  for (const side of [1, -1]) {
    const base = at.length / 3;
    for (let i = 0; i <= RINGS; i++)
      for (let j = 0; j < TURN; j++) {
        const a = (j / TURN) * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const reach =
          (Math.abs(c) ** POINT + Math.abs(s) ** POINT) ** (-1 / POINT);
        // 뾰족한 끝을 조금 둥글립니다
        const r = (reach / (1 + 0.14 * reach ** 10)) * (i / RINGS);
        const rise = Math.sqrt(1 - (i / RINGS) ** 2);
        at.push(c * r, s * r, side * 0.36 * rise);
        if (i === RINGS) continue;
        const [p, q] = [
          base + i * TURN + j,
          base + i * TURN + ((j + 1) % TURN),
        ];
        if (side > 0) index.push(p, p + TURN, q, q, p + TURN, q + TURN);
        else index.push(p, q, p + TURN, q, q + TURN, p + TURN);
      }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}

// ---- 행성

// 가장자리에서만 빛나는 껍질(대기)
const air = (color, strength) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      c: { value: new THREE.Color(color) },
      s: { value: strength },
    },
    vertexShader:
      "varying vec3 n,e;void main(){vec4 m=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-m.xyz);gl_Position=projectionMatrix*m;}",
    fragmentShader:
      "uniform vec3 c;uniform float s;varying vec3 n,e;void main(){float f=pow(1.-max(dot(n,e),0.),2.8);float l=smoothstep(-.4,.9,dot(n,normalize(vec3(-.5,.8,.5))));gl_FragColor=vec4(c*f*s*(.15+l),f);\n#include <colorspace_fragment>\n}",
  });

// 표면 그림(map)과 울퉁불퉁함(bump)을 입힌 행성. ball 을 돌리면 자전합니다
export function planet({ radius, map, bump, bumpScale = 2, rim, ring }) {
  const group = new THREE.Group();
  group.ball = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 64, 48),
    new THREE.MeshStandardMaterial({
      map,
      bumpMap: bump ?? null,
      bumpScale,
      roughness: 0.95,
    }),
  );
  group.ball.receiveShadow = true;
  group.add(
    group.ball,
    new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.02, 48, 32),
      air(rim, 0.8),
    ),
  );
  if (ring) group.add(planetRing(radius, ring));
  return group;
}

function planetRing(radius, color) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 4;
  const ctx = canvas.getContext("2d");
  for (let i = 0; i < 256; i++) {
    const gap = i > 150 && i < 166 ? 0.1 : 1;
    const edge = Math.min(1, i / 24, (256 - i) / 40);
    const alpha = (0.35 + 0.6 * hash(Math.floor(i / 7), 3, 9)) * edge * gap;
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.fillRect(i, 0, 1, 4);
  }
  const geometry = new THREE.RingGeometry(radius * 1.35, radius * 1.95, 96, 1);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const far = Math.hypot(position.getX(i), position.getY(i)) / radius;
    uv.setXY(i, (far - 1.35) / 0.6, 0.5);
  }
  const ring = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      color,
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      side: THREE.DoubleSide,
      roughness: 1,
      depthWrite: false,
    }),
  );
  ring.rotation.set(-1.2, 0.3, 0);
  return ring;
}

// ---- 하늘

const DIRECTION =
  "varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}";
// 은하수와 성운. 한 점을 그리는 데 드는 계산이 많아, 장면은 처음 한 번만 그려 두고 씁니다
const NEBULA = `varying vec3 d;
float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,r=0.;for(int i=0;i<6;i++){r+=a*n(p);p=p*2.03+7.;a*=.5;}return r;}
void main(){vec3 p=normalize(d);vec3 c=mix(vec3(.026,.034,.080),vec3(.008,.012,.034),smoothstep(-.1,.7,p.y));
float w=fbm(p*5.+vec3(0.,3.,1.));float band=exp(-pow((p.y*.8+p.x*.75-.16+(w-.5)*.5)*3.4,2.));float m=fbm(p*9.+w*2.4);
c+=vec3(.018,.060,.105)*band*smoothstep(.3,.8,m)*2.;c+=vec3(.130,.062,.040)*pow(band,3.)*smoothstep(.45,.85,fbm(p*7.+9.))*1.3;c*=.36+.5*smoothstep(.25,.7,m);gl_FragColor=vec4(c,1.);}`;

export const nebula = () =>
  new THREE.Mesh(
    new THREE.SphereGeometry(100, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: DIRECTION,
      fragmentShader: NEBULA,
    }),
  );

// 그려 둔 성운(cube)을 입힌 하늘. 어두운 색이 띠로 갈라져 보이지 않게 아주 작은 얼룩을 섞습니다
export const skyDome = (cube) =>
  new THREE.Mesh(
    new THREE.SphereGeometry(180, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { sky: { value: cube } },
      vertexShader: DIRECTION,
      fragmentShader:
        "uniform samplerCube sky;varying vec3 d;void main(){gl_FragColor=vec4(textureCube(sky,d).rgb,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\ngl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/160.;}",
    }),
  );

// 반짝이는 점들. size 는 점의 크기(px), warm 이 0.6 을 넘으면 노란 별, light 는 밝기
export function starPoints({ positions, size, warm, light }) {
  const geometry = new THREE.BufferGeometry();
  const put = (name, array, n) =>
    geometry.setAttribute(name, new THREE.BufferAttribute(array, n));
  put("position", positions, 3);
  put("size", size, 1);
  put("warm", warm, 1);
  put("light", light, 1);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, r: { value: 1 } },
    vertexShader:
      "attribute float size,warm,light;uniform float t,r;varying float k,w;void main(){k=light*(.82+.18*sin(t*(.6+warm)+warm*40.));w=warm;gl_PointSize=size*r;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:
      "varying float k,w;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(mix(vec3(.75,.85,1.),vec3(1.,.83,.6),step(.6,w)),k*smoothstep(1.,.15,d));}",
  });
  return new THREE.Points(geometry, material);
}

// 캐릭터에 비치는 빛(이 장면을 찍어 재질의 반사로 씁니다)
export function lampRoom() {
  const scene = new THREE.Scene();
  scene.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(20, 32, 16),
      new THREE.MeshBasicMaterial({ color: "#1a2146", side: THREE.BackSide }),
    ),
  );
  const lamp = (color, power, [x, y, z], w, h) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(power),
        side: THREE.DoubleSide,
      }),
    );
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  };
  lamp("#fff1dc", 8, [-7, 9, 8], 7, 7);
  lamp("#8fb6ff", 5, [11, 2, -4], 4, 10);
  lamp("#b9c8ff", 1.6, [3, -3, 12], 9, 6);
  return scene;
}

// ---- 달토끼

const skin = (color, options = {}) =>
  new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.45,
    clearcoat: 0.55,
    clearcoatRoughness: 0.3,
    ...options,
  });
const bright = (color, power) =>
  new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(power),
  });
const blob = (r, x = 1, y = 1, z = 1) =>
  new THREE.SphereGeometry(r, 40, 28).scale(x, y, z);
const capsule = (r, length) => new THREE.CapsuleGeometry(r, length, 10, 24);
const hoop = (r, thick) => new THREE.TorusGeometry(r, thick, 14, 48);
const profile = (points) =>
  new THREE.LatheGeometry(
    new THREE.SplineCurve(
      points.map(([x, y]) => new THREE.Vector2(x, y)),
    ).getPoints(32),
    48,
  );

const add = (parent, geometry, material, x = 0, y = 0, z = 0) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
};
const joint = (parent, x = 0, y = 0, z = 0) => {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
};

// 타원 얼굴(반지름 셋)의 겉면에 붙입니다. u 는 좌우, v 는 위아래 각도
const onFace = (parent, [a, b, c], u, v, geometry, material, lift = 1) => {
  const n = new THREE.Vector3(
    Math.sin(u) * Math.cos(v),
    Math.sin(v),
    Math.cos(u) * Math.cos(v),
  );
  const mesh = add(
    parent,
    geometry,
    material,
    n.x * a * lift,
    n.y * b * lift,
    n.z * c * lift,
  );
  mesh.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(n.x / a, n.y / b, n.z / c).normalize(),
  );
  mesh.castShadow = false;
  return mesh;
};

// 아래가 통통한 머리
const chubby = (x, y, z) => {
  const geometry = new THREE.SphereGeometry(1, 64, 48);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const low = THREE.MathUtils.smoothstep(-p.getY(i), -0.35, 0.65);
    p.setXYZ(
      i,
      p.getX(i) * x * (1 + 0.16 * low),
      p.getY(i) * y,
      p.getZ(i) * z * (1 + 0.1 * low),
    );
  }
  geometry.computeVertexNormals();
  return geometry;
};

// 별불을 담은 등을 왼손에 들고 다니며 꺼진 별을 켭니다. 키는 약 2.9, 발밑이 y = -0.35 쯤.
// 귀 하나는 끝이 접혀, 작게 보여도 알아볼 수 있습니다
export function rabbit() {
  const g = new THREE.Group();
  const fur = skin("#f6f2ee", {
    roughness: 0.78,
    clearcoat: 0,
    sheen: 1,
    sheenColor: new THREE.Color("#c9d6ff"),
    sheenRoughness: 0.45,
  });
  const pink = skin("#f0a99a", { roughness: 0.85, clearcoat: 0 });
  const suit = skin("#23687a", { roughness: 0.42 });
  const gold = skin("#f6b93b", { roughness: 0.5, clearcoat: 0.2 });
  const boot = skin("#f6f2ee", { roughness: 0.5 });
  const ink = skin("#14172e", { roughness: 0.08, clearcoat: 1 });
  const cheek = new THREE.MeshStandardMaterial({
    color: "#f59a86",
    transparent: true,
    opacity: 0.65,
    roughness: 1,
  });

  const head = (g.head = joint(g, 0, 1.52, 0));
  const face = [0.9, 0.78, 0.82];
  add(head, chubby(...face), fur);
  g.eyes = SIDES.map((s) => {
    const eye = onFace(
      head,
      face,
      s * 0.47,
      -0.1,
      blob(0.15, 0.82, 1.2, 0.4),
      ink,
      1.02,
    );
    add(eye, blob(0.05), bright("#ffffff", 1.2), 0.04, 0.075, 0.045);
    add(eye, blob(0.024), bright("#cfe0ff", 1), -0.035, -0.075, 0.05);
    for (const shine of eye.children) shine.castShadow = false;
    return eye;
  });
  for (const s of SIDES)
    add(head, blob(0.115, 1.1, 0.85, 0.6), fur, s * 0.085, -0.3, 0.84);
  const nose = skin("#e2705f", { roughness: 0.4 });
  add(head, blob(0.055, 1.3, 0.85, 0.7), nose, 0, -0.215, 0.905);
  for (const s of SIDES)
    onFace(
      head,
      [1.0, 0.78, 0.89],
      s * 0.82,
      -0.36,
      blob(0.13, 1.15, 0.72, 0.1),
      cheek,
    );
  g.ears = SIDES.map((s) => {
    const ear = joint(head, s * 0.36, 0.6, -0.05);
    ear.rotation.set(-0.1, 0, -s * 0.16);
    const [long, middle] = s < 0 ? [3.3, 0.56] : [2.5, 0.4];
    add(ear, blob(0.205, 1, long, 0.62), fur, 0, middle, 0);
    add(ear, blob(0.12, 1, long * 1.25, 0.3), pink, 0, middle, 0.1);
    if (s > 0) {
      const tip = joint(ear, 0.02, 0.76, 0);
      tip.rotation.set(0.1, 0, -1.45);
      add(tip, blob(0.19, 1, 1.9, 0.62), fur, 0, 0.24, 0);
      add(tip, blob(0.11, 1, 2.2, 0.3), pink, 0, 0.26, 0.085);
    }
    return ear;
  });

  const body = profile([
    [0, 0],
    [0.36, 0.02],
    [0.54, 0.16],
    [0.56, 0.4],
    [0.46, 0.68],
    [0.32, 0.9],
    [0, 0.96],
  ]);
  add(g, body, suit).scale.z = 0.9;
  const belt = add(g, hoop(0.555, 0.045), boot, 0, 0.28, 0);
  belt.rotation.x = Math.PI / 2;
  belt.scale.y = 0.9;
  const buckle = new RoundedBoxGeometry(0.2, 0.15, 0.08, 6, 0.04);
  add(g, buckle, gold, 0, 0.28, 0.52);
  const scarf = add(g, hoop(0.37, 0.14), gold, 0, 0.84, 0.02);
  scarf.rotation.x = Math.PI / 2 + 0.08;
  scarf.scale.set(1.1, 1.02, 1);
  const knot = joint(g, 0.3, 0.8, 0.36);
  knot.rotation.set(-0.12, 0.35, 0.3);
  const end = new RoundedBoxGeometry(0.19, 0.42, 0.09, 6, 0.045);
  add(knot, end, gold, 0, -0.2, 0.05);
  add(g, blob(0.2), fur, 0, 0.2, -0.56);

  g.arms = SIDES.map((s) => {
    const arm = joint(g, s * 0.44, 0.7, 0.03);
    arm.rotation.z = s * 0.62;
    add(arm, capsule(0.145, 0.24), suit, 0, -0.18, 0);
    add(arm, hoop(0.13, 0.045), boot, 0, -0.33, 0).rotation.x = Math.PI / 2;
    add(arm, blob(0.165), fur, 0, -0.46, 0);
    return arm;
  });
  g.legs = SIDES.map((s) => {
    const leg = joint(g, s * 0.25, 0.1, 0);
    add(leg, capsule(0.18, 0.1), suit, 0, -0.1, 0);
    add(leg, blob(0.24, 1, 0.7, 1.35), boot, 0, -0.29, 0.08);
    return leg;
  });

  const lamp = (g.lamp = joint(g.arms[0], 0, -0.5, 0.06));
  add(lamp, hoop(0.1, 0.02), gold, 0, -0.03, 0);
  const lid = new THREE.CylinderGeometry(0.1, 0.17, 0.09, 32);
  add(lamp, lid, gold, 0, -0.16, 0);
  const glass = skin("#ffe9bd", {
    roughness: 0.05,
    transparent: true,
    opacity: 0.25,
    clearcoat: 1,
    depthWrite: false,
  });
  add(lamp, capsule(0.19, 0.12), glass, 0, -0.4, 0).castShadow = false;
  const foot = new THREE.CylinderGeometry(0.16, 0.16, 0.05, 32);
  add(lamp, foot, gold, 0, -0.63, 0);
  add(lamp, blob(0.1), bright("#ffd069", 2.6), 0, -0.4, 0).castShadow = false;
  const halo = glow("#ffc65c", 1.7, 0.6);
  halo.position.y = -0.4;
  lamp.add(halo);
  return g;
}
