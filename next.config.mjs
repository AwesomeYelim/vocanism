/** @type {import('next').NextConfig} */
const nextConfig = {
  // reactStrictMode: true,

  // /app 은 모바일 앱(mobile/)을 웹으로 내보낸 것(public/app, 배포 때 빌드)입니다
  async headers() {
    return [
      {
        // 앱의 브라우저 SQLite 가 SharedArrayBuffer 를 쓰려면 이 두 헤더가 있어야 합니다
        source: '/app/:path*',
        headers: [
          { key: 'Cross-Origin-Embedder-Policy', value: 'credentialless' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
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
    // 앱은 index.html 하나짜리라 /app/review 같은 주소도 index.html 로 엽니다(있는 파일이 먼저)
    return [
      { source: '/app', destination: '/app/index.html' },
      { source: '/app/:path*', destination: '/app/index.html' },
    ];
  },
};

export default nextConfig;
