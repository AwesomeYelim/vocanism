// 이 패키지는 형식 정보를 exports 로만 알려 주는데 tsconfig 의 moduleResolution(node)은 그것을 읽지 않습니다
declare module 'phonemizer' {
  export function phonemize(text: string, language?: string): Promise<string[]>;
}
