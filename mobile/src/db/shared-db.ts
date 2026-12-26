import type { SQLiteDatabase } from "expo-sqlite";
import { createContext, useContext, useEffect } from "react";
import { Platform } from "react-native";

// 브라우저에서는 단어 저장소(SQLite)를 한 탭만 열 수 있습니다(저장 공간을 통째로 잠금).
// 그래서 처음 연 탭(주인)만 저장소를 열고, 다른 탭은 SQL 을 주인 탭에 보내 결과를 받아 씁니다.
// 주인 탭을 닫으면 기다리던 탭 하나가 잠금을 받아 새 주인이 됩니다. 폰 앱은 늘 주인입니다
const CHANNEL = "vocanism-db";
export const DB_LOCK = "vocanism-db";
// 다른 탭의 트랜잭션이 이 시간 동안 아무 요청이 없으면(탭이 닫힘 등) 되돌리고 풉니다
const TX_IDLE_MS = 15_000;
// 주인 탭이 이 시간 안에 답이 없으면(잠든 탭 등) 요청을 실패로 돌립니다
const REPLY_MS = 20_000;

type Method = "getAllAsync" | "getFirstAsync" | "runAsync" | "execAsync";
type Query = (sql: string, params: unknown[]) => Promise<unknown>;
type Message =
  | { kind: "hello" }
  | { kind: "owner"; tab: string; file: string; path: string }
  | {
      kind: "call";
      id: string;
      tx?: string;
      method: Method | "begin" | "commit" | "rollback";
      sql?: string;
      params?: unknown[];
    }
  | { kind: "reply"; id: string; ok: boolean; value?: unknown; error?: string }
  | { kind: "changed"; from: string };

export const multiTab =
  Platform.OS === "web" &&
  typeof navigator !== "undefined" &&
  !!navigator.locks &&
  typeof BroadcastChannel !== "undefined";
const TAB = Math.random().toString(36).slice(2);
let seq = 0;
const nextId = () => `${TAB}:${++seq}`;
const WRITES = new Set<string>(["runAsync", "execAsync", "commit"]);
const GONE_TX = "저장이 중간에 끊겼어요. 다시 해 주세요";

const DbContext = createContext<SQLiteDatabase | null>(null);
export const DbProvider = DbContext.Provider;
export function useDb() {
  const db = useContext(DbContext);
  if (!db) throw new Error("useDb 는 DbProvider 안에서만 씁니다");
  return db;
}

// 앞의 일이 끝나야 다음 일을 하는 줄. 트랜잭션끼리 겹치지 않게 씁니다
function makeQueue() {
  let tail = Promise.resolve();
  return () => {
    let release!: () => void;
    const mine = new Promise<void>((r) => (release = r));
    const wait = tail;
    tail = tail.then(() => mine);
    return wait.then(() => release);
  };
}

// 다른 탭이 저장소를 바꿨다는 알림. 화면은 useOtherTabWrites 로 받습니다
const changeListeners = new Set<() => void>();
const notifyChanged = (from: string) => {
  if (from !== TAB) changeListeners.forEach((l) => l());
};

