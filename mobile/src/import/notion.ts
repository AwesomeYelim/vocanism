// 웹에 게시한(공개) Notion 페이지를 로그인 없이 읽어 단어장 후보로 바꿉니다.
// Notion 의 공개 내부 API(loadPageChunk)를 씁니다. 바뀌면 이 파일만 공식 API 로 갈아 끼웁니다.
// RN 에 의존하지 않는 순수 함수라 Node 에서도 그대로 돌릴 수 있습니다.

// 브라우저(웹)는 CORS 로 Notion 을 직접 못 불러서 같은 사이트의 /api/notion 이 대신 불러 줍니다
// (배포: 웹의 app/api/notion, 개발: metro.config.js)
const API =
  typeof document === "undefined"
    ? "https://www.notion.so/api/v3"
    : "/api/notion";
const HOSTS = /(^|\.)notion\.(so|site|com)$/;
// 한 번에 묻는 블록 수. 짧은 사이에 많이 부르면 Notion 이 429 로 1분쯤 막아서 크게 묶어 부릅니다
// (1,400개를 한 번에 물어도 응답 1.2MB 로 받아 줌, 2026-12 확인)
const BATCH = 500;
// 429 를 받으면 이만큼 기다렸다 다시 부릅니다
const RETRY_WAIT_MS = [5_000, 15_000, 30_000];

export type NotionDeck = {
  // 토글 블록 id. 다시 가져올 때 같은 단어장을 찾는 열쇠
  id: string;
  title: string;
  // 토글 안 첫 링크(예: 유튜브 영상)
  sourceUrl: string | null;
  // 코드블록·글·목록의 "단어 뜻" 줄
  lines: string[];
  // 표의 행: [단어, 뜻, 예문…] 칸 순서 그대로
  rows: string[][];
};

export type NotionPage = { id: string; title: string; decks: NotionDeck[] };

type Block = {
  id: string;
  type: string;
  content?: string[];
  properties?: Record<string, unknown[][]>;
  format?: { table_block_column_order?: string[] };
};

