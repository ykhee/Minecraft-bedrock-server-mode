// 거래 기록 표시 도우미 (마인크래프트 API를 쓰지 않아요)

export type LogKind = "송금" | "판매" | "구매" | "땅 구매" | "땅 포기" | "관리자";

export interface LogEntry {
  /** 기록한 때 (1970년부터 밀리초) */
  t: number;
  k: LogKind;
  /** 관련된 사람 이름들 (검색용) */
  who: string[];
  /** 내용 */
  m: string;
}

/** 한국 시간(UTC+9)으로 "12/05 14:03" */
export function kstTime(ms: number): string {
  const d = new Date(ms + 9 * 3600 * 1000);
  const p = (n: number) => (n < 10 ? "0" + n : "" + n);
  return `${p(d.getUTCMonth() + 1)}/${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

export function logLine(e: LogEntry): string {
  return `§7${kstTime(e.t)}§r [${e.k}] ${e.m}`;
}

/** 오래된 것을 버리고 최근 max개만 남겨요 */
export function trimLog(entries: LogEntry[], max: number): LogEntry[] {
  return entries.length > max ? entries.slice(entries.length - max) : entries;
}
