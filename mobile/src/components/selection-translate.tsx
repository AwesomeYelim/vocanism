import * as Speech from "expo-speech";
import { useEffect } from "react";
import { Platform } from "react-native";

import { watchSpeech } from "@/components/speech-diag";
import { colors } from "@/components/theme";
import { translate } from "@/web-api";

// 브라우저(/app)에서 영어를 드래그하면 읽어 주고 뜻을 툴팁으로 보여 줍니다(웹 사이트의 detect-sound 와 같은 기능).
// 마우스는 손을 뗄 때, 폰 브라우저(터치)는 길게 눌러 고른 뒤 잠시 멈췄을 때 동작합니다.
// iPhone 앱에서는 단어를 눌러 보는 WordText 를 씁니다
const HAS_ENGLISH = /[A-Za-z]/;
const HAS_HANGUL = /[가-힣]/;
const TOUCH_DELAY_MS = 700;
// 스피커 아이콘(Material Design Icons 의 volume-high)
const SPEAKER_SVG =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M14,3.23V5.29C16.89,6.15 19,8.83 19,12C19,15.17 16.89,17.84 14,18.7V20.77C18,19.86 21,16.28 21,12C21,7.72 18,4.14 14,3.23M16.5,12C16.5,10.23 15.5,8.71 14,7.97V16C15.5,15.29 16.5,13.76 16.5,12M3,9V15H7L12,20V4L7,9H3Z"/></svg>';

const speak = (text: string) => {
  Speech.stop();
  Speech.speak(text, { language: "en-US" });
};

// iPhone Safari 는 누른 동작 안에서 한 번 읽어 준 뒤에야, 누르지 않고 읽는 것(듣기 문제가 나오자마자 읽기,
// 고른 글자 읽기)도 소리를 냅니다. 누르기 시작(touchstart)은 누른 동작으로 치지 않아서 첫 클릭 때 빈 문장을 한 번 읽어 둡니다
let speechUnlocked = false;
const unlockSpeech = () => {
  if (speechUnlocked || !("speechSynthesis" in window)) return;
  speechUnlocked = true;
  const blank = new SpeechSynthesisUtterance("");
  const watch = watchSpeech("unlock", blank);
  window.speechSynthesis.speak(blank);
  watch.after();
};

const removeTooltips = () =>
  document.querySelectorAll(".vocanism-tooltip").forEach((el) => el.remove());

// 아래 탭 줄의 높이(탭이 없는 화면이면 0)
const tabBarHeight = () =>
  document.querySelector("[role=tablist]")?.getBoundingClientRect().height ?? 0;

const isFormTarget = (target: EventTarget | null) =>
  target instanceof Element &&
  !!target.closest("input, textarea, select, .vocanism-tooltip");

// touch: 폰 브라우저. 길게 눌렀을 때 뜨는 복사 메뉴에 가리지 않게 아래 탭 위에 띠로 보여 줍니다
async function showFor(selection: Selection, touch: boolean) {
  const text = selection.toString().trim();
  if (!text || !HAS_ENGLISH.test(text) || HAS_HANGUL.test(text)) return;
  if (!selection.rangeCount) return;

  removeTooltips();
  const rect = selection.getRangeAt(0).getBoundingClientRect();
  const tooltip = document.createElement("div");
  tooltip.className = "vocanism-tooltip";
  Object.assign(
    tooltip.style,
    touch
      ? {
          position: "fixed",
          left: "12px",
          right: "12px",
          bottom: `${Math.max(72, tabBarHeight() + 8)}px`,
          fontSize: "16px",
          padding: "10px 12px",
          borderRadius: "10px",
        }
      : {
          position: "absolute",
          top: `${rect.bottom + window.scrollY + 4}px`,
          left: `${Math.max(8, rect.left + window.scrollX)}px`,
          maxWidth: "280px",
          fontSize: "14px",
          padding: "4px 8px",
          borderRadius: "4px",
        },
    {
      zIndex: "1000",
      backgroundColor: colors.text,
      color: "#fff",
      display: "flex",
      alignItems: "center",
      gap: "8px",
    },
  );
  const meaning = document.createElement("span");
  meaning.style.flex = "1";
  meaning.innerText = "…";
  const again = document.createElement("button");
  again.setAttribute("aria-label", `${text} 다시 듣기`);
  again.innerHTML = SPEAKER_SVG;
  Object.assign(again.style, {
    background: "transparent",
    border: "0",
    padding: "4px",
    cursor: "pointer",
    display: "flex",
  });
  again.addEventListener("click", () => speak(text));
  tooltip.append(meaning, again);
  document.body.appendChild(tooltip);

  speak(text);
  meaning.innerText = (await translate(text)) ?? "-";
}

export function SelectionTranslate() {
  useEffect(() => {
    if (Platform.OS !== "web") return;

    const onMouseUp = (e: MouseEvent) => {
      if (isFormTarget(e.target)) return;
      removeTooltips();
      const selection = window.getSelection();
      if (selection) showFor(selection, false);
    };

    // 터치 화면은 mouseup 이 오지 않아서, 고른 글자가 잠시 그대로면 보여 줍니다
    const touch = window.matchMedia("(pointer: coarse)").matches;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onSelectionChange = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        // 입력 칸 안에서 고른 글자(쓴 답, 이메일)는 읽거나 번역 서버로 보내지 않습니다
        if (isFormTarget(document.activeElement)) return;
        const selection = window.getSelection();
        if (selection?.toString().trim()) showFor(selection, true);
      }, TOUCH_DELAY_MS);
    };
    // 띠 밖을 누르면 닫습니다(띠의 다시 듣기 버튼을 누를 때는 그대로)
    const onTouchStart = (e: TouchEvent) => {
      if (!isFormTarget(e.target)) removeTooltips();
    };

    // 단추(Pressable)는 클릭을 위로 넘기지 않아서 capture 로 먼저 받습니다
    document.addEventListener("click", unlockSpeech, true);
    if (touch) {
      document.addEventListener("selectionchange", onSelectionChange);
      document.addEventListener("touchstart", onTouchStart);
    } else window.addEventListener("mouseup", onMouseUp);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", unlockSpeech, true);
      document.removeEventListener("selectionchange", onSelectionChange);
      document.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, []);

  return null;
}
