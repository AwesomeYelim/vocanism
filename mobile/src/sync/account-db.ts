import Storage from "expo-sqlite/kv-store";

// 계정마다 기기 안 단어 저장소(SQLite 파일)를 따로 씁니다.
// - 로그인 안 함: 손님 파일. 처음 로그인하면 그 손님 파일을 그 계정 것으로 넘깁니다(지금까지 모은 단어 유지)
// - 로그아웃: 계정 파일은 그대로 두고 빈 손님 파일로 바꿉니다
// - 다른 계정으로 로그인: 그 계정 파일(처음이면 새 파일 → 서버에서 받아 옴)
// 이렇게 해야 한 기기에서 계정을 바꿔도 앞 사람 단어가 섞이거나 남의 계정으로 올라가지 않습니다
const FIRST_FILE = "vocanism.db"; // 계정 나누기 전부터 쓰던 파일
const GUEST = "db:guest";
// 마지막으로 로그인한 계정. 서버에 닿지 않아도(토큰 만료·오프라인) 그 계정 저장소를 바로 엽니다
const ACTIVE = "db:activeUser";
const userKey = (userId: string) => `db:user:${userId}`;
const ownerKey = (file: string) => `db:owner:${file}`;

// 브라우저에서는 저장소 일꾼이 뜨기 전에 동기 읽기를 하면 오류가 나서, 앱 시작 때 쓰는 이 파일은 비동기로 읽습니다
export const fileOwner = (file: string) => Storage.getItemAsync(ownerKey(file));

async function guestFile() {
  const current = (await Storage.getItemAsync(GUEST)) ?? FIRST_FILE;
  if (!(await fileOwner(current))) return current;
  // 손님 파일이 계정 것이 됐으면 새 손님 파일
  const next = `vocanism-guest-${Date.now()}.db`;
  await Storage.setItemAsync(GUEST, next);
  return next;
}

async function userFile(userId: string) {
  const saved = await Storage.getItemAsync(userKey(userId));
  if (saved) return saved;
  // 이 계정 파일이 없으면 지금 손님 파일(로그인 전에 모은 단어)을 넘겨받습니다
  const file = await guestFile();
  await Storage.setItemAsync(userKey(userId), file);
  await Storage.setItemAsync(ownerKey(file), userId);
  return file;
}

// 계정(없으면 null)이 쓸 저장소 파일 이름
const databaseFor = (userId: string | null) =>
  userId ? userFile(userId) : guestFile();

// 앱 시작: 마지막으로 로그인한 계정의 파일
export const startupDatabase = async () =>
  databaseFor(await Storage.getItemAsync(ACTIVE));

// 로그인·로그아웃 때 부릅니다. 그 계정(없으면 손님)이 쓸 저장소 파일 이름을 돌려줍니다
export async function switchAccount(userId: string | null) {
  if (userId) await Storage.setItemAsync(ACTIVE, userId);
  else await Storage.removeItemAsync(ACTIVE);
  return databaseFor(userId);
}
