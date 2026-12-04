// 폼(화면 창) 도우미
import { system } from "@minecraft/server";
import { ActionFormData, FormCancelationReason, ModalFormData } from "@minecraft/server-ui";
/** 플레이어에게 폼을 보여줘요. 채팅창이 열려 있으면(UserBusy) 닫힐 때까지 잠깐씩 기다렸다가 다시 보여줘요. */
export async function showForm(player, form) {
    for (let tries = 0; tries < 60; tries++) {
        if (!player.isValid)
            return undefined;
        let res;
        try {
            res = await form.show(player);
        }
        catch {
            return undefined;
        }
        if (res.canceled && res.cancelationReason === FormCancelationReason.UserBusy) {
            await system.waitTicks(5);
            continue;
        }
        return res;
    }
    return undefined;
}
/** 버튼 목록 메뉴. 고른 버튼 번호를 돌려주고, 닫으면 undefined */
export async function menu(player, title, body, buttons) {
    const form = new ActionFormData().title(title);
    if (body)
        form.body(body);
    for (const b of buttons) {
        if (typeof b === "string")
            form.button(b);
        else if (b.icon)
            form.button(b.text, b.icon);
        else
            form.button(b.text);
    }
    const res = await showForm(player, form);
    if (!res || res.canceled || res.selection === undefined)
        return undefined;
    return res.selection;
}
/** 확인 창: [확인] 을 누르면 true */
export async function confirm(player, title, body, yes = "§2확인", no = "취소") {
    const sel = await menu(player, title, body, [yes, no]);
    return sel === 0;
}
/** 안내 창 (버튼 하나) */
export async function notice(player, title, body, button = "확인") {
    await menu(player, title, body, [button]);
}
/** 수량 고르기 슬라이더. 고른 수를 돌려주고, 닫으면 undefined */
export async function askAmount(player, title, label, max, defaultValue = 1) {
    if (max <= 1)
        return max === 1 ? 1 : undefined;
    const form = new ModalFormData()
        .title(title)
        .slider(label, 1, max, { valueStep: 1, defaultValue: Math.min(Math.max(1, defaultValue), max) })
        .submitButton("다음");
    const res = await showForm(player, form);
    if (!res || res.canceled || !res.formValues)
        return undefined;
    const v = res.formValues.find((x) => typeof x === "number");
    if (typeof v !== "number")
        return undefined;
    return Math.min(max, Math.max(1, Math.round(v)));
}
/** 글자 입력. 입력한 글자를 돌려주고, 닫으면 undefined */
export async function askText(player, title, label, placeholder, defaultValue = "") {
    const form = new ModalFormData()
        .title(title)
        .textField(label, placeholder, { defaultValue })
        .submitButton("확인");
    const res = await showForm(player, form);
    if (!res || res.canceled || !res.formValues)
        return undefined;
    const v = res.formValues.find((x) => typeof x === "string");
    return typeof v === "string" ? v.trim() : undefined;
}
/** 한 사람이 폼을 여러 개 동시에 열지 않도록 막는 표시 */
const busy = new Set();
/** 폼 흐름을 한 번에 하나만 실행해요 (NPC를 여러 번 눌러도 창이 겹치지 않게) */
export function runExclusive(player, flow) {
    if (busy.has(player.id))
        return;
    busy.add(player.id);
    flow()
        .catch((e) => console.warn("[econ] 폼 오류: " + e))
        .finally(() => busy.delete(player.id));
}
