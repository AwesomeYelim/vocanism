import { useState, useSyncExternalStore } from "react";
import { Platform, StyleSheet, Text } from "react-native";

import { Pressable } from "@/components/pressable";
import { colors } from "@/components/theme";
import { sound } from "@/game/sound";

// iPhone 에서 듣기 문제를 자동으로 읽을 때 소리가 나지 않는 까닭을 가리려고 잠시 넣은 기록입니다. 원인을 찾으면 지웁니다.
// 읽을 때마다 브라우저의 상태(speaking·pending 을 1·0 으로)를 읽기 전 → 바로 뒤 → 1.5초 뒤로 적고,
// 브라우저가 알려 준 시작·끝·오류를 적습니다. 괄호 안은 그때 화면을 누른 지 얼마 안 됐는지, 효과음 장치의 상태,
// 읽을 글자 수, 마지막 효과음 뒤 지난 시간.
// 읽는 방식은 바꾸지 않습니다. 자동 읽기가 시작되지 않으면 카드 아래에 안내 한 줄을 보여 주고, 그 줄을 누르면 기록이 펼쳐집니다
const BUILD = "1226b";
const LATER_MS = 1500;
// 이 시간(ms)까지 끝 알림이 없으면 끝나지 않은 읽기로 적어 보냅니다
const SETTLE_MS = 5000;
const HINT = "소리가 안 나면 스피커를 눌러 주세요";

type From = "unlock" | "auto" | "tap";
type Read = {
  // 앱을 연 뒤 몇 번째 읽기인지
  n: number;
  head: string;
  flags: string[];
  events: string[];
  // 알림이 온 때마다의 효과음 장치 상태(events 와 같은 순서)
  devices: string[];
  // 읽는 도중에 온 단어 경계 알림 수(실제로 읽어 나가고 있는지)
  boundaries: number;
  // 기다리는 사이 다음 읽기가 와서 읽지 않고 넘긴 읽기
  passed?: boolean;
  // 읽기 전에 치워지면 시작·끝 알림이 사라지는 브라우저가 있어 붙잡아 둡니다
  keep?: SpeechSynthesisUtterance;
};

const LABEL: Record<From, string> = {
  unlock: "잠금 풀기",
  auto: "자동",
  tap: "누름",
};
const IDLE = { callbacks: {}, after(_said?: boolean) {} };

const reads: Partial<Record<From, Read>> = {};
let readCount = 0;
let autoCount = 0;
let hint = false;
let shown = false;
let resumedAt: number | null = null;
let snapshot = "";
const listeners = new Set<() => void>();

if (Platform.OS === "web" && typeof document !== "undefined")
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) resumedAt = performance.now();
  });

// 첫 줄: 어떤 기기에서, 연 지(돌아온 지) 얼마나 됐는지
function header() {
  const ios = /OS (\d+)_(\d+)/.exec(navigator.userAgent);
  const homeScreen =
    ("standalone" in navigator && navigator.standalone === true) ||
    window.matchMedia("(display-mode: standalone)").matches;
  const seconds = (from: number) =>
    Math.round((performance.now() - from) / 1000);
  return [
    `진단 ${BUILD}`,
    homeScreen ? "홈 화면" : "브라우저",
    ios ? `iOS ${ios[1]}.${ios[2]}` : "iOS 아님",
    `연 지 ${seconds(0)}초${
      resumedAt === null ? "" : `(돌아온 지 ${seconds(resumedAt)}초)`
    }`,
  ].join(" · ");
}

function lines() {
  return [
    hint && HINT,
    header(),
    ...(["unlock", "auto", "tap"] as const).map((from) => {
      const read = reads[from];
      return read
        ? `${read.head}: ${read.flags.join("→")} · ${
            read.events.join(", ") || "알림 없음"
          }`
        : `${LABEL[from]}: 안 함`;
    }),
  ]
    .filter(Boolean)
    .join("\n");
}

