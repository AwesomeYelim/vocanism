<p align="center">
  <img src="docs/images/logo.webp" width="88" alt="vocanism 아이콘">
</p>

<h1 align="center">vocanism</h1>

<p align="center">
  <b>영단어 학습 서비스</b> · 어근으로 엮고, 달토끼와 함께 구름 바다에서 단어를 낚으며 외우는 영단어 앱<br>
  <sub>A web app for learning English vocabulary through word roots (etymology).</sub>
</p>

<p align="center">
  <a href="https://vocanism.vercel.app/app"><b>웹에서 열기 → vocanism.vercel.app/app</b></a><br>
  <sub>iPhone 은 Safari 로 열어 공유 → 홈 화면에 추가하면 앱처럼 씁니다</sub>
</p>

<p align="center">
  <img src="docs/images/hero.webp" width="860" alt="첫 화면, 단어를 낚는 문제, 낚은 단어들이 헤엄치는 판 끝">
</p>
<p align="center"><sub>단어 하나가 구름 바다에 사는 동물 하나입니다. 맞히면 낚여 올라와 하늘에서 헤엄칩니다.</sub></p>

영어 어근(etymology)별 사전, 오늘의 숙어·목표 단어, 그리고 내 단어장(Notion 연동)을 매일 복습해 오래 기억하게 돕는 영단어 앱입니다.

## 한눈에 보기

달토끼가 작은 달에 앉아 구름 바다에서 단어를 낚습니다. 앱을 열면 지금 외울 단어들이 구름 밑에서 빛나고, 아래 단추 하나가 바로 시작합니다. 한 화면에는 할 일이 하나씩만 있습니다: 첫 화면 → 문제 → 낚은 단어 보기 → 첫 화면. 나머지(단어장 목록, 단어 넣기, 어근 사전, 기록, 계정)는 오른쪽 위 메뉴에 있습니다.

### 🎣 단어 낚기: 레슨과 복습

- 단어마다 정해진 동물(별꼬리 물고기, 해파리, 고리 거북, 아기 고래)이 있습니다. 문제가 나오면 달토끼가 낚싯줄을 던지고, 맞히면 누른 자리가 별 조각으로 반짝이며 단어가 낚여 하늘로 갑니다. 잊어 갈 때가 된 단어는 빛을 잃고, 복습하면 다시 밝아집니다. 그동안 배운 단어는 먼 하늘의 별빛으로 쌓입니다.
- 새 단어는 레슨에서 배웁니다. 처음 보는 단어는 다섯 개씩 영어와 뜻을 먼저 보고, 짝 맞추기로 한 번 알아본 다음, 단어마다 문장 만들기·낱말 조립·듣기·영어 고르기 중 하나로 한 번 더 떠올립니다. 만든 문장 하나는 듣고 소리 내어 따라 말합니다. 복습할 때가 된 단어는 복습(15개까지)으로 나옵니다. 둘 다 있으면 번갈아 권합니다. 다음 복습일은 FSRS 로 정합니다.
- 카드가 익을수록 뜻 고르기 → 영어 고르기 → 예문 빈칸·듣기 → 직접 쓰기로 어려워집니다. 3번 연달아 맞히면 다음 문제가 한 칸 어려워집니다.
- 판이 끝나면 낚은 단어들이 이름과 함께 하늘에서 헤엄치고, "계속"을 누르면 틀린 단어와 방금 푼 단어의 어근을 묶어 보여 줍니다.

<div align="center">
<table>
  <tr>
    <td align="center" valign="top" width="50%"><img src="docs/images/learn.webp" width="340" alt="새 단어를 먼저 보여 주는 화면"><br><sub>새 단어: 다섯 개씩 먼저 보고 바로 묻기</sub></td>
    <td align="center" valign="top" width="50%"><img src="docs/images/wrong.webp" width="340" alt="틀렸을 때의 화면"><br><sub>틀렸을 때: 정답과 어근을 보고, 판 끝에 다시</sub></td>
  </tr>
</table>
</div>

### 🌱 어근으로 엮기

- 틀렸을 때와 판이 끝난 뒤에 단어의 어근 칩(예: `struct · 세움`)이 나옵니다. 누르면 이 단어가 왜 이 어근인지(예: con(함께) + struct(세우다) → 쌓아 세우다), 어근 뜻·유래, 내 단어장의 같은 어근 단어, 어근 사전의 다른 단어(+ 담기)를 펼칩니다.
- 어근 사전은 알파벳별 어근과 예시 단어를 보여 주고, 어근이나 단어로 찾을 수 있습니다(보고 있는 글자와 상관없이 모든 글자에서 찾음).

<div align="center">
<table>
  <tr>
    <td align="center" valign="top" width="50%"><img src="docs/images/review-root.webp" width="340" alt="복습 중 어근 칩을 펼친 화면"><br><sub>복습 중 어근 칩: 같은 어근 단어를 바로 담기</sub></td>
    <td align="center" valign="top" width="50%"><img src="docs/images/roots.webp" width="340" alt="어근 사전"><br><sub>어근 사전: tract(끌다) 로 엮인 단어들</sub></td>
  </tr>
