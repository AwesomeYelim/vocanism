import type { SQLiteDatabase } from "expo-sqlite";

import {
  getSetting,
  moveOldSettings,
  removeSetting,
  setSetting,
} from "@/settings";

// 계정마다 기기 안 단어 저장소(SQLite 파일)를 따로 씁니다.
// - 로그인 안 함: 손님 파일. 로그인 화면에서 넣기로 하면(기본) 손님 파일의 단어를 그 계정 것으로 넘깁니다
// - 로그아웃: 계정 파일은 그대로 두고 빈 손님 파일로 바꿉니다
// - 다른 계정으로 로그인: 그 계정 파일(처음이면 새 파일 → 서버에서 받아 옴)
// 이렇게 해야 한 기기에서 계정을 바꿔도 앞 사람 단어가 섞이거나 남의 계정으로 올라가지 않습니다
const FIRST_FILE = "vocanism.db"; // 계정 나누기 전부터 쓰던 파일
const GUEST = "db:guest";
// 마지막으로 로그인한 계정. 서버에 닿지 않아도(토큰 만료·오프라인) 그 계정 저장소를 바로 엽니다
const ACTIVE = "db:activeUser";
const userKey = (userId: string) => `db:user:${userId}`;
const ownerKey = (file: string) => `db:owner:${file}`;
// 로그인 화면에서 고른 것: 로그인 전에 모은 단어를 내 계정에 넣기(add) · 이 기기에 그대로 두기(leave)
const GUEST_WORDS = "db:guestWords";
// 이 계정 저장소에 더하려고 기다리는 손님 파일(guest-words.ts)
const waitingKey = (file: string) => `db:waitingGuest:${file}`;

export const fileOwner = (file: string) => getSetting(ownerKey(file));

// 열린 저장소를 가진 계정(손님 파일이면 null). 계정을 바꾸는 사이 앞 계정 저장소로 올리지 않게 확인할 때 씁니다
export const dbOwner = (db: SQLiteDatabase) =>
  fileOwner(db.databasePath.split(/[\\/]/).pop() ?? "");

function guestFile() {
  const current = getSetting(GUEST) ?? FIRST_FILE;
  if (!fileOwner(current)) return current;
  // 손님 파일이 계정 것이 됐으면 새 손님 파일
  const next = `vocanism-guest-${Date.now()}.db`;
  setSetting(GUEST, next);
  return next;
}

export const chooseGuestWords = (choice: "add" | "leave") =>
  setSetting(GUEST_WORDS, choice);
export const waitingGuest = (file: string) => getSetting(waitingKey(file));
export const guestAdded = (file: string) => removeSetting(waitingKey(file));

function userFile(userId: string) {
  const choice = getSetting(GUEST_WORDS);
  removeSetting(GUEST_WORDS);
  const saved = getSetting(userKey(userId));
  if (saved) {
    // 이 계정 파일이 이미 있으면 손님 파일의 단어를 거기에 더합니다. 손님 파일은 계정 것으로 적어 다음 손님이 안 쓰게 합니다
    if (choice === "add") {
      const guest = guestFile();
      setSetting(ownerKey(guest), userId);
      setSetting(waitingKey(saved), guest);
    }
    return saved;
  }
  // 이 계정 파일이 없으면 손님 파일을 통째로 넘겨받거나, 따로 두기로 했으면 새 파일을 씁니다
  const file = choice === "leave" ? `vocanism-${Date.now()}.db` : guestFile();
  setSetting(userKey(userId), file);
  setSetting(ownerKey(file), userId);
  return file;
}

// 계정(없으면 null)이 쓸 저장소 파일 이름
const databaseFor = (userId: string | null) =>
  userId ? userFile(userId) : guestFile();

// 앱 시작: 마지막으로 로그인한 계정의 파일(브라우저는 예전 설정을 먼저 옮겨 옴)
export async function startupDatabase() {
  // 옮기기에 실패해도(새 브라우저가 예전 설정 저장소를 못 엶 등) 시작은 막지 않습니다.
  // 옮겼다는 표시를 남기지 않으므로 다음 시작 때 다시 옮겨 봅니다
  await moveOldSettings().catch(() => undefined);
  return databaseFor(getSetting(ACTIVE));
}

// 로그인했을 때 부릅니다. 그 계정이 쓸 저장소 파일 이름을 돌려줍니다
export async function switchAccount(userId: string) {
  setSetting(ACTIVE, userId);
  return databaseFor(userId);
}

// 로그아웃을 눌렀을 때 부릅니다. 이것 없이 로그인만 풀리면(토큰 만료 등) 보던 계정 저장소를 그대로 씁니다
export const leaveAccount = () => removeSetting(ACTIVE);

// 계정마다 따로 두는 기기 설정(하루 목표, 고정한 숙어). 한 기기를 여럿이 써도 서로 바꾸지 않습니다.
// 그 계정이 아직 정하지 않았으면 로그인 전에 정한 값을 씁니다
const myKey = (name: string) => {
  const active = getSetting(ACTIVE);
  return active ? `${name}:${active}` : name;
};
export const getMySetting = (name: string) =>
  getSetting(myKey(name)) ?? getSetting(name);
export const setMySetting = (name: string, value: string) =>
  setSetting(myKey(name), value);