// 주인 탭: 다른 탭의 요청을 받아 실행하고, 이 탭 화면에는 트랜잭션이 겹치지 않게 감싼 저장소를 돌려줍니다
export function serveDatabase(db: SQLiteDatabase, file: string) {
  if (!multiTab) return { db, close: () => undefined };
  const channel = new BroadcastChannel(CHANNEL);
  const take = makeQueue();
  // 다른 탭 트랜잭션이 잡고 있는 동안에는 이 탭의 단건 요청도 기다립니다
  let remoteTx: string | null = null;
  const txs = new Map<string, { release: () => void; timer: number }>();
  // 바뀜 알림은 잠깐 모아서 한 번만 보냅니다(동기화처럼 줄이 많이 바뀔 때)
  // 다른 탭이 쓴 것이면 이 탭 화면에도 알립니다
  let changeTimer: number | undefined;
  let byOtherTab = false;
  const changed = (otherTab = false) => {
    byOtherTab ||= otherTab;
    if (changeTimer !== undefined) return;
    changeTimer = window.setTimeout(() => {
      changeTimer = undefined;
      channel.postMessage({ kind: "changed", from: TAB } satisfies Message);
      if (byOtherTab) notifyChanged("");
      byOtherTab = false;
    }, 300);
  };
  const announce = () =>
    channel.postMessage({
      kind: "owner",
      tab: TAB,
      file,
      path: db.databasePath,
    } satisfies Message);

  const endTx = async (tx: string, sql: "COMMIT" | "ROLLBACK") => {
    const held = txs.get(tx);
    if (!held) throw new Error(GONE_TX);
    txs.delete(tx);
    clearTimeout(held.timer);
    try {
      await db.execAsync(sql);
    } catch (e) {
      // COMMIT 이 실패하면 거래가 열린 채 남아 다른 탭의 쓰기가 그 안에 쌓이므로 되돌립니다
      // (이 탭의 withTransactionAsync 는 expo-sqlite 가 같은 일을 함)
      if (sql === "COMMIT") await db.execAsync("ROLLBACK").catch(() => undefined);
      throw e;
    } finally {
      remoteTx = null;
      held.release();
    }
  };
  const idle = (tx: string) =>
    window.setTimeout(
      () => endTx(tx, "ROLLBACK").catch(() => undefined),
      TX_IDLE_MS,
    );

  const run = async (m: Extract<Message, { kind: "call" }>) => {
    if (m.method === "begin") {
      const release = await take();
      try {
        await db.execAsync("BEGIN");
      } catch (e) {
        release();
        throw e;
      }
      remoteTx = m.tx!;
      txs.set(m.tx!, { release, timer: idle(m.tx!) });
      return null;
    }
    if (m.method === "commit" || m.method === "rollback") {
      await endTx(m.tx!, m.method === "commit" ? "COMMIT" : "ROLLBACK");
      return null;
    }
    const method = m.method;
    const call = async () => {
      if (method === "execAsync") return db.execAsync(m.sql!);
      if (method === "runAsync") {
        // 실행 결과는 탭 사이로 못 넘기는 객체라 숫자만 보냅니다
        const r = await db.runAsync(m.sql!, (m.params ?? []) as never[]);
        return { lastInsertRowId: r.lastInsertRowId, changes: r.changes };
      }
      return (db[method] as Query).call(db, m.sql!, m.params ?? []);
    };
    if (m.tx) {
      // 시간이 지나 되돌린 트랜잭션의 요청을 따로 실행하면 반쪽만 저장되므로 거절합니다
      const held = txs.get(m.tx);
      if (!held) throw new Error(GONE_TX);
      clearTimeout(held.timer);
      held.timer = idle(m.tx);
      return call();
    }
    const release = await take();
    try {
      return await call();
    } finally {
      release();
    }
  };

  channel.onmessage = async ({ data }: MessageEvent<Message>) => {
    if (data.kind === "hello") return announce();
    if (data.kind === "changed") return notifyChanged(data.from);
    if (data.kind !== "call") return;
    try {
      const value = await run(data);
      channel.postMessage({
        kind: "reply",
        id: data.id,
        ok: true,
        value,
      } satisfies Message);
      // 트랜잭션 안의 쓰기는 끝(commit)에서 한 번만 알립니다
      if (WRITES.has(data.method) && !data.tx) changed(true);
      if (data.method === "commit") changed(true);
    } catch (e) {
      channel.postMessage({
        kind: "reply",
        id: data.id,
        ok: false,
        error: e instanceof Error ? e.message : String(e),
      } satisfies Message);
    }
  };
  announce();

  // 이 탭 화면이 쓰는 저장소: 트랜잭션은 줄을 서고, 다른 탭 트랜잭션 중에는 단건도 기다립니다
  const local = new Proxy(db, {
    get(target, key) {
      if (key === "withTransactionAsync")
        return async (task: () => Promise<void>) => {
          const release = await take();
          try {
            await target.withTransactionAsync(task);
            changed();
          } finally {
            release();
          }
        };
      const value = Reflect.get(target, key, target);
      if (typeof value !== "function") return value;
      if (
        !WRITES.has(String(key)) &&
        key !== "getAllAsync" &&
        key !== "getFirstAsync"
      )
        return value.bind(target);
      return async (...args: unknown[]) => {
        const release = remoteTx ? await take() : null;
        try {
          return await value.apply(target, args);
        } finally {
          release?.();
          if (WRITES.has(String(key))) changed();
        }
      };
    },
  });
  return { db: local, close: () => channel.close() };
}

// 주인이 아닌 탭: 주인 탭이 알려 준 저장소 이름. 주인이 바뀌거나 계정을 바꾸면 다시 옵니다
export type Owner = { tab: string; file: string; path: string };
export function watchOwner(onOwner: (owner: Owner) => void) {
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = ({ data }: MessageEvent<Message>) => {
    if (data.kind === "owner")
      onOwner({ tab: data.tab, file: data.file, path: data.path });
    if (data.kind === "changed") notifyChanged(data.from);
  };
  channel.postMessage({ kind: "hello" } satisfies Message);
  return () => channel.close();
}