</table>
</div>

### 🔥 매일 하게 만드는 것들

- 첫 화면에는 달토끼와 단추 하나만 있습니다. 잊어 가는 단어가 있으면 빛을 잃은 동물들이 떠 있고, 없으면 새로 배울 단어들이 구름 밑에서 빛납니다.
- 공부 기록에는 지금까지 배운 단어 수, 연속 일수, 최근 18주 복습 히트맵, 기억률이 있습니다.
- 복습 알림은 폰 앱과 웹 모두 매일 오전 9시와 저녁 7시에 보냅니다(켜고 끄거나 시각을 고르는 화면은 없고, 웹은 로그인한 기기만, iPhone 은 홈 화면 아이콘으로 연 앱만).

<div align="center">
<table>
  <tr>
    <td align="center" valign="top" width="50%"><img src="docs/images/home.webp" width="340" alt="복습할 때의 첫 화면"><br><sub>첫 화면: 잊어 가는 단어가 있을 때</sub></td>
    <td align="center" valign="top" width="50%"><img src="docs/images/deck.webp" width="340" alt="단어장 하나의 화면"><br><sub>단어장: 배운 묶음은 눌러서 다시 연습</sub></td>
  </tr>
</table>
</div>

### 📚 내 단어장과 레슨

- "단어 뜻" 줄을 붙여 넣거나, 웹에 게시한 Notion 페이지 링크를 넣어 단어장을 만듭니다. Notion 은 앱을 열 때 6시간에 한 번 새 단어를 가져옵니다.
- 준비된 단어장(고등 필수 1,200 · 수능 심화 1,000 · 토익·토플 · 오픽 400 · 텝스 등)은 목록에서 하나를 골라 단어를 미리 보고, 맨 아래 단추 하나로 외우기 시작합니다. 그 단어장의 첫 묶음이 바로 첫 화면에 뜹니다. 오늘의 숙어도 담을 수 있습니다. 고등·수능 단어장은 같은 어근의 단어가, 오픽 단어장은 같은 말하기 주제(집, 카페, 여행, 상황극 등 40개)의 표현이 한 레슨에 모여 있습니다.
- 단어장은 넣은 순서대로 10단어씩 한 묶음이 되고, 앞 묶음을 다 배워야 다음이 열립니다. 배운 묶음은 단어장 화면에서 눌러 다시 연습합니다.
- 로그인(카카오 · Google · 이메일)하면 iPhone 과 웹이 같은 단어장·복습 기록을 씁니다. 로그인하지 않아도 그 기기에서는 그대로 쓸 수 있습니다.

<div align="center">
<table>
  <tr>
    <td align="center" valign="top"><img src="docs/images/decks.webp" width="340" alt="내 단어장 목록"><br><sub>내 단어장: 최근에 공부한 것부터. 누르면 단어 목록과 다음 레슨 시작 단추, "선택"으로 여러 개 지우기</sub></td>
  </tr>
</table>
</div>

<sub>사진은 데모 단어를 넣은 웹(`/app`) 화면입니다.</sub>

## 자세한 동작

iPhone 용 Expo(React Native) 앱입니다. 웹으로도 <https://vocanism.vercel.app/app> 에서 열 수 있습니다.
단어는 기기(브라우저) 안 SQLite 에 저장되고, 로그인하면 Supabase 로 기기끼리 맞춥니다. 브라우저는 저장소를 한 탭만 열 수 있어서, 처음 연 탭이 저장소를 열고 다른 탭은 그 탭에 SQL 을 보내 같이 씁니다(`mobile/src/db/shared-db.ts`, 그 탭을 닫으면 다른 탭이 이어받음). 설정(고정한 숙어·계정별 저장소 이름 등)은 브라우저에서는 localStorage, 폰 앱은 kv-store 에 둡니다(`mobile/src/settings.ts`).

<details>
<summary><b>기능별 자세한 동작 펼치기</b></summary>

