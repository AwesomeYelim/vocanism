import Link from 'next/link';
import { type ReactNode } from 'react';
import { Block } from '~/components/block';
import { IdiomCard } from '~/components/idiom-card';
import { TargetwordsCard } from '~/components/targetwords-card';
import { readFile } from '~/service/words';

type Props = {
  children: ReactNode;
};
export default function MainLayout({ children }: Props) {
  const idiomsData = Object.entries(readFile('idioms', 'data')) as [
    string,
    string[],
  ][];

  return (
    <main className="text-tx">
      <Link href="/" className="mb-7 block font-serif font-semibold">
        Dictionary
      </Link>
      <p className="mb-3" data-animate data-animate-stage={1}>
        <span className="font-serif font-semibold">영어 어근</span> 과 관련된
        사전을 제작하고 있습니다.
        <br />
      </p>
      <Block />
      {/* 넓은 화면은 두 단, 768px 이하는 한 단(오늘의 숙어·목표 단어가 위). md: 는 max-width 기준 */}
      <div
        data-animate
        data-animate-stage={3}
        className="mt-12 flex gap-8 md:flex-col-reverse"
      >
        <div className="w-80 md:w-full">
          <h2 className="mb-4 font-serif text-gray-11">오늘의 어근</h2>
          {children}
          <Link href="/main" className="link inline-block text-gray-11">
            ...
          </Link>
        </div>
        <div className="w-80 md:w-full">
          <IdiomCard list={idiomsData} />
          <TargetwordsCard />
        </div>
      </div>
    </main>
  );
}
