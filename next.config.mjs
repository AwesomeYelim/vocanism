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
  async rewrites() {
    // 앱은 index.html 하나짜리라 /app/review 같은 주소도 index.html 로 엽니다(있는 파일이 먼저)
    return [
      { source: '/app', destination: '/app/index.html' },
      { source: '/app/:path*', destination: '/app/index.html' },
    ];
  },
};

export default nextConfig;
