import { existsSync, readdirSync } from 'node:fs';

// 앱을 내보낸 파일들의 이름에 든, 내용으로 만든 값(앱을 빌드하지 않았으면 없음)
const APP = new URL('./public/app/', import.meta.url);
const hashes = existsSync(APP)
  ? readdirSync(APP, { recursive: true }).flatMap(
      (file) => file.match(/[0-9a-f]{32}/) ?? [],
    )
  : [];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // reactStrictMode: true,

  // 발음 만들기(app/api/speech): 실행 파일이 든 패키지라 묶지 않고 그대로 쓰고, 빌드 때 받은 모델(voice/)을 함께 올립니다.
  // 함수 하나의 크기 한도가 250MB 라 서버(리눅스 x64)가 안 쓰는 실행 파일은 뺍니다(.npmrc 에서도 그래픽카드용은 안 받음)
  serverExternalPackages: ['onnxruntime-node', 'phonemizer'],
  outputFileTracingIncludes: {
    '/api/speech': [
      './voice/*',
      './node_modules/onnxruntime-node/bin/napi-v6/linux/x64/libonnxruntime.so.1',
    ],
  },
  outputFileTracingExcludes: {
    '/api/speech': [
      './node_modules/onnxruntime-node/bin/napi-v6/{darwin,win32}/**',
      './node_modules/onnxruntime-node/bin/napi-v6/linux/arm64/**',
    ],
  },

  // /app 은 모바일 앱(mobile/)을 웹으로 내보낸 것(public/app, 배포 때 빌드)입니다
  async headers() {
    return [
      {
        // 앱의 브라우저 SQLite 가 SharedArrayBuffer 를 쓰려면 이 두 헤더가 있어야 합니다.
        // Safari(iPhone)는 credentialless 를 몰라 빈 화면이 되므로 require-corp 를 씁니다
        // (앱이 다른 사이트에서 받는 것은 Supabase API 호출뿐이고, CORS 요청이라 괜찮습니다)
        source: '/app/:path*',
        headers: [
          { key: 'Cross-Origin-Embedder-Policy', value: 'require-corp' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        ],
      },
      {
        // 글꼴은 바뀌지 않으므로 한 번 받으면 다시 묻지 않습니다(열 때마다 글자 모양이 바뀌어 보이지 않게)
        source: '/app/fonts/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      // 앱의 코드와 딸린 파일은 내용이 바뀌면 이름도 바뀌므로 역시 다시 묻지 않습니다(파일마다 새것인지 묻느라 다시 열 때도 늦었음).
      // 이름이 그대로인 그림(space/)과 효과음(sfx/)은 넣지 않습니다.
      // 있는 파일만 고르는 것은, Vercel 이 없는 파일의 404 에도 이 헤더를 붙여 브라우저가 404 를 1년 저장하기 때문입니다
      ...(hashes.length
        ? [
            {
              source: `/app/:path(.*(?:${hashes.join('|')}).*)`,
              headers: [
                {
                  key: 'Cache-Control',
                  value: 'public, max-age=31536000, immutable',
                },
              ],
            },
          ]
        : []),
    ];
  },
  // 화면은 앱(/app) 하나로 통일합니다. 예전 웹 화면 주소는 같은 내용이 있는 앱 화면으로 보냅니다
  // (어근 사전 → 어근 사전 화면). 예전 화면 코드는 지웠습니다(되돌리려면 그 커밋을 되돌림)
  async redirects() {
    return [
      { source: '/', destination: '/app', permanent: false },
      { source: '/main', destination: '/app/roots', permanent: false },
      { source: '/main/:path*', destination: '/app/roots', permanent: false },
    ];
  },
  async rewrites() {
    // 앱은 index.html 하나짜리라 /app/review 같은 주소도 index.html 로 엽니다(있는 파일이 먼저).
    // 점이 든 주소(스크립트·캐릭터 모델·소리 파일)는 없으면 404 로 둡니다. index.html 로 답하면
    // 배포 전에 열어 둔 앱이 지워진 옛 스크립트를 받으려다 오류 대신 엉뚱한 내용을 받습니다
    return [
      { source: '/app', destination: '/app/index.html' },
      { source: '/app/:path([^.]*)', destination: '/app/index.html' },
    ];
  },
};

export default nextConfig;