- **단어장 만들기**: "단어 뜻" 줄을 붙여 넣거나(첫 한글 앞에서 나눔, 탭 우선. 줄 앞의 번호·글머리와 "apple - 사과" 의 기호는 뗌), 웹에 게시한 Notion 페이지 링크를 넣습니다. Notion 은 토글 하나가 단어장 하나이고, 토글 안 코드블록 줄과 표(단어 | 뜻 | 예문)를 읽습니다. 내 단어장 목록 오른쪽 위 "선택"을 누르면 여러 개를 골라(또는 모두) 한 번에 지웁니다. 단어장 하나는 그 화면 오른쪽 위 휴지통으로도 지웁니다(웹은 브라우저 확인 창). 지운 단어장의 복습 기록(연속 일수·히트맵)은 남습니다.
- **Notion 자동 가져오기**: 앱을 열 때 6시간에 한 번, 내 단어장 목록을 당기면 바로 새 단어를 가져옵니다. 앱에서 고친 뜻은 덮어쓰지 않고, 앱에서 지운 단어장은 다시 만들지 않습니다. 한 페이지를 읽지 못해도 나머지 페이지는 가져옵니다. 로그인했으면 다른 기기와 먼저 맞춘 뒤 가져와서, 다른 기기에서 지운 단어장도 되살리지 않습니다(가져온 단어는 바로 올림).
- **지금 할 것**: 첫 화면의 단추는 복습할 때가 된 단어가 있으면 복습(오래된 것부터 15개까지), 없으면 다음 레슨을 시작합니다. 오늘 마지막에 한 것이 복습이면 복습이 더 남아 있어도 레슨을 먼저 권해서, 복습이 밀려도 새 단어를 배울 수 있습니다(`mobile/src/review/sky.ts` 의 `nextStep`). 둘 다 없으면 단어를 더 넣는 단추가 됩니다.
- **문제**: 처음 보는 단어는 다섯 개씩 영어·뜻·발음을 먼저 보여 주고 바로 뒤에 묻습니다. 카드가 익을수록 뜻 고르기 → 영어 고르기 → 영어 직접 쓰기(기억 안정도 7일 이상)로 어려워지고, 틀리면 그 판 끝에 다시 나옵니다. 같은 단계 안에서는 문제 모양을 섞습니다: 한 번 본 단어는 듣고 뜻 고르기, 복습 단계 단어는 예문 빈칸(예문에 그 단어가 들어 있을 때)·듣고 뜻 고르기, 7일 이상 기억한 단어는 듣고 받아쓰기. 쓴 답은 대소문자·띄어쓰기·하이픈·악센트를 따지지 않고, 뜻이 똑같은 내 단어(cancel · call off)를 써도 맞습니다. 30자가 넘는 표현은 쓰게 하지 않고 고르기로만 내고, 한글 설명이 더 많거나 120자가 넘는 줄은 예문 빈칸으로 쓰지 않습니다. 막 복습 단계에 든 단어가 4개 이상이면 4개를 묶어 영어·뜻 짝 맞추기로 냅니다(틀린 짝을 먼저 고른 단어는 틀린 것으로 기록). 새 단어는 다섯 개를 보여 준 뒤 그 다섯으로 짝 맞추기를 먼저 하고, 단어마다 한 문제씩 더 냅니다. 다음 복습일은 FSRS(ts-fsrs)로 계산합니다.
- **조립과 문장**: 낱말 조립은 어근 사전의 풀이로 나눈 조각(export → ex 밖으로 · port 나르다), 나눌 수 없으면 소리 마디(luggage → lug · gage)를 이어 단어를 만듭니다. 문장 만들기는 예문(그 단어가 들어간 4~14낱말, 80자까지의 한 문장이고 바로 아랫줄에 한국어 번역이 있는 것)을 3~6조각으로 나눠 순서대로 잇습니다. 틀린 조각은 제자리에서 흔들리기만 하고, 다 이으면 소리 내어 읽어 줍니다. 틀려도 다시 누르면 되는 연습이라 복습 일정에는 넣지 않습니다. 새 단어 레슨에서는 덜 나온 모양부터 골라 섞고, 복습에서는 한 판에 두 문제까지 덧붙입니다. 조각을 만드는 규칙은 `mobile/src/review/pieces.ts`, 판은 `mobile/src/components/build-board.tsx` 입니다. 말하기는 듣고 따라 말하는 데까지이고 녹음이나 채점은 하지 않습니다.
- **우주(웹)**: 모든 화면의 뒤에 3D 우주 하나가 깔려 있고, 화면이 바뀌면 카메라가 글과 단추 사이의 빈자리에 달토끼와 찌가 다 들어오게 움직입니다. 진행은 화면이 맡고 우주는 보여 주기만 해서, 3D 를 그리지 못하는 곳(WebGL 없는 브라우저, 폰 앱)에서는 달토끼 그림을 놓고 똑같이 돌아갑니다. 화면은 무엇을 보여 줄지(`mobile/src/game/space-view.ts`)와 글에 가리지 않는 빈자리(`mobile/src/components/space-zone.tsx`)만 알려 줍니다. 3D 는 three 이고(`mobile/src/game/space-world.ts`), 행성 표면은 미리 구워 둔 그림이고 성운은 처음에 한 번만 그려 둡니다. 구름 바다의 물결은 그래픽 장치에서 셈합니다. 느린 기기에서는 점을 덜 촘촘하게 그리고, 가려졌거나 움직임이 없으면 그리기를 줄이거나 멈춥니다. 달토끼·별·행성의 모양은 `mobile/src/game/models.js`, 낚이는 동물은 `mobile/src/game/creatures.ts`, 구름 바다는 `mobile/src/game/sea.ts` 입니다. 맞힌 자리의 반짝이는 글과 단추보다 앞에 보여야 해서 따로 그립니다(`mobile/src/game/sparkle.web.ts`).
- **단어와 동물**: 안 배운 단어는 구름 밑의 빛, 복습할 때가 된 단어는 빛을 잃은 동물, 나머지는 밝은 동물입니다. 어떤 동물인지는 단어의 id 로 정해서 어느 기기에서나 같고, 저장하는 것 없이 단어장과 카드에서 그때그때 셉니다(`mobile/src/review/sky.ts`). 한 판에서 같은 단어를 두 번 물으면 처음 맞힐 때는 찌를 물기만 하고 마지막에 맞힐 때 낚입니다. 레슨은 단어장에 넣은 순서대로 10단어이고, 같은 단어장의 앞 레슨을 다 배워야 다음이 열립니다. 첫 화면에는 지금 할 단어들(방금 고른 단어장, 고르지 않았으면 마지막으로 새 단어를 배운 레슨 다음)이 나오고, 그동안 배운 단어는 먼 하늘의 별빛입니다. 이름은 판 끝에서만, 16자 이하인 것만 보여 줍니다. 판이 끝났을 때 같은 어근의 단어가 둘 이상 있으면 그 이름들을 민트색으로 씁니다. 단어장 화면에서 배운 묶음을 누르면 다시 연습하는데, 복습할 때가 안 된 단어는 연습으로만 쳐서 복습 일정에 넣지 않습니다.
- **콤보 난이도·어근 칩**: 복습 등급은 정답 여부와 걸린 시간으로 정합니다(오답 Again, 8초 넘게 걸린 정답 Hard, 나머지 Good). 한 판 안에서 3번 연달아 맞힐 때마다 다음 문제를 한 칸 어렵게(뜻 고르기 → 듣기·영어 고르기 → 예문 빈칸 → 쓰기 → 듣고 쓰기, 최대 2칸, 처음 보는 단어는 고르기까지) 바꿉니다. 틀리면 콤보와 함께 원래 난이도로 돌아갑니다. 단어의 어근 칩(예: `tract · 끌다`)은 틀린 문제의 답 아래와 판 끝의 "어근으로 묶어 보기"에 나오고, 누르면 이 단어가 왜 이 어근인지, 어근 뜻·유래, 내 단어장에서 같은 어근인 단어(새 단어·배우는 중·익힘), 어근 사전의 다른 단어(+ 담기)를 펼칩니다. 어원은 맞지만 지금 뜻이 멀어진 단어(예: result)는 그렇다고 적습니다. 어근은 어근 사전 예시 단어에 그대로(또는 -s·-ed·-ing·-ly 를 뗀 꼴로) 있을 때만 잇습니다(`mobile/src/review/roots.ts`).
- **문제 화면**: 맨 위에는 나가기와 남은 양, 그 아래 문제, 가운데는 우주, 보기는 아래에 있습니다(쓰기 문제의 입력 칸은 키보드에 가리지 않게 문제 바로 아래). 보기가 모두 짧으면 두 줄로, 하나라도 길면 한 줄에 하나씩 놓습니다. 맞히면 누른 자리가 반짝이고 "다음" 없이 바로 다음 문제로 갑니다(조립과 문장은 읽어 주는 동안 조금 더 머묾). 틀리면 달토끼의 귀가 처지고 정답·메모·어근 칩과 "다음"이 나옵니다. 효과음은 실제 녹음입니다: 맞히면 핸드벨(연달아 맞힐수록 한 음씩 높게), 틀리면 낮은 쿵, 판 끝은 풍경 소리(`mobile/src/game/sound.web.ts`, 녹음은 `mobile/public/sfx`. 공용 효과음 라이브러리 `~/.claude/gtools/sfx` 의 복사본이라 고칠 때는 라이브러리를 고치고 다시 복사). 출처: 핸드벨 InspectorJ(freesound.org) CC BY 4.0, 그 밖은 Kenney·ezwa 등 CC0(메뉴 맨 아래에 표기).
- **습관**: 발음 듣기, 연속 일수(복습 기록에서 계산해 기기 간에도 같음), 간격별 기억률, 매일 복습 알림(오전 9시·저녁 7시 두 번. 그때 복습할 개수를 문구에 넣고, 복습할 것도 오늘 더 볼 새 단어도 없으면 보내지 않음. 시각과 문구는 `mobile/src/review/reminder-text.ts`). 켜고 끄거나 시각을 고르는 화면은 없습니다. 폰 앱은 앱을 열 때 권한을 묻고 기기 안에 7일 치를 예약합니다. 웹은 웹 푸시로 보냅니다: 로그인한 기기는 알림을 이미 허용했으면 앱을 열 때, 아직 묻지 않았으면 화면을 처음 누를 때 권한을 묻고 구독해서, 이 기기 구독과 앞으로 7일 치 문구(알림 시각마다 하나)를 Supabase 에 올리고(앱을 열 때마다 새로 올림), 서버가 매일 그 시각(한국 시간, 그 1시간 안)에 보냅니다. 구독을 서버에 처음 올린 직후 서버에서 시험 알림 하나를 바로 보내고(구독마다 한 번), 로그아웃하면 그 기기 웹 알림은 꺼졌다가 다시 로그인하면 켜집니다. iPhone 은 홈 화면 아이콘으로 연 앱만 받습니다(`mobile/src/review/reminder.web.ts`·`mobile/public/sw.js`·`app/api/push/`). 서버는 기기가 올린 구독 주소가 브라우저 회사의 푸시 서비스(Chrome 계열·Firefox·Safari·Edge)일 때만 보냅니다(`libs/push.ts`).
- **앱 같은 조작(웹)**: 두 번 탭·두 손가락·글자 칸을 누를 때의 확대, 단추·그림을 길게 누를 때의 선택과 미리보기, 화면 전체가 딸려 움직이는 것을 막습니다(`mobile/public/index.html`). 단추 안에서도 `<Text selectable>` 로 만든 글은 길게 눌러 뜻을 볼 수 있습니다.
- **디자인**: 앱의 이야기는 "달토끼가 구름 바다에서 단어를 낚아 하늘로 올린다"이고, 화면의 색(남색 우주, 별빛 노랑, 크림색 글)은 `mobile/src/components/theme.ts` 에서만 고릅니다. 3D 모양은 `mobile/src/game/models.js` 하나를 우주 장면과 그림 뽑기(`mobile/art/index.html`)가 같이 써서 아이콘과 앱 안의 달토끼가 같은 모습입니다. 글꼴은 웹이 나눔스퀘어라운드(글자가 줄 가운데에 오게 줄 높이 값만 고친 것, `mobile/public/fonts`)이고, 폰 앱은 아직 기기 글꼴입니다. 앱을 받는 동안에는 3D 우주와 같은 하늘 그림(`mobile/public/space/sky.webp`) 위에 별 하나가 반짝입니다. 단추의 작은 그림은 쓰는 것만 도형으로 넣었습니다(`mobile/src/components/icon.tsx`).
- **누르는 소리(웹)**: 누를 수 있는 것은 모두 소리가 납니다. 보통 단추는 스위치 달칵, 복습·레슨 시작은 벨 한 번, 펼치기와 단어장 들어가기는 책 펼치는 소리, 탭·글자·다른 단어 보기는 책장 넘기는 소리, 담기·저장은 동전 소리입니다. 새 단추도 `react-native` 의 Pressable 대신 `mobile/src/components/pressable.tsx` 로 만듭니다. iPhone 은 화면 잠금·앱 전환·전화 뒤에 소리 장치를 멈추므로, 멈춘 장치는 버리고 다음에 누르는 순간 새로 만듭니다(`mobile/src/game/sound.web.ts`).
- **화면 이동**: 아래 탭 없이 첫 화면 하나에서 시작합니다. 오른쪽 위 메뉴(`mobile/src/app/menu.tsx`)의 한 줄이 화면 하나입니다: 내 단어장 · 내 단어 넣기 · 준비된 단어장 / 어근 사전 · 오늘의 숙어 / 공부 기록 · 계정. 없는 주소로 열면 첫 화면으로 갑니다. iPhone 에서는 맨 아래 홈 막대에 닿지 않을 만큼만 비우고(`mobile/src/components/screen-fit.ts`), Safari 의 "페이지 확대/축소"를 줄여 둔 기기에서도 홈 화면 앱은 원래 크기로 보이게, 줄어든 만큼 화면을 CSS `zoom` 으로 키웁니다(`mobile/public/index.html`). 어근·숙어·준비된 단어장 데이터는 배포된 웹 API 에서 받습니다. 알파벳 칩 줄은 폰은 밀어서, PC 웹은 마우스로 끌거나 휠로 옆으로 옮깁니다(스크롤 막대는 숨김).
- **발음(웹)**: 단어는 서버(`/api/speech`)가 만든 소리 파일로 읽습니다. iPhone 은 iOS 27 부터 무음 모드에서 기기의 음성 합성이 들리지 않아서(WebKit 버그 333519), 무음 모드에서도 나는 `<audio>` 로 틉니다. 소리는 무료 음성 모델 Kokoro-82M 이 서버에서 만들고(유료 API 없음), 같은 단어는 CDN 과 기기에 남겨 다시 만들지 않습니다. 시작할 판의 발음은 미리 받아 두고, 6초 안에 못 받으면 기기의 음성 합성으로 읽습니다(`mobile/src/game/speech.web.ts`·`libs/voice.ts`). 효과음은 무음 모드를 따릅니다. 폰 앱은 기기의 음성 합성(expo-speech)을 씁니다.
- **담기**: 준비된 단어장에서 단어장을 통째로(예: "1,200단어 외우기" 를 누르면 바로 첫 화면에 그 단어들이 뜸) 또는 단어 하나씩, 오늘의 숙어에서 오늘의 숙어를 내 단어장("담은 단어")에 담아 복습합니다.
- **뜻·발음 바로 보기**: 웹(`/app`)에서는 웹 사이트처럼 영어를 드래그하면 읽어 주고 뜻을 툴팁으로 보여 줍니다. 폰 브라우저는 길게 눌러 고르면 화면 아래에 뜻 띠가 나오고(복사 메뉴에 가리지 않게), 띠의 스피커로 다시 들을 수 있습니다. 입력 칸 안에서 고른 글자(쓴 답, 이메일)는 읽거나 번역하지 않습니다. iPhone Safari 는 단추를 한 번 누른 뒤부터 소리가 납니다(복습의 듣기 문제가 나오자마자 읽어 주는 것도 같음). iPhone 앱에서는 예문 속 영어 단어를 누르면 읽어 주고 뜻을 아래에 보여 줍니다.
- **빈 뜻 채우기**: 뜻 없이 넣은 단어는 단어장 화면에서 `/api/lookup`(웹 단어장·어근 사전, 없으면 번역)으로 뜻을 찾아 채웁니다. 못 찾은 단어는 "확인 필요"로 남습니다. "확인 필요" 단어는 복습에 나오지 않으므로 묶음에도 넣지 않습니다.
- **로그인과 계정**: 카카오·Google(그리고 Apple) 단추는 Supabase 에 켜 둔 방법만 나옵니다. 같은 이메일이면 어느 방법으로 들어와도 같은 계정이고, 이메일이 다르면 계정 화면에서 방법을 연결해 둘 수 있습니다. 이메일·비밀번호는 전에 만든 계정만 로그인됩니다(확인 메일을 보낼 수 있을 때까지 새 가입은 닫음). 한 기기를 여럿이 써도 계정마다 저장소가 따로이고, 동기화는 주인을 적어 주고받아 다른 계정에 섞이지 않습니다. 서버도 카드는 내 단어장에만, 복습 기록은 내 카드에만 달리게 막습니다(`supabase/migrations/005_tenant.sql`). 로그인하지 않고 모은 단어를 계정에 넣을지는 로그인 화면에서 고릅니다. 새 기기에서 로그인하면 서버의 단어와 기록을 받아 오는 동안 첫 화면이 그렇다고 알리고, 받으면 바로 보여 줍니다(비어 있으면 "내 단어 다시 받기"). 웹은 Google·카카오로 나가기 전에 기기 저장소 파일을 놓습니다(`mobile/src/db/leave.ts`).
- **기기 간 맞추기(로그인)**: 로그인하면 iPhone 과 웹(`/app`)이 같은 단어장·복습 기록을 씁니다. 기기 안 SQLite 가 주 저장소이고, 첫 화면이나 내 단어장을 열 때, 앱을 다시 앞으로 가져올 때, 한 판을 끝냈을 때 Supabase 와 바뀐 줄만 주고받고, 그 두 화면을 보고 있는 동안에는 20초마다 받아 옵니다(나중에 고친 쪽이 이김, 한쪽에서 지웠으면 지운 쪽이 이김, 복습 기록은 더하기만). 기기 안 저장소 파일이 새로 만들어지면 처음부터 다시 받습니다. 두 기기가 같은 Notion 토글을 따로 가져왔으면 하나로 합칩니다. 로그인하지 않아도 그 기기에서는 그대로 쓸 수 있습니다. 기기 안 저장소는 계정마다 따로라서(`mobile/src/sync/account-db.ts`), 한 기기에서 계정을 바꿔도 단어가 섞이지 않습니다. 로그아웃은 그 기기만 합니다(다른 기기의 로그인은 그대로). 서버 표와 "내 것만" 규칙은 `supabase/migrations/001_init.sql`(Supabase SQL Editor 에서 실행). 카카오·Google 로그인은 Supabase 의 공급자(Authentication → Sign In / Providers. Google 은 Google Cloud OAuth 클라이언트 ID·비밀, 카카오는 카카오디벨로퍼스의 REST API 키·클라이언트 시크릿과 비즈 앱의 이메일 동의항목)와 허용 주소(Authentication → URL Configuration 의 Redirect URLs 에 `https://vocanism.vercel.app/app`)를 켜야 동작하고, 방법을 연결해 두려면 같은 화면의 Allow manual linking 도 켭니다. 웹은 그 회사 화면에 갔다가 `/app?code=` 로 돌아와 첫 화면이 로그인을 마무리하고(PKCE), 폰 앱은 앱 안 브라우저로 엽니다.

