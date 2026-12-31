// 앱의 첫 페이지(public/app/index.html)에, 여는 데 꼭 쓰는 파일을 미리 받으라고 적습니다. 앱을 빌드할 때(npm run build:app) 돕니다.
// 적지 않으면 앞 파일을 다 읽은 뒤에야 다음 파일이 있는 줄 알게 되어, 폰에서는 그 왕복만큼 늦게 열립니다
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const APP = new URL('../public/app/', import.meta.url);
const CODE = '_expo/static/js/web/';
const SQLITE = 'assets/node_modules/expo-sqlite/web/wa-sqlite/';

// 파일 이름 끝에는 내용으로 만든 값이 붙어 빌드마다 바뀝니다. 못 찾으면 빌드를 멈춥니다
const find = (folder, test) => {
  const name = readdirSync(new URL(folder, APP)).find((f) => test.test(f));
  if (!name) throw new Error(`${folder} 에 ${test} 파일이 없습니다`);
  return `/app/${folder}${name}`;
};

const code = (name) => find(CODE, new RegExp(`^${name}-\\w+\\.js$`));

const links = [
  // 화면 틀, 첫 화면, 단어 저장소
  ...['_layout', 'index', 'worker'].map(
    (name) => `<link rel="preload" as="script" href="${code(name)}" />`,
  ),
  `<link rel="preload" as="fetch" fetchpriority="low" crossorigin href="${find(
    SQLITE,
    /\.wasm$/,
  )}" />`,
  // 우주 장면은 커서 같이 받으면 첫 단추가 늦게 뜹니다. 앱 코드를 다 받은 뒤에 받습니다
  `<script>
      addEventListener("DOMContentLoaded", () => {
        const link = document.createElement("link");
        link.rel = "preload";
        link.as = "script";
        link.href = "${code('space-world')}";
        document.head.append(link);
      });
    </script>`,
];

const page = new URL('index.html', APP);
const html = readFileSync(page, 'utf8');
writeFileSync(page, html.replace('</head>', `${links.join('\n')}\n</head>`));