// 실제 기기에서 무슨 일이 있었는지 화면을 보지 않고도 알 수 있게, 읽기 하나가 끝나거나(끝·오류 알림)
// 끝내 안 끝나면(SETTLE_MS) 그 읽기를 서버 기록에 남깁니다(app/api/diag, 웹만. 한 번 열 때 MAX_REPORTS 번까지).
// 기기 종류와 소리 상태뿐이고 누구인지, 무슨 단어인지는 보내지 않습니다.
// iPhone 은 주소 줄에 적는 iOS 판을 18.7 에서 더 올리지 않아서, 새 Safari 에만 있는 CSS 기능 두 가지로 실제 판을 가릅니다
// (Safari 출시 노트: width: stretch 는 27 부터, anchor-name 은 26 부터)
const MAX_REPORTS = 60;
let reports = 0;
function report(read: Read) {
  if (reports >= MAX_REPORTS) return;
  reports++;
  const synth = window.speechSynthesis;
  const has = (name: string) => read.events.some((e) => e.startsWith(name));
  const odd = [
    read.flags[0] !== "00" && "읽기 전에 이미 읽는 중",
    !has("시작") && "시작 없음",
    !has("끝") && "끝 없음",
    (has("오류") || has("멈춤")) && "오류",
  ].filter(Boolean);
  const session = (navigator as { audioSession?: { type: string } })
    .audioSession;
  fetch("/api/diag", {
    method: "POST",
    body: [
      header(),
      `${read.n}번째 읽기 · ${read.head}: ${read.flags.join(
        "→",
      )}→지금 ${+synth.speaking}${+synth.pending}`,
      read.events.map((e, i) => `${e}[${read.devices[i]}]`).join(", ") ||
        "알림 없음",
      read.passed
        ? "다음 읽기에 넘김"
        : odd.length
        ? `이상: ${odd.join(", ")}`
        : "이상 없음",
      `소리 세션 ${session?.type ?? "없음"} · 멈춤 ${+synth.paused} · ${
        document.visibilityState
      } · 효과음 장치 ${sound.state()} · 경계 ${
        read.boundaries
      } · stretch ${+CSS.supports("width: stretch")} · anchor ${+CSS.supports(
        "anchor-name: --a",
      )}`,
    ].join("\n"),
    keepalive: true,
  }).catch(() => undefined);
}

function publish() {
  snapshot = shown ? lines() : "";
  listeners.forEach((listener) => listener());
}

// 읽기 직전에 부르고, 돌려준 callbacks 를 읽기에 붙이고, 읽은 바로 뒤에 after 를 부릅니다(읽지 않고 넘겼으면 false 를 넣어).
// length: 읽을 글자 수. blank: 잠금 풀기처럼 문장을 직접 만든 경우 그 문장(알림을 여기서 붙임)
export function watchSpeech(
  from: From,
  length: number,
  blank?: SpeechSynthesisUtterance,
) {
  if (Platform.OS !== "web" || !("speechSynthesis" in window)) return IDLE;
  const synth = window.speechSynthesis;
  const at = performance.now();
  const flag = () => `${+synth.speaking}${+synth.pending}`;
  // 몇 초 안에 화면을 누른 적이 있는지(누른 처리 안에서 읽었는지와는 다름)
  const pressed = !navigator.userActivation
    ? "모름"
    : navigator.userActivation.isActive
    ? "있음"
    : "없음";
  const idle = sound.idle();
  const read: Read = {
    n: ++readCount,
    head: `${LABEL[from]}${
      from === "auto" ? ` ${++autoCount}번째` : ""
    }(누름 ${pressed}, 장치 ${sound.state()}, 글자 ${length}, 효과음 ${
      Number.isFinite(idle) ? `${Math.round(idle)}ms 전` : "없음"
    })`,
    flags: [flag()],
    events: [],
    devices: [],
    boundaries: 0,
    keep: blank,
  };
  let sent = false;
  const settle = () => {
    if (sent) return;
    sent = true;
    report(read);
  };
  const event = (name: string) => {
    read.events.push(`${name} +${Math.round(performance.now() - at)}ms`);
    read.devices.push(sound.state());
    publish();
    if (name !== "시작") settle();
  };
  reads[from] = read;
  if (from === "auto") {
    // 새 문제: 앞 문제에서 누른 기록과 안내를 지웁니다
    delete reads.tap;
    hint = false;
    shown = false;
  } else if (from === "tap") shown = true;
  if (blank) {
    blank.onstart = () => event("시작");
    blank.onend = () => event("끝");
    blank.onerror = (e) => event(`오류 ${e.error}`);
  }
  setTimeout(() => {
    read.flags.push(flag());
    if (
      from === "auto" &&
      reads.auto === read &&
      !read.passed &&
      !read.events.some((e) => e.startsWith("시작"))
    ) {
      hint = true;
      shown = true;
    }
    publish();
  }, LATER_MS);
  setTimeout(settle, SETTLE_MS);
  return {
    callbacks: {
      onStart: () => event("시작"),
      onBoundary: () => {
        read.boundaries++;
      },
      onDone: () => event("끝"),
      onStopped: () => event("멈춤"),
      onError: () => event("오류"),
    },
    after(said = true) {
      read.flags.push(flag());
      if (!said) {
        read.passed = true;
        settle();
      }
      publish();
    },
  };
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

// 듣기 문제의 카드 아래 자리. 보여 줄 것이 없으면 아무것도 그리지 않고, 아래에 깔린 것을 누르는 데 방해되지 않습니다
export function SpeechDiag() {
  const text = useSyncExternalStore(subscribe, () => snapshot);
  const [open, setOpen] = useState(false);
  if (!text || (!open && !text.startsWith(HINT))) return null;
  return (
    <Pressable sfx={null} style={styles.box} onPress={() => setOpen(!open)}>
      <Text style={open ? styles.text : styles.hint}>{open ? text : HINT}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: "rgba(255,255,255,0.92)",
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  text: { fontSize: 11, lineHeight: 15, color: colors.text },
  hint: { fontSize: 13, textAlign: "center", color: colors.muted },
});
