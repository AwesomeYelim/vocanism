'use client';

import React from 'react';

export const SearchInput = (props: React.ComponentProps<'input'>) => {
  return (
    <>
      <input
        className="rounded-lg bg-gray-3 pb-1 pl-2 pt-1"
        placeholder="어근 및 단어를 입력하세요."
        {...props}
      />
    </>
  );
};
