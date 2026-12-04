// 귀환권: 처음 3초 꾹 누르면 그 자리를 저장, 저장된 귀환권을 1.5초 꾹 누르면 그곳으로 이동 (1회용)
// 아이템은 '음식'처럼 꾹 눌러 쓰는 방식이에요. 다 쓰면 게임이 1장을 없애고, 이 스크립트가 결과를 처리해요.
import { ItemStack, system, world } from "@minecraft/server";
import { ITEM_PROP } from "../config.js";
import { SAVED_RETURN_TICKET_ID, SPECIAL_ITEMS } from "../data/prices.js";
import { clearActionBarOverride, flashActionBar } from "../money.js";
import { dimName, xyz } from "../util/format.js";
import { giveStack } from "../util/inventory.js";
const UNSAVED_ID = SPECIAL_ITEMS.returnTicket.id;
const SAVE_SECONDS = 3;
const USE_SECONDS = 1.5;
/** 이만큼 넘게 움직이면 취소 */
const MOVE_LIMIT = 0.6;
const using = new Map();
function isTicket(typeId) {
    return typeId === UNSAVED_ID || typeId === SAVED_RETURN_TICKET_ID;
}
function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
function bar(ratio) {
    const n = 10;
    const filled = Math.max(0, Math.min(n, Math.round(ratio * n)));
    return "§a" + "|".repeat(filled) + "§8" + "|".repeat(n - filled);
}
/** 저장된 귀환권 만들기 */
export function makeSavedTicket(dimId, pos) {
    const stack = new ItemStack(SAVED_RETURN_TICKET_ID, 1);
    const p = { x: Math.floor(pos.x) + 0.5, y: Math.floor(pos.y + 0.001), z: Math.floor(pos.z) + 0.5 };
    stack.setDynamicProperty(ITEM_PROP.ticketDim, dimId);
    stack.setDynamicProperty(ITEM_PROP.ticketPos, p);
    stack.setLore([
        `§7저장 위치: §f${dimName(dimId)} ${xyz(p)}`,
        "§71.5초 꾹 누르면 이곳으로 이동해요 (1회용)",
    ]);
    return stack;
}
function readSaved(stack) {
    const d = stack.getDynamicProperty(ITEM_PROP.ticketDim);
    const p = stack.getDynamicProperty(ITEM_PROP.ticketPos);
    if (typeof d !== "string" || typeof p !== "object" || p === null)
        return undefined;
    return { dimId: d, pos: p };
}
function refund(player, st, reason) {
    const back = st.stack.clone();
    back.amount = 1;
    giveStack(player, back);
    player.sendMessage(`§e${reason} 귀환권은 돌려드렸어요.`);
}
function onComplete(player, used, st) {
    clearActionBarOverride(player);
    const state = st ?? {
        typeId: used.typeId,
        start: player.location,
        dimId: player.dimension.id,
        startTick: system.currentTick,
        stack: used,
        moved: false,
    };
    if (state.moved || dist(state.start, player.location) > MOVE_LIMIT || state.dimId !== player.dimension.id) {
        refund(player, state, "움직여서 취소됐어요.");
        return;
    }
    if (used.typeId === UNSAVED_ID) {
        const saved = makeSavedTicket(player.dimension.id, player.location);
        giveStack(player, saved);
        const info = readSaved(saved);
        player.sendMessage(`§a귀환 지점을 저장했어요: ${dimName(info.dimId)} ${xyz(info.pos)}`);
        player.playSound("random.orb");
        return;
    }
    // 저장된 귀환권: 그 자리로 이동
    const info = readSaved(state.stack) ?? readSaved(used);
    if (!info) {
        refund(player, state, "저장된 위치를 읽지 못했어요.");
        return;
    }
    try {
        const dim = world.getDimension(info.dimId);
        player.teleport(info.pos, { dimension: dim });
        player.sendMessage(`§a귀환했어요: ${dimName(info.dimId)} ${xyz(info.pos)}`);
        system.runTimeout(() => {
            if (player.isValid)
                player.playSound("mob.endermen.portal");
        }, 2);
    }
    catch (e) {
        refund(player, state, "이동하지 못했어요.");
        console.warn("[econ] 귀환 실패: " + e);
    }
}
export function setupReturnTickets() {
    world.afterEvents.itemStartUse.subscribe((ev) => {
        if (!isTicket(ev.itemStack?.typeId))
            return;
        const p = ev.source;
        using.set(p.id, {
            typeId: ev.itemStack.typeId,
            start: { ...p.location },
            dimId: p.dimension.id,
            startTick: system.currentTick,
            stack: ev.itemStack.clone(),
            moved: false,
        });
    });
    world.afterEvents.itemStopUse.subscribe((ev) => {
        const player = ev.source;
        const st = using.get(player.id);
        if (!st)
            return;
        // 다 쓰기 전에 손을 뗐는지는 잠깐 뒤에 확인해요 (다 쓴 경우에도 이 이벤트가 먼저 올 수 있어서).
        system.runTimeout(() => {
            if (using.get(player.id) !== st)
                return;
            using.delete(player.id);
            if (player.isValid)
                flashActionBar(player, "§7귀환권 사용을 취소했어요.", 30);
        }, 3);
    });
    world.afterEvents.itemCompleteUse.subscribe((ev) => {
        if (!isTicket(ev.itemStack?.typeId))
            return;
        const player = ev.source;
        const used = ev.itemStack;
        const st = using.get(player.id);
        using.delete(player.id);
        // 아이템이 줄어든 뒤에 처리하도록 한 틱 미뤄요.
        system.run(() => {
            if (player.isValid)
                onComplete(player, used, st);
        });
    });
    // 진행 표시와 움직임 확인
    system.runInterval(() => {
        for (const [id, st] of using) {
            const player = world.getEntity(id);
            if (!player || !player.isValid) {
                using.delete(id);
                continue;
            }
            const total = st.typeId === UNSAVED_ID ? SAVE_SECONDS : USE_SECONDS;
            const elapsed = Math.min(total, (system.currentTick - st.startTick) / 20);
            if (!st.moved && (dist(st.start, player.location) > MOVE_LIMIT || player.dimension.id !== st.dimId)) {
                st.moved = true;
            }
            const label = st.typeId === UNSAVED_ID ? "귀환 지점 저장 중" : "귀환하는 중";
            const text = st.moved
                ? "§c움직여서 취소돼요. 손을 떼세요."
                : `§f${label} ${bar(elapsed / total)} §f${elapsed.toFixed(1)}/${total.toFixed(1)}초`;
            flashActionBar(player, text, 10);
        }
    }, 2);
}
