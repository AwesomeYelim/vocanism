'use client';

import { type ReactNode, useEffect } from 'react';

import speak, { detectedLanguage } from '~/libs/sounds';

// 입력칸·선택 상자 안을 누를 때는 읽기·번역을 하지 않습니다
const isFormTarget = (target: EventTarget | null) =>
  target instanceof Element &&
  !!target.closest('input, textarea, select, [role="combobox"], .tooltip');

const showTooltip = async (selection: Selection, text: string) => {
  const rect = selection.getRangeAt(0).getBoundingClientRect();

  const tooltip = document.createElement('div');
  tooltip.classList.add('tooltip');
  Object.assign(tooltip.style, {
    position: 'absolute',
    top: `${rect.bottom + window.scrollY}px`,
    left: `${rect.left + window.scrollX}px`,
    backgroundColor: 'black',
    color: '#fff',
    fontSize: '0.8rem',
    padding: '3px 7px',
    borderRadius: '3px',
  });
  tooltip.innerText = '…';
  document.body.appendChild(tooltip);

  /** cors 에러로 서버생성 및 우회해서 요청 보냄 -예림 */
  try {
    const res = await fetch('/api/trans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selectedText: text }),
    });
    const body = await res.json();
    tooltip.innerText = body.res || '-';
  } catch {
    tooltip.innerText = '-';
  }
};

export const DetectSound = ({
  children,
}: {
  children: ReactNode;
}): JSX.Element => {
  useEffect(() => {
    const removeTooltips = () =>
      document.querySelectorAll('.tooltip').forEach((el) => el.remove());

    const readSelection = () => {
      const selection = window.getSelection();
      const text = selection?.toString().trim() ?? '';
      if (!selection || !text || detectedLanguage(text) === 'kor') return;

      speak({ text });
      showTooltip(selection, text);
    };

    // 드래그·더블클릭 모두 마우스를 뗄 때 끝나므로 mouseup 하나로 받습니다
    const onMouseUp = (e: MouseEvent) => {
      if (isFormTarget(e.target)) return;
      removeTooltips();
      readSelection();
    };

    // 폰(터치)은 길게 눌러 글자를 고를 때 mouseup 이 오지 않아서, 고른 글자가 잠시 그대로면 보여 줍니다
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onSelectionChange = () => {
      clearTimeout(timer);
      removeTooltips();
      timer = setTimeout(readSelection, 700);
    };

    const touch = window.matchMedia('(pointer: coarse)').matches;
    if (touch) document.addEventListener('selectionchange', onSelectionChange);
    else window.addEventListener('mouseup', onMouseUp);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('selectionchange', onSelectionChange);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  return <>{children}</>;
};
