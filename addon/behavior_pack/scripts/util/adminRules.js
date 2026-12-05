// 관리자 목록 규칙 (마인크래프트 API를 쓰지 않아요)
/** 닉네임이 목록에 있는지 (대소문자 구분 없음) */
export function nameIn(list, name) {
    const n = name.toLowerCase();
    return list.some((x) => x.toLowerCase() === n);
}
/**
 * 1초마다 접속한 사람마다 한 번씩 정해요.
 * - 목록에 없는 사람의 태그는 지워요.
 * - 목록에 있는 사람이 태그를 새로 받으면 관리자(on)가 돼요.
 * - 관리자(on)의 태그가 메뉴가 아닌 방법으로 빠지면 다시 붙여요.
 * - 접속하지 않은 동안 메뉴로 뺀 사람(pending)은 접속하면 태그를 지워요.
 */
export function decideAdmin(listed, hasTag, state) {
    if (!listed)
        return hasTag ? { tag: "remove", state, event: "not_listed" } : { tag: "keep", state };
    if (state === "pending")
        return { tag: hasTag ? "remove" : "keep", state: "off", event: "removed" };
    if (hasTag && state !== "on")
        return { tag: "keep", state: "on", event: "granted" };
    if (!hasTag && state === "on")
        return { tag: "add", state: "on", event: "restored" };
    return { tag: "keep", state };
}
