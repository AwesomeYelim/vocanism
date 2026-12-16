'use client';

import { useEffect, useState } from 'react';
import { randomIndex, randomIndexPerDay } from '~/libs/random-index';
import { RefreshIcon } from './icons/fun-icon';
import Select, { type SingleValue } from 'react-select';
import { WordNote } from './word-note';

interface Option {
  value: string;
  label: string;
}

type Entry = [string, string[]];

const TODAY_COUNT = 10;

// start 부터 10개, 끝을 넘으면 앞에서 이어 붙여 항상 10개를 채웁니다
const pickWords = (entries: Entry[], start: number) =>
  Array.from(
    { length: Math.min(TODAY_COUNT, entries.length) },
    (_, i) => entries[(start + i) % entries.length],
  );

export const TargetwordsCard = () => {
  // 고른 단어장 전체. 오늘의 단어(wordList)는 여기서 10개를 뽑습니다
  const [entries, setEntries] = useState<Entry[]>([]);
  const [wordList, setWordList] = useState<Entry[]>([]);
  const [directories, setDirectories] = useState<{
    target: Option;
    list: Option[];
  }>();

  useEffect(() => {
    // 서버에서 디렉토리 목록을 받아오기
    const fetchDirectories = async () => {
      try {
        const res = await fetch('/api/directories');
        if (!res.ok) throw new Error(`status ${res.status}`);
        const dirs: string[] = await res.json();

        const options = dirs.map((dir) => ({ value: dir, label: dir }));
        setDirectories({ target: options[0], list: options });
      } catch (error) {
        console.error('Failed to fetch directories:', error);
      }
    };

    fetchDirectories();
  }, []);

  useEffect(() => {
    if (!directories?.target.value) return;

    const fetchWords = async () => {
      try {
        const res = await fetch(`/api/words?dir=${directories.target.value}`);
        if (!res.ok) throw new Error(`status ${res.status}`);

        const body = await res.json();
        const wordEntries = Object.entries(body.res) as Entry[];
        setEntries(wordEntries);
        setWordList(
          pickWords(wordEntries, randomIndexPerDay(wordEntries.length)),
        );
      } catch (error) {
        console.error('Failed to fetch words:', error);
        setEntries([]);
        setWordList([]);
      }
    };

    fetchWords();
  }, [directories?.target]);

  const handleSelectChange = (selectedOption: SingleValue<Option>) => {
    setDirectories({
      target: selectedOption as Option,
      list: directories?.list as Option[],
    });
  };

  return (
    <>
      <h2 className="mb-4 mt-4 font-serif text-gray-11">
        오늘의 목표 단어
        <RefreshIcon
          className="ml-2 inline-block cursor-pointer transition-all hover:-rotate-180"
          onClick={() => {
            setWordList(pickWords(entries, randomIndex(entries.length)));
          }}
        />
        <Select
          className="ml-4 inline-block"
          options={directories?.list}
          onChange={handleSelectChange}
          value={directories?.target}
        />
      </h2>
      <WordNote wordList={wordList} />
    </>
  );
};
