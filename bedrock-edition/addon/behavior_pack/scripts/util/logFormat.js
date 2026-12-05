// 거래 기록 표시 도우미 (마인크래프트 API를 쓰지 않아요)
/** 한국 시간(UTC+9)으로 "12/05 14:03" */
export function kstTime(ms) {
    const d = new Date(ms + 9 * 3600 * 1000);
    const p = (n) => (n < 10 ? "0" + n : "" + n);
    return `${p(d.getUTCMonth() + 1)}/${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}
export function logLine(e) {
    return `§7${kstTime(e.t)}§r [${e.k}] ${e.m}`;
}
/** 오래된 것을 버리고 최근 max개만 남겨요 */
export function trimLog(entries, max) {
    return entries.length > max ? entries.slice(entries.length - max) : entries;
}
