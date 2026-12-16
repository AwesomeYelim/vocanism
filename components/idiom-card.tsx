'use client';

import { useEffect, useState } from 'react';
import LocalStorage from '~/libs/localstorage';
import { randomIndex, randomIndexPerDay } from '~/libs/random-index';
import { PinIcon, RefreshIcon } from './icons/fun-icon';
import { Sounds } from './sounds-image';

type Idiom = [string, string[]];

interface Props {
  list: Idiom[];
}

const PIN_KEY = 'sI';
const PIN_COLOR = '#c40202ff';

const readPinned = (): Idiom | null => {
  try {
    return JSON.parse(LocalStorage.getItem(PIN_KEY) as string);
  } catch {
    return null;
  }
};

export const IdiomCard = ({ list }: Props) => {
  const [randomIdiom, setRandomIdiom] = useState<Idiom>();
  const [pinned, setPinned] = useState<Idiom | null>(null);

  // localStorage 는 브라우저에서만 읽습니다 (서버 렌더와 첫 화면을 맞추기 위해 effect 안에서)
  useEffect(() => {
    const saved = readPinned();
    setPinned(saved);
    setRandomIdiom(saved || list[randomIndexPerDay(list.length)]);
  }, [list]);

  const isPinned = !!randomIdiom && randomIdiom[0] === pinned?.[0];

  const togglePin = () => {
    if (!randomIdiom) return;
    if (isPinned) {
      LocalStorage.removeItem(PIN_KEY);
      setPinned(null);
    } else {
      LocalStorage.setItem(PIN_KEY, JSON.stringify(randomIdiom));
      setPinned(randomIdiom);
    }
  };

  return (
    <>
      <h2 className="mb-4 flex font-serif text-gray-11">
        오늘의 숙어 및 단어
        <Sounds value={randomIdiom?.[0] as string} />
        <RefreshIcon
          className="ml-1 mt-1 block cursor-pointer transition-all hover:-rotate-180"
          onClick={(e) => {
            e.stopPropagation();
            setRandomIdiom(list[randomIndex(list.length)]);
          }}
        />
      </h2>
      <div className="border-gray-300 rounded border p-4">
        <div className="mb-2">
          <div className="flex items-center">
            <span className="block font-bold">{randomIdiom?.[0]}</span>
            <PinIcon
              className="ml-2 block cursor-pointer"
              onClick={togglePin}
              color={isPinned ? PIN_COLOR : undefined}
            />
          </div>
          <div>
            {randomIdiom?.[1]?.map((el) => {
              return (
                <div className="mt-1" key={el}>
                  {el}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
};
