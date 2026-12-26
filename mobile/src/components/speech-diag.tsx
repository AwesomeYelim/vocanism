import { useState, useSyncExternalStore } from "react";
import { Platform, StyleSheet, Text } from "react-native";

import { Pressable } from "@/components/pressable";
import { colors } from "@/components/theme";
import { sound } from "@/game/sound";

// iPhone 에서 듣기 문제를 자동으로 읽을 때 소리가 나지 않는 까닭을 가리려고 잠시 넣은 기록입니다. 원인을 찾으면 지웁니다.
// 읽을 때마다 브라우저의 상태(speaking·pending 을 1·0 으로)를 읽기 전 → 바로 뒤 → 1.5초 뒤로 적고,
// 브라우저가 알려 준 시작·끝·오류를 적습니다. 괄호 안은 그때 화면을 누른 지 얼마 안 됐는지와 효과음 장치의 상태.
// 읽는 방식은 바꾸지 않습니다. 자동 읽기가 시작되지 않으면 카드 아래에 안내 한 줄을 보여 주고, 그 줄을 누르면 기록이 펼쳐집니다
const BUILD = "1225a";
const LATER_MS = 1500;
const HINT = "소리가 안 나면 스피커를 눌러 주세요";

type From = "unlock" | "auto" | "tap";
type Read = {
  head: string;
  flags: string[];
  events: string[];
  // 읽기 전에 치워지면 시작·끝 알림이 사라지는 브라우저가 있어 붙잡아 둡니다
  keep?: SpeechSynthesisUtterance;
};

const LABEL: Record<From, string> = {
  unlock: "잠금 풀기",
  auto: "자동",
  tap: "누름",
};
const IDLE = { callbacks: {}, after() {} };

const reads: Partial<Record<From, Read>> = {};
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

function lines() {
  const ios = /OS (\d+)_(\d+)/.exec(navigator.userAgent);
  const homeScreen =
    ("standalone" in navigator && navigator.standalone === true) ||
    window.matchMedia("(display-mode: standalone)").matches;
  const seconds = (from: number) =>
    Math.round((performance.now() - from) / 1000);
  return [
    hint && HINT,
    [
      `진단 ${BUILD}`,
      homeScreen ? "홈 화면" : "브라우저",
      ios ? `iOS ${ios[1]}.${ios[2]}` : "iOS 아님",
      `연 지 ${seconds(0)}초${
        resumedAt === null ? "" : `(돌아온 지 ${seconds(resumedAt)}초)`
      }`,
    ].join(" · "),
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

// 실제 기기에서 무슨 일이 있었는지 화면을 보지 않고도 알 수 있게, 읽을 때마다 이 기록을 서버 기록에 남깁니다
// (app/api/diag, 웹만. 한 번 열 때 몇 번까지만). 기기 종류와 소리 상태뿐이고 누구인지는 보내지 않습니다
const MAX_REPORTS = 8;
let reports = 0;
function report() {
  if (Platform.OS !== "web" || reports >= MAX_REPORTS) return;
  reports++;
  const session = (
    navigator as { audioSession?: { type: string; state: string } }
  ).audioSession;
  fetch("/api/diag", {
    method: "POST",
    body: `${lines()}\n소리 세션 ${
      session ? `${session.type}/${session.state}` : "없음"
    } · 효과음 장치 ${sound.state()}`,
    keepalive: true,
  }).catch(() => undefined);
}

function publish() {
  snapshot = shown ? lines() : "";
  listeners.forEach((listener) => listener());
}

// 읽기 직전에 부르고, 돌려준 callbacks 를 읽기에 붙이고, 읽은 바로 뒤에 after 를 부릅니다.
// blank: 잠금 풀기처럼 문장을 직접 만든 경우 그 문장(알림을 여기서 붙임)
export function watchSpeech(from: From, blank?: SpeechSynthesisUtterance) {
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
  const read: Read = {
    head: `${LABEL[from]}${
      from === "auto" ? ` ${++autoCount}번째` : ""
    }(누름 ${pressed}, 장치 ${sound.state()})`,
    flags: [flag()],
    events: [],
    keep: blank,
  };
  const event = (name: string) => {
    read.events.push(`${name} +${Math.round(performance.now() - at)}ms`);
    publish();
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
      !read.events.some((e) => e.startsWith("시작"))
    ) {
      hint = true;
      shown = true;
    }
    publish();
    if (from !== "unlock") report();
  }, LATER_MS);
  return {
    callbacks: {
      onStart: () => event("시작"),
      onDone: () => event("끝"),
      onStopped: () => event("멈춤"),
      onError: () => event("오류"),
    },
    after() {
      read.flags.push(flag());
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
