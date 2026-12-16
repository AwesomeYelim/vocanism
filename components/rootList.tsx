'use client';

import React, { useEffect, useState } from 'react';
import useSearch from '~/app/libs/hooks/useSearch';
import { type T_Word } from '~/app/main/[[...slug]]/page';
import { SearchInput } from './searchInput';
import { WordRoot } from './word-root';

interface Props {
  res: T_Word[];
  slug: string;
}

export const RootList = (props: Props): JSX.Element => {
  const { res, slug } = props;
  const { searchHandler, searchValue } = useSearch();
  const [list, setList] = useState<T_Word[]>(res);
  /**
   * - 검색어가 어근 또는 예시 단어에 들어 있는 항목만 남깁니다 (대소문자 무시)
   */
  useEffect(() => {
    const query = searchValue.trim().toLowerCase();
    setList(
      res.filter(
        (el) =>
          el.root?.toLowerCase().includes(query) ||
          Object.keys(el.ex).some((ex) => ex.toLowerCase().includes(query)),
      ),
    );
  }, [res, searchValue]);

  return (
    <>
      <SearchInput onChange={searchHandler} />
      {list.map((word: T_Word) => {
        const props = { word, slug };
        return <WordRoot key={JSON.stringify(word)} {...props} />;
      })}
    </>
  );
};
