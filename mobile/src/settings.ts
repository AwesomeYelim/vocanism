import Storage from "expo-sqlite/kv-store";
import { Platform } from "react-native";

// 이 기기에 두는 설정(하루 목표, 알림 시각, 계정별 저장소 이름, 동기화 시점 등).
// 브라우저는 localStorage 에 둡니다: 여러 탭이 같이 읽고 쓸 수 있어서(kv-store 는 저장소를 연 탭만 열 수 있음).
// 폰 앱은 kv-store(SQLite)에 둡니다
const web = Platform.OS === "web";

export const getSetting = (key: string) =>
  web ? localStorage.getItem(key) : Storage.getItemSync(key);
export const setSetting = (key: string, value: string) =>
  web ? localStorage.setItem(key, value) : Storage.setItemSync(key, value);
export const removeSetting = (key: string) =>
  web ? localStorage.removeItem(key) : Storage.removeItemSync(key);

// 브라우저: 예전에 kv-store 에 두던 설정을 처음 한 번 localStorage 로 옮깁니다.
// 저장소를 연 탭(주인)만 kv-store 를 열 수 있어서, 주인 탭이 저장소를 열기 전에 부릅니다
const MOVED = "settings:movedFromKvStore";
export async function moveOldSettings() {
  if (!web || localStorage.getItem(MOVED)) return;
  for (const key of await Storage.getAllKeysAsync()) {
    const value = await Storage.getItemAsync(key);
    if (value !== null && localStorage.getItem(key) === null)
      localStorage.setItem(key, value);
  }
  localStorage.setItem(MOVED, "1");
}
