import { notFound, redirect } from 'next/navigation';
import { Detail } from '~/components/detail';
import { RootList } from '~/components/rootList';
import { getEtymology } from '~/service/words';
// import './page.scss';

interface Props {
  params: Promise<{
    slug?: string[];
  }>;
}

export type T_Word = {
  rank: number;
  root: string;
  meaning: string[];
  origin: string[];
  from: string;
  ex: { [key: string]: string };
};

export default async function WordsPage({ params }: Props) {
  const { slug } = await params;
  if (!slug) {
    redirect('/main/A');
  }

  const [letter, rank] = slug;
  const res = getEtymology(letter.toUpperCase());
  if (!res || slug.length > 2) {
    notFound();
  }

  if (rank) {
    const word = res.find((el) => el.rank === Number(rank));
    if (!word) {
      notFound();
    }

    return (
      <div
        className="flex flex-wrap items-center gap-2"
        data-animate
        data-animate-stage={1}
      >
        <Detail {...word} />
      </div>
    );
  }
  const props = { res, slug: letter.toUpperCase() };

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      data-animate
      data-animate-stage={1}
    >
      <RootList {...props} />
    </div>
  );
}
