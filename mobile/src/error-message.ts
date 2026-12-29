// 화면에 보여 줄 오류 문구. 인터넷이 끊기면 브라우저마다 다른 영어 문구가 와서("Failed to fetch", "Load failed" 등) 우리말로 바꿉니다
export const messageOf = (e: unknown) => {
  const message = e instanceof Error ? e.message : String(e);
  return /failed to fetch|load failed|network/i.test(message)
    ? "인터넷 연결을 확인해 주세요"
    : message;
};
