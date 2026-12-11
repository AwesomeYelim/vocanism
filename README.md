## 영단어 학습 서비스

A web app for learning English vocabulary through word roots (etymology).

영어 어근(etymology)별로 단어를 묶어 보여 주고, 오늘의 숙어·목표 단어 카드를 함께 보여 주는 영단어 학습 웹앱입니다.

<https://vocanism.vercel.app/>

### 데모

알파벳으로 어근 목록을 열고, 단어로 검색한 뒤, 어근 상세(뜻·출처·예시 단어)를 봅니다.

![알파벳 선택 → 검색 → 어근 상세](docs/readme/browse-roots.gif)

오늘의 숙어 카드를 새로 고치고, 오늘의 목표 단어 카드의 단어장 종류를 바꿉니다.

![오늘의 숙어 새로고침, 목표 단어 단어장 변경](docs/readme/daily-cards.gif)

### 주요 기능

- **알파벳별 어근 목록**: A~Z 버튼으로 `/main/<알파벳>` 의 어근 목록을 엽니다.
- **검색**: 입력한 글자가 예시 단어에 들어 있는 어근만 남깁니다.
- **어근 상세**: `/main/<알파벳>/<번호>` 에서 Etymology·Meaning·From·Origin·Example 을 보여 줍니다.
- **오늘의 숙어 및 단어**: 날짜마다 정해지는 숙어 카드. 새로고침 아이콘으로 다른 숙어를 보고, 핀 아이콘으로 고정(localStorage)하고, 스피커 아이콘으로 읽어 줍니다(Web Speech API).
- **오늘의 목표 단어**: `data/` 아래 단어장(SAT, TEPS, TOEIC_TOFLE, idioms, it-startup, meta-discourse, native, niv-bible, programmer) 중 하나를 골라 단어 10개를 보여 줍니다.
- **드래그 번역·발음**: 화면의 영어 텍스트를 드래그하면 브라우저 음성으로 읽고, MyMemory 번역 API(`/api/trans` 경유)로 받은 한국어 뜻을 툴팁으로 보여 줍니다.

### 기술 스택

- Next.js 15 (App Router), React 18, TypeScript
- Recoil, react-select, lodash
- Tailwind CSS, Sass
- 단어 데이터: `data/` 아래 JSON 파일 (DB 없음)

### 시작하기

Node.js 22 가 필요합니다(`package.json` 의 `engines`). 필요한 환경변수는 없습니다.

```bash
npm install
npm run dev      # http://localhost:3000 → /main 으로 이동
```

| 명령 | 설명 |
| --- | --- |
| `npm run dev` | 개발 서버 |
| `npm run build` / `npm run start` | 프로덕션 빌드 / 실행 |
| `npm run lint` | ESLint |
| `npm run prettier` | Prettier 포맷 |

### 폴더 구조

```
app/
  main/[[...slug]]/page.tsx   어근 목록·상세 페이지
  main/layout.tsx             알파벳 버튼, 오늘의 숙어/목표 단어 카드
  api/words/                  단어장 JSON 반환 (?dir=)
  api/directories/            data/ 아래 단어장 목록 반환
  api/trans/                  MyMemory 번역 API 프록시
  api/lookup/                 단어 뜻 조회 (?word=, data/ 에서 먼저 찾고 없으면 MyMemory) — 크롬 확장이 사용
components/                   화면 컴포넌트
data/
  etymology/A.json ~ Z.json   알파벳별 어근 데이터
  <단어장>/data.json          목표 단어·숙어 데이터
libs/                         음성 합성, localStorage, 랜덤 인덱스
service/words.ts              data/ JSON 읽기
```

### 배포

Vercel: <https://vocanism.vercel.app/>
