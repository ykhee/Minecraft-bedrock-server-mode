// 거래 기록: 송금·상점·땅·관리자 돈 변경을 월드에 최근 300개까지 저장해요.
import { world } from "@minecraft/server";
import { LogEntry, LogKind, trimLog } from "./util/logFormat.js";

const COUNT = "econ:log_n";
const chunkKey = (i: number) => "econ:log_" + i;
/** 한 칸에 담는 글자 수 (한글이 3바이트라도 32KB 한도를 넘지 않게) */
const CHUNK = 8000;
const MAX = 300;

let cache: LogEntry[] | undefined;

function load(): LogEntry[] {
  if (cache) return cache;
  cache = [];
  const n = world.getDynamicProperty(COUNT);
  if (typeof n !== "number" || n <= 0) return cache;
  let json = "";
  for (let i = 0; i < n; i++) {
    const part = world.getDynamicProperty(chunkKey(i));
    if (typeof part === "string") json += part;
  }
  try {
    const arr = JSON.parse(json);
    if (Array.isArray(arr)) {
      cache = arr.filter(
        (e): e is LogEntry => !!e && typeof e.t === "number" && typeof e.k === "string" && typeof e.m === "string" && Array.isArray(e.who),
      );
    }
  } catch (e) {
    console.warn("[econ] 거래 기록을 읽지 못했어요: " + e);
  }
  return cache;
}

function save(entries: LogEntry[]): void {
  const json = JSON.stringify(entries);
  const old = world.getDynamicProperty(COUNT);
  const parts: string[] = [];
  for (let i = 0; i < json.length; i += CHUNK) parts.push(json.slice(i, i + CHUNK));
  for (let i = 0; i < parts.length; i++) world.setDynamicProperty(chunkKey(i), parts[i]);
  if (typeof old === "number") for (let i = parts.length; i < old; i++) world.setDynamicProperty(chunkKey(i), undefined);
  world.setDynamicProperty(COUNT, parts.length);
}

/** 기록을 하나 남겨요. 실패해도 게임은 계속돼요. */
export function addLog(kind: LogKind, who: string[], message: string): void {
  try {
    const entries = load();
    entries.push({ t: Date.now(), k: kind, who, m: message });
    cache = trimLog(entries, MAX);
    save(cache);
  } catch (e) {
    console.warn("[econ] 거래 기록 저장 실패: " + e);
  }
}

/** 최근 기록 (새것부터). name을 주면 그 사람과 관련된 것만 */
export function recentLogs(limit: number, name?: string): LogEntry[] {
  const all = load();
  const out: LogEntry[] = [];
  for (let i = all.length - 1; i >= 0 && out.length < limit; i--) {
    if (!name || all[i].who.includes(name)) out.push(all[i]);
  }
  return out;
}
