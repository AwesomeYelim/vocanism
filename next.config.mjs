/** @type {import('next').NextConfig} */
const nextConfig = {
  // reactStrictMode: true,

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
    ];
  },
  // 화면은 앱(/app) 하나로 통일합니다. 예전 웹 화면 주소는 같은 내용이 있는 앱 화면으로 보냅니다
  // (어근 사전 → 어근 탭). 예전 화면 코드는 지웠습니다(되돌리려면 그 커밋을 되돌림)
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
