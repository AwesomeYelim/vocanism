## 영단어 학습 서비스

A web app for learning English vocabulary through word roots (etymology).

영어 어근(etymology)별로 단어를 묶어 보여 주고, 오늘의 숙어·목표 단어 카드를 함께 보여 주는 영단어 학습 웹앱입니다.
`mobile/` 에는 내 단어장을 매일 복습해 오래 기억하게 돕는 모바일 앱(Expo)이 있습니다.

화면은 앱 하나로 통일했습니다. 사이트 주소(`/`)는 앱(`/app`)으로, 예전 웹 화면 주소(`/main/...`)는 앱의 어근 탭(`/app/roots`)으로 보냅니다(`next.config.mjs` 의 `redirects`). 아래 "데모"와 "주요 기능"은 예전 웹 화면 설명이며, 같은 기능이 앱의 어근·숙어·목표 단어 탭에 있습니다. 예전 화면 코드(`app/main`)는 아직 지우지 않았습니다.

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
- **드래그 번역·발음**: 화면의 영어 텍스트를 드래그하면 브라우저 음성으로 읽고, MyMemory 번역 API(`/api/trans` 경유)로 받은 한국어 뜻을 툴팁으로 보여 줍니다. 폰 브라우저에서는 길게 눌러 글자를 고르면 됩니다.

### 모바일 앱 (`mobile/`, 개발 중)

iPhone 용 Expo(React Native) 앱입니다. 웹으로도 <https://vocanism.vercel.app/app> 에서 열 수 있습니다.
단어는 기기(브라우저) 안 SQLite 에 저장되고, 로그인하면 Supabase 로 기기끼리 맞춥니다. 브라우저에서는 한 탭만 열 수 있어서 다른 탭이 열려 있으면 안내를 보여 줍니다.

- **단어장 만들기**: "단어 뜻" 줄을 붙여 넣거나(첫 한글 앞에서 나눔, 탭 우선), 웹에 게시한 Notion 페이지 링크를 넣습니다. Notion 은 토글 하나가 단어장 하나이고, 토글 안 코드블록 줄과 표(단어 | 뜻 | 예문)를 읽습니다.
- **Notion 자동 가져오기**: 앱을 열 때 6시간에 한 번, 첫 화면을 당기면 바로 새 단어를 가져옵니다. 앱에서 고친 뜻은 덮어쓰지 않고, 앱에서 지운 단어장은 다시 만들지 않습니다.
- **오늘의 복습**: 복습할 때가 된 단어 먼저, 새 단어는 하루 10개. 4지선다(뜻 고르기 / 영어 고르기)이고 틀리면 그 판 끝에 다시 나옵니다. 다음 복습일은 FSRS(ts-fsrs)로 계산합니다.
- **습관**: 발음 듣기, 연속 일수, 간격별 기억률, 매일 복습 알림(그날 복습할 개수를 문구에 넣음).
- **탭**: 복습 · 어근 사전 · 오늘의 숙어 · 목표 단어. 어근·숙어·목표 단어 데이터는 배포된 웹 API 에서 받습니다.
- **담기**: 목표 단어 탭에서 단어장을 통째로(예: TEPS 223단어) 또는 단어 하나씩, 숙어 탭에서 오늘의 숙어를 내 단어장("담은 단어")에 담아 복습합니다.
- **뜻·발음 바로 보기**: 웹(`/app`)에서는 웹 사이트처럼 영어를 드래그(폰 브라우저는 길게 눌러 고르기)하면 읽어 주고 뜻을 툴팁으로 보여 줍니다. iPhone 앱에서는 예문 속 영어 단어를 누르면 읽어 주고 뜻을 아래에 보여 줍니다.
- **빈 뜻 채우기**: 뜻 없이 넣은 단어는 단어장 화면에서 `/api/lookup`(웹 단어장·어근 사전, 없으면 번역)으로 뜻을 찾아 채웁니다. 못 찾은 단어는 "확인 필요"로 남습니다.
- **기기 간 맞추기(로그인)**: 이메일·비밀번호로 로그인하면 iPhone 과 웹(`/app`)이 같은 단어장·복습 기록을 씁니다. 기기 안 SQLite 가 주 저장소이고, 앱을 열거나 첫 화면을 당길 때 Supabase 와 바뀐 줄만 주고받습니다(나중에 고친 쪽이 이김, 지운 것은 지움 표시로 전달, 복습 기록은 더하기만). 두 기기가 같은 Notion 토글을 따로 가져왔으면 하나로 합칩니다. 로그인하지 않아도 그 기기에서는 그대로 쓸 수 있습니다. 서버 표와 "내 것만" 규칙은 `supabase/migrations/001_init.sql`(Supabase SQL Editor 에서 실행).

```bash
cd mobile
npm install
npx expo start --tunnel   # iPhone Expo Go 로 QR/주소 열기
                          # PC 브라우저: http://localhost:8081/app
```

웹 배포: Vercel 이 `npm run build:app`(앱을 `public/app` 으로 내보냄) 뒤 `next build` 를 합니다(`vercel.json`). 앱은 웹과 같은 사이트라 `/api` 를 바로 부르고, 브라우저가 직접 못 부르는 Notion 은 `/api/notion` 이 대신 부릅니다. 개발 서버에서는 `mobile/metro.config.js` 가 같은 일을 합니다. 로그인하지 않으면 브라우저에 저장되는 단어는 폰과 따로입니다.

### 기술 스택

- Next.js 15 (App Router), React 18, TypeScript
- Recoil, react-select, lodash
- Tailwind CSS, Sass
- 단어 데이터: `data/` 아래 JSON 파일 (DB 없음)
- 모바일: Expo SDK 58, expo-router, expo-sqlite, ts-fsrs, expo-speech, expo-notifications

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
  api/etymology/              알파벳 하나의 어근 목록 (?letter=A) — 모바일 앱 어근 탭이 사용
  api/notion/[endpoint]/      공개 Notion 페이지 읽기 중계 (loadPageChunk·syncRecordValues 만) — 웹 앱(/app)이 사용
components/                   화면 컴포넌트
data/
  etymology/A.json ~ Z.json   알파벳별 어근 데이터
  <단어장>/data.json          목표 단어·숙어 데이터
libs/                         음성 합성, localStorage, 랜덤 인덱스
service/words.ts              data/ JSON 읽기
mobile/                       모바일 앱 (Expo)
  src/app/(tabs)/             아래 탭: 복습(첫 화면)·어근·숙어·목표 단어
  src/app/                    단어장 추가·단어장·오늘의 복습 화면
  src/db/                     SQLite 표(decks·cards·review_logs)와 조회
  src/import/                 붙여넣기 줄 나누기, Notion 읽기·합치기, 웹 단어장 항목 → 카드
  src/sync/                   Supabase 로그인(이메일·비밀번호)·기기 간 맞추기
supabase/migrations/          Supabase 표·"내 것만" 규칙 SQL
  src/review/                 FSRS 일정, 한 판 만들기, 매일 알림
```

### 배포

Vercel: <https://vocanism.vercel.app/>
