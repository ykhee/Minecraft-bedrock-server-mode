// 가이드북 글자를 모두 검정색으로 바꿔요. 굵게(§l)·기울임(§o)은 그대로 두고, 색 코드만 검정(§0)으로 바꿔요.
/** 색 코드(§0~§9, §a~§v 중 서식 코드 k·l·o·r 제외)를 검정으로, §r 뒤와 줄마다 검정을 다시 붙여요 */
export function blackText(s) {
    if (!s)
        return s;
    const body = s
        .replace(/§[0-9a-jmnpqs-v]/g, "§0")
        .replace(/§r/g, "§r§0")
        .replace(/\n/g, "\n§0");
    return "§0" + body;
}
