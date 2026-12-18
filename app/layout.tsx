import type { Metadata } from 'next';
import siteConfig from '~/libs/site-config';

// 화면은 앱(/app, public/app) 하나이고 여기서는 /api 만 서비스합니다.
// Next 가 app/ 에 루트 레이아웃을 요구해서 최소한으로 둡니다
export const metadata: Metadata = {
  title: 'vocanism',
  icons: { shortcut: '/favicon.ico' },
  alternates: { canonical: siteConfig.url },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
