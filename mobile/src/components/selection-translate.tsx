import * as Speech from "expo-speech";
import { useEffect } from "react";
import { Platform } from "react-native";

import { translate } from "@/web-api";

// 브라우저(/app)에서 영어를 드래그하면 읽어 주고 뜻을 툴팁으로 보여 줍니다(웹 사이트의 detect-sound 와 같은 기능).
// 마우스는 손을 뗄 때, 폰 브라우저(터치)는 길게 눌러 고른 뒤 잠시 멈췄을 때 동작합니다.
// iPhone 앱에서는 단어를 눌러 보는 WordText 를 씁니다
const HAS_ENGLISH = /[A-Za-z]/;
const HAS_HANGUL = /[가-힣]/;
const TOUCH_DELAY_MS = 700;

const removeTooltips = () =>
  document.querySelectorAll(".vocanism-tooltip").forEach((el) => el.remove());

const isFormTarget = (target: EventTarget | null) =>
  target instanceof Element &&
  !!target.closest("input, textarea, select, .vocanism-tooltip");

async function showFor(selection: Selection) {
  const text = selection.toString().trim();
  if (!text || !HAS_ENGLISH.test(text) || HAS_HANGUL.test(text)) return;
  if (!selection.rangeCount) return;

  removeTooltips();
  const rect = selection.getRangeAt(0).getBoundingClientRect();
  const tooltip = document.createElement("div");
  tooltip.className = "vocanism-tooltip";
  Object.assign(tooltip.style, {
    position: "absolute",
    top: `${rect.bottom + window.scrollY + 4}px`,
    left: `${Math.max(8, rect.left + window.scrollX)}px`,
    maxWidth: "280px",
    zIndex: "1000",
    backgroundColor: "black",
    color: "#fff",
    fontSize: "14px",
    padding: "4px 8px",
    borderRadius: "4px",
  });
  tooltip.innerText = "…";
  document.body.appendChild(tooltip);

  Speech.stop();
  Speech.speak(text, { language: "en-US" });
  tooltip.innerText = (await translate(text)) ?? "-";
}

export function SelectionTranslate() {
  useEffect(() => {
    if (Platform.OS !== "web") return;

    const onMouseUp = (e: MouseEvent) => {
      if (isFormTarget(e.target)) return;
      removeTooltips();
      const selection = window.getSelection();
      if (selection) showFor(selection);
    };

    // 터치 화면은 mouseup 이 오지 않아서, 고른 글자가 잠시 그대로면 보여 줍니다
    const touch = window.matchMedia("(pointer: coarse)").matches;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onSelectionChange = () => {
      clearTimeout(timer);
      if (!window.getSelection()?.toString().trim()) removeTooltips();
      timer = setTimeout(() => {
        const selection = window.getSelection();
        if (selection) showFor(selection);
      }, TOUCH_DELAY_MS);
    };

    if (touch) document.addEventListener("selectionchange", onSelectionChange);
    else window.addEventListener("mouseup", onMouseUp);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", onSelectionChange);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, []);

  return null;
}