// 주인이 아닌 탭이 쓰는 저장소. 앱이 쓰는 함수(조회·실행·트랜잭션)만 주인 탭에 보내 처리합니다.
// 주인이 바뀌면 새로 만들고, 앞 주인에게 보내 답을 못 받은 요청은 실패로 돌립니다(두 번 실행되지 않게)
export function remoteDatabase(path: string) {
  const channel = new BroadcastChannel(CHANNEL);
  const pending = new Map<
    string,
    {
      resolve: (v: unknown) => void;
      reject: (e: Error) => void;
      timer: number;
    }
  >();
  const take = makeQueue();
  let tx: string | undefined;

  const settle = (id: string, error?: string, value?: unknown) => {
    const p = pending.get(id);
    if (!p) return;
    pending.delete(id);
    clearTimeout(p.timer);
    if (error === undefined) p.resolve(value);
    else p.reject(new Error(error));
  };
  channel.onmessage = ({ data }: MessageEvent<Message>) => {
    if (data.kind === "reply")
      settle(data.id, data.ok ? undefined : data.error, data.value);
  };

  const send = (
    method: Extract<Message, { kind: "call" }>["method"],
    sql?: string,
    params?: unknown[],
    inTx = tx,
  ) =>
    new Promise<unknown>((resolve, reject) => {
      const message: Message = {
        kind: "call",
        id: nextId(),
        tx: inTx,
        method,
        sql,
        params,
      };
      const timer = window.setTimeout(
        () =>
          settle(
            message.id,
            "저장소를 연 다른 탭이 답하지 않아요. 그 탭을 열거나 닫아 주세요",
          ),
        REPLY_MS,
      );
      pending.set(message.id, { resolve, reject, timer });
      channel.postMessage(message);
    });

  // 바인딩 값은 (sql, a, b) 또는 (sql, [a, b]) 둘 다 받습니다
  const flat = (params: unknown[]) =>
    params.length === 1 && Array.isArray(params[0]) ? params[0] : params;

  const db = {
    databasePath: path,
    getAllAsync: (sql: string, ...params: unknown[]) =>
      send("getAllAsync", sql, flat(params)),
    getFirstAsync: (sql: string, ...params: unknown[]) =>
      send("getFirstAsync", sql, flat(params)),
    runAsync: (sql: string, ...params: unknown[]) =>
      send("runAsync", sql, flat(params)),
    execAsync: (sql: string) => send("execAsync", sql),
    withTransactionAsync: async (task: () => Promise<void>) => {
      const release = await take();
      const id = nextId();
      try {
        await send("begin", undefined, undefined, id);
        tx = id;
        try {
          await task();
        } catch (e) {
          tx = undefined;
          await send("rollback", undefined, undefined, id).catch(
            () => undefined,
          );
          throw e;
        }
        tx = undefined;
        await send("commit", undefined, undefined, id);
      } finally {
        tx = undefined;
        release();
      }
    },
    closeAsync: async () => {
      channel.close();
      for (const id of [...pending.keys()])
        settle(id, "저장소를 연 탭이 바뀌었어요. 다시 해 주세요");
    },
  };
  return db as unknown as SQLiteDatabase;
}

// 화면이 쓰는 저장소 겉면. 안쪽(직접 연 저장소 또는 주인 탭에 보내는 저장소)을 바꿔 끼워도 화면은 그대로라,
// 주인 탭이 닫혀 이 탭이 주인이 돼도 보던 화면이 이어집니다. 안쪽이 없는 동안의 요청은 기다립니다
export function switchableDatabase() {
  let inner: SQLiteDatabase | null = null;
  let closed = false;
  let waiting: (() => void)[] = [];
  const wake = () => {
    waiting.forEach((w) => w());
    waiting = [];
  };
  const ready = async () => {
    while (!inner) {
      if (closed) throw new Error("다른 계정으로 바뀌어 멈췄어요");
      await new Promise<void>((r) => waiting.push(r));
    }
    return inner;
  };
  const db = {
    get databasePath() {
      return inner?.databasePath ?? "";
    },
    getAllAsync: async (sql: string, ...params: unknown[]) =>
      (await ready()).getAllAsync(sql, ...(params as never[])),
    getFirstAsync: async (sql: string, ...params: unknown[]) =>
      (await ready()).getFirstAsync(sql, ...(params as never[])),
    runAsync: async (sql: string, ...params: unknown[]) =>
      (await ready()).runAsync(sql, ...(params as never[])),
    execAsync: async (sql: string) => (await ready()).execAsync(sql),
    withTransactionAsync: async (task: () => Promise<void>) =>
      (await ready()).withTransactionAsync(task),
  };
  return {
    db: db as unknown as SQLiteDatabase,
    use(next: SQLiteDatabase | null) {
      inner = next;
      if (next) wake();
    },
    // 계정이 바뀌어 더는 쓰지 않을 때. 기다리던 일이 매달려 있으면 다음 계정의 맞추기가 시작되지 못합니다
    close() {
      closed = true;
      inner = null;
      wake();
    },
  };
}

// 여러 탭이 같은 일(서버 동기화·Notion 가져오기)을 동시에 하지 않게 한 탭씩 차례로 돌립니다
export function oneTabAtATime<T>(name: string, task: () => Promise<T>) {
  if (!multiTab) return task();
  return navigator.locks.request(`vocanism-${name}`, task) as Promise<T>;
}

// 다른 탭이 저장소를 바꿨으면 이 탭으로 돌아왔을 때 reload 를 부릅니다(첫 화면·섬의 숫자)
export function useOtherTabWrites(reload: () => void) {
  useEffect(() => {
    if (!multiTab) return;
    let dirty = false;
    const mark = () => {
      if (document.visibilityState === "visible") reload();
      else dirty = true;
    };
    const back = () => {
      if (document.visibilityState !== "visible" || !dirty) return;
      dirty = false;
      reload();
    };
    changeListeners.add(mark);
    document.addEventListener("visibilitychange", back);
    return () => {
      changeListeners.delete(mark);
      document.removeEventListener("visibilitychange", back);
    };
  }, [reload]);
}