// app.notion.com/p/이름-<32자리>, notion.so/<32자리>, xxx.notion.site/<32자리> 모두 받습니다
export const parseNotionUrl = (input: string) => {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (!HOSTS.test(url.hostname)) return null;
  // 페이지 id 는 주소 마지막 조각의 끝 32글자(제목-id). 제목이 0-9·a-f 로 끝나도(Voca-, TOEIC-) id 로 섞이지 않게 끝에서 셉니다
  const last = url.pathname.split("/").filter(Boolean).pop() ?? "";
  const hex = last.replace(/-/g, "").match(/[0-9a-f]{32}$/i);
  if (!hex) return null;
  const h = hex[0].toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

const textOf = (block: Block, key = "title") =>
  (block.properties?.[key] ?? []).map((seg) => String(seg[0] ?? "")).join("");

async function post(endpoint: string, payload: unknown) {
  const send = () =>
    fetch(`${API}/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  let res = await send();
  for (const wait of RETRY_WAIT_MS) {
    if (res.status !== 429) break;
    await new Promise((resolve) => setTimeout(resolve, wait));
    res = await send();
  }
  if (res.status === 429)
    throw new Error("Notion 이 잠시 막았어요(429). 1분쯤 뒤 다시 해 주세요");
  const text = await res.text();
  // 막히면 200 이어도 HTML 이 옵니다
  if (!res.ok || !text.startsWith("{"))
    throw new Error(`Notion 응답 오류(${res.status}). 잠시 뒤 다시 해 주세요`);
  return JSON.parse(text);
}

const collect = (body: any, into: Map<string, Block>) => {
  for (const record of Object.values<any>(body?.recordMap?.block ?? {})) {
    // 응답에 따라 value 가 한 겹 또는 두 겹으로 옵니다
    const value: Block = record?.value?.value ?? record?.value;
    if (value?.id) into.set(value.id, value);
  }
};

// 페이지와 바로 아래 블록(토글 목록)
async function loadPage(pageId: string) {
  const blocks = new Map<string, Block>();
  let cursor: { stack: unknown[] } = { stack: [] };
  for (let chunkNumber = 0; chunkNumber < 20; chunkNumber++) {
    const body = await post("loadPageChunk", {
      pageId,
      limit: 100,
      cursor,
      chunkNumber,
      verticalColumns: false,
    });
    collect(body, blocks);
    cursor = body?.cursor ?? { stack: [] };
    if (!cursor.stack?.length) break;
  }
  return blocks;
}

// 여러 블록을 id 로 한꺼번에 (토글 안 내용)
async function loadByIds(ids: string[], into: Map<string, Block>) {
  for (let i = 0; i < ids.length; i += BATCH) {
    const body = await post("syncRecordValues", {
      requests: ids
        .slice(i, i + BATCH)
        .map((id) => ({ pointer: { table: "block", id }, version: -1 })),
    });
    collect(body, into);
  }
}

const URL_ONLY = /^https?:\/\/\S+$/;
const LINE_TYPES = new Set([
  "code",
  "text",
  "bulleted_list",
  "numbered_list",
  "to_do",
]);

// 안쪽까지 내려가며 읽는 블록. 표·동기화 블록·토글 안 토글
const CONTAINER_TYPES = new Set(["table", "transclusion_container", "toggle"]);
const MAX_DEPTH = 4;

// 머리줄로 보이는 첫 행(예: "영어 | 뜻 | 용례 및 확장")은 건너뜁니다
const HEADER_WORDS = /^(영어|단어|표현|word|english|term|뜻|의미|meaning)$/i;

// 토글 하나 = 단어장 하나. 코드블록·글·목록 줄과 표의 행을 모으고, 링크만 있는 줄은 출처로 씁니다
function readToggle(toggle: Block, blocks: Map<string, Block>): NotionDeck {
  const deck: NotionDeck = {
    id: toggle.id,
    title: textOf(toggle).trim(),
    sourceUrl: null,
    lines: [],
    rows: [],
  };

  const walk = (ids: string[], depth: number) => {
    for (const id of ids) {
      const block = blocks.get(id);
      if (!block) continue;
      if (block.type === "table") {
        const columns = block.format?.table_block_column_order ?? [];
        (block.content ?? []).forEach((rowId, index) => {
          const row = blocks.get(rowId);
          if (!row) return;
          const cells = columns.map((c) => textOf(row, c).trim());
          if (index === 0 && HEADER_WORDS.test(cells[0] ?? "")) return;
          if (cells.some(Boolean)) deck.rows.push(cells);
        });
      } else if (LINE_TYPES.has(block.type)) {
        for (const line of textOf(block).split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          if (URL_ONLY.test(trimmed)) deck.sourceUrl ??= trimmed;
          else deck.lines.push(line);
        }
      } else if (CONTAINER_TYPES.has(block.type) && depth < MAX_DEPTH) {
        walk(block.content ?? [], depth + 1);
      }
    }
  };

  walk(toggle.content ?? [], 0);
  return deck;
}

export async function fetchNotionPage(url: string): Promise<NotionPage> {
  const pageId = parseNotionUrl(url);
  if (!pageId) throw new Error("Notion 페이지 링크가 아니에요");

  const blocks = await loadPage(pageId);
  const page = blocks.get(pageId);
  if (!page)
    throw new Error("페이지를 읽지 못했어요. Notion 에서 '웹에 게시'가 켜져 있어야 해요");

  const toggles = (page.content ?? [])
    .map((id) => blocks.get(id))
    .filter((b): b is Block => b?.type === "toggle");

  // 토글 안 → 표 행·동기화 블록 안까지 한 층씩 내려가며 모아 부릅니다
  let level = toggles;
  for (let depth = 0; depth <= MAX_DEPTH && level.length; depth++) {
    const ids = level.flatMap((b) => b.content ?? []);
    await loadByIds(
      ids.filter((id) => !blocks.has(id)),
      blocks,
    );
    level = ids
      .map((id) => blocks.get(id))
      .filter((b): b is Block => !!b && CONTAINER_TYPES.has(b.type));
  }

  return {
    id: pageId,
    title: textOf(page).trim(),
    decks: toggles
      .map((t) => readToggle(t, blocks))
      .filter((d) => d.lines.length || d.rows.length),
  };
}