</details>

## 개발

화면은 `mobile/` 의 Expo 앱 하나이고, iPhone(Expo Go)과 웹(<https://vocanism.vercel.app/app>)에서 같은 화면으로 씁니다.
루트의 Next.js 는 앱이 쓰는 `/api` 와, 웹으로 내보낸 앱(`public/app`)을 서비스합니다. 사이트 주소(`/`)는 `/app` 으로, 예전 웹 화면 주소(`/main/...`)는 앱의 어근 사전(`/app/roots`)으로 보냅니다(`next.config.mjs` 의 `redirects`).

### 모바일 앱 실행 (`mobile/`)

```bash
cd mobile
npm install
npx expo start --tunnel   # iPhone Expo Go 로 QR/주소 열기
                          # PC 브라우저: http://localhost:8081/app
```

웹 배포: Vercel 이 `npm run build:app`(앱 타입 검사 `tsc --noEmit` 뒤 앱을 `public/app` 으로 내보냄, 타입 오류가 있으면 배포가 멈춤. 이어서 `libs/preload-app.mjs` 가 여는 데 꼭 쓰는 파일을 첫 페이지에 미리 받으라고 적음) 뒤 `next build` 를 합니다(`vercel.json`). 앱은 웹과 같은 사이트라 `/api` 를 바로 부르고, 브라우저가 직접 못 부르는 Notion 은 `/api/notion` 이 대신 부릅니다. 개발 서버에서는 `mobile/metro.config.js` 가 같은 일을 합니다. 화면 주소(`/app/review` 등)는 `index.html` 로 열고, 점이 든 주소(스크립트·모델·소리 파일)는 없으면 404 입니다(`next.config.mjs`). 배포 전에 열어 둔 앱이 지워진 옛 화면 스크립트를 못 받으면 한 번 새로고침해 새 판을 받습니다(`mobile/src/app/_layout.tsx`). 로그인하지 않으면 브라우저에 저장되는 단어는 폰과 따로입니다. 웹 매일 알림은 Vercel 예약 작업(`vercel.json` 의 crons, 한국 9시·19시)이 `/api/push/tick` 을 부르면 보냅니다(무료 요금제라 그 시각 1시간 안 아무 때나 불림). `npm run build` 는 먼저 음성 모델(약 92MB)을 `voice/` 에 받습니다(`libs/fetch-voice.mjs`, 이미 있으면 건너뜀. 못 받으면 빌드가 멈춤). 함수 크기 한도(250MB) 때문에 `onnxruntime-node` 의 서버용이 아닌 파일은 빼고 올립니다(`.npmrc`·`next.config.mjs`). 발음을 만드는 데 CPU 가 필요해 `vercel.json` 에서 Fluid Compute(CPU 1개·2GB)를 켭니다. 알림 시각을 바꾸려면 `vercel.json` 의 crons 와 `mobile/src/review/reminder-text.ts` 의 `REMINDER_HOURS`, 시험 알림 문구(`app/api/push/hello/route.ts`)를 같이 고칩니다.

### 기술 스택

- 앱: Expo SDK 58, expo-router, expo-sqlite, ts-fsrs, expo-speech, expo-notifications, Supabase(로그인·기기 간 맞추기)
- API: Next.js 15 (App Router 의 route handler 만), TypeScript, web-push(웹 매일 알림), onnxruntime-node·phonemizer(발음 만들기)
- 사전 데이터: `data/` 아래 JSON 파일

### 시작하기

Node.js 22 가 필요합니다(`package.json` 의 `engines`). 개발에는 환경변수가 필요 없습니다. 배포(Vercel)에는 웹 매일 알림용으로 `VAPID_PRIVATE_KEY`(푸시 서명 개인 키, 공개 키는 `libs/push.ts`·`mobile/src/review/reminder.web.ts`)와 `CRON_SECRET`(예약 작업 비밀값)을 Production·Sensitive 로 넣고, `CRON_SECRET` 의 sha256 을 Supabase 표 `push_secret` 에 넣습니다(`supabase/migrations/003_push.sql`, 이어서 `004_push_fixed_hours.sql` 도 실행). 서버는 Supabase 비밀 키 없이 공개 키로만 부릅니다.

```bash
npm install
node libs/fetch-voice.mjs   # 발음 API 를 쓸 때만: 음성 모델을 voice/ 에 받음
npm run dev      # API: http://localhost:3000/api/... (화면은 아래 "모바일 앱" 의 expo start, 또는 npm run build:app 뒤 /app)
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
  layout.tsx                  Next 가 요구하는 최소 루트 레이아웃 (화면 없음)
  api/words/                  단어장 JSON 반환 (?dir=)
  api/directories/            data/ 아래 단어장 목록 반환
  api/trans/                  MyMemory 번역 API 프록시
  api/lookup/                 단어 뜻 조회 (?word=, data/ 에서 먼저 찾고 없으면 MyMemory) — 크롬 확장이 사용
  api/etymology/              알파벳 하나의 어근 목록 (?letter=A) — 모바일 앱 어근 사전이 사용
  api/notion/[endpoint]/      공개 Notion 페이지 읽기 중계 (loadPageChunk·syncRecordValues 만) — 웹 앱(/app)이 사용
  api/push/tick/              웹 매일 알림 보내기 — Vercel 예약 작업이 CRON_SECRET 을 붙여 부름
  api/push/hello/             웹 알림 구독을 서버에 처음 올린 직후 시험 알림 한 번 (로그인 토큰으로 내 기기 줄만 읽음)
  api/speech/                 단어를 읽은 소리 파일 (?text=, 80자까지) — 웹 앱이 무음 모드에서도 들리게 읽을 때 사용
  api/diag/                   웹 앱이 발음을 파일로 읽었는지 음성 합성으로 넘어갔는지와 화면 폭(앱을 열 때마다 방법별로 한 번), 여는 데 걸린 시간(앱을 열 때 한 번)을 서버 기록에 남김
data/
  etymology/A.json ~ Z.json   알파벳별 어근 데이터 (why: 단어가 왜 이 어근인지, far: 어원은 맞지만 뜻이 멀어진 단어)
  <단어장>/data.json          목표 단어·숙어 데이터 (high-school·csat 은 교육부 기본 어휘, 화면 이름은 mobile/src/import/builtin.ts)
libs/site-config.ts           사이트 주소 (robots·canonical)
libs/preload-app.mjs          앱의 첫 페이지에 미리 받을 파일을 적음 (빌드할 때)
libs/push.ts                  웹 푸시 보내기(web-push, 브라우저 회사의 푸시 서비스 주소로만)와 Supabase 부르기 (공개 키)
libs/voice.ts                 글자 → 발음 기호(espeak) → 소리(Kokoro). 모델 파일은 libs/fetch-voice.mjs 가 voice/ 에 받음
service/words.ts              data/ JSON 읽기, 어근 타입(T_Word)
mobile/                       모바일 앱 (Expo)
  src/app/index.tsx           첫 화면: 달토끼와 지금 할 단어들, 시작 단추
  src/app/menu.tsx            메뉴. 나머지 화면으로 가는 줄
  src/app/                    레슨·복습, 내 단어장, 단어 넣기, 준비된 단어장, 어근 사전, 숙어, 공부 기록, 로그인·계정
  src/db/                     SQLite 표(decks·cards·review_logs)와 조회
  src/import/                 붙여넣기 줄 나누기, Notion 읽기·합치기, 웹 단어장 항목 → 카드
  src/sync/                   Supabase 로그인(카카오·Google·이메일)·기기 간 맞추기·계정별 기기 저장소
  src/review/                 FSRS 일정, 한 판 만들기, 조립 문제의 조각(pieces.ts), 묶음과 지금 할 것(sky.ts), 매일 알림(폰 앱 reminder.ts, 웹 reminder.web.ts, 문구 reminder-text.ts)
  assets/images/              앱 아이콘·파비콘·첫 화면(스플래시)
  assets/images/space/        보기 옆의 행성, 3D 를 못 그릴 때 놓는 달토끼 그림
  art/index.html              위 그림과 아이콘을 모두 그려 저장하는 페이지 (앱에는 들어가지 않음)
  src/game/space-world.ts     모든 화면의 뒤에 깔리는 3D 우주 (space.web.ts 가 띄우고 space.ts 는 폰 앱용 빈 자리)
  src/game/models.js          달토끼·별·행성·성운의 3D 모양 (우주 장면과 art/ 가 같이 씀)
  src/game/creatures.ts       낚이는 동물의 3D 모양, sea.ts 는 구름 바다, sparkle.web.ts 는 맞힌 자리의 반짝이
  public/space/               미리 구운 행성 표면
  public/fonts/               나눔스퀘어라운드와 라이선스
  public/index.html           웹(/app) 머리 태그: iPhone 홈 화면 아이콘(apple-touch-icon)·설명
  public/manifest.json        홈 화면에 추가하면 웹 앱(standalone)으로 열리게
  public/sw.js                웹 알림만 받는 서비스 워커 (화면 파일 요청은 가로채지 않음)
supabase/migrations/          Supabase 표·"내 것만" 규칙·권한 SQL (003 은 웹 알림 구독·보낼 곳 함수, 004 는 고르던 시각 대신 정해진 시각에 하루 두 번 보내게 바꿈, 005 는 남의 단어장·카드에 줄을 달지 못하게 하고 한 사람이 올릴 수 있는 양을 정함)
docs/images/                  README 사진 (데모 단어로 찍은 웹 화면, 사이트에는 안 올라감)
```

### 배포

Vercel: <https://vocanism.vercel.app/>

### 만든 재료

- 고등 필수·수능 심화 단어 목록: 교육부 고시 제2022-33호 별책 14 영어과 교육과정의 기본 어휘 목록 (뜻·예문·어근 풀이는 직접 씀)
- 달토끼·낚이는 동물·별·행성·성운·로고·아이콘: 직접 만든 모양 (`mobile/src/game/models.js`, `mobile/src/game/creatures.ts`, `mobile/art`, `mobile/src/components/logo.tsx`)
- 단추의 작은 그림: Material Design Icons (Pictogrammers, Apache 2.0)
- 글꼴: 나눔스퀘어라운드(네이버), 로고 글자는 Fredoka. 둘 다 SIL OFL 1.1 (`mobile/public/fonts/OFL.txt`)
- 효과음: 핸드벨 InspectorJ (freesound.org) CC BY 4.0, 그 밖은 Kenney · ezwa 등 CC0
- 단어 발음: Kokoro-82M 음성 모델 (hexgrad, Apache 2.0), 발음 기호는 espeak-ng (phonemizer, GPL-3.0 이라 서버에서만 쓰고 앱에는 넣지 않음)
