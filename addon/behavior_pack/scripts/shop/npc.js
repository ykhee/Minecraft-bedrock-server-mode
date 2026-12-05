// 상점 NPC를 누르거나 치면 상점이 열려요.
// 운영자가 웅크린 채로 특별 상점 주인을 누르거나 치면 상점 대신 관리자 메뉴가 열려요 (게임 안 어디에도 안내하지 않아요).
import { PlayerPermissionLevel, system, world } from "@minecraft/server";
import { openAdmin } from "../admin.js";
import { NPC_TYPE, shopTag } from "../config.js";
import { runExclusive } from "../util/forms.js";
import { openBuyShop, openSellShop, openSpecialShop } from "./shops.js";
function isOperator(player) {
    try {
        return player.playerPermissionLevel === PlayerPermissionLevel.Operator;
    }
    catch {
        return false;
    }
}
function openShopFor(player, npc, sneaking) {
    if (!player.isValid || !npc.isValid)
        return;
    if (sneaking && npc.hasTag(shopTag("special")) && isOperator(player)) {
        openAdmin(player);
        return;
    }
    let flow;
    if (npc.hasTag(shopTag("special")))
        flow = openSpecialShop;
    else if (npc.hasTag(shopTag("buy")))
        flow = openBuyShop;
    else if (npc.hasTag(shopTag("sell")))
        flow = openSellShop;
    if (!flow)
        return;
    const f = flow;
    runExclusive(player, () => f(player));
}
export function setupShopNpcs() {
    // 누르기 (PC 우클릭, 폰의 '상점 열기' 버튼)
    world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
        if (ev.target.typeId !== NPC_TYPE)
            return;
        ev.cancel = true;
        const player = ev.player;
        const npc = ev.target;
        const sneaking = player.isSneaking;
        system.run(() => openShopFor(player, npc, sneaking));
    });
    // 치기 (폰에서 화면을 톡 누르면 공격이 되는 경우)
    world.afterEvents.entityHitEntity.subscribe((ev) => {
        if (ev.hitEntity.typeId !== NPC_TYPE)
            return;
        if (ev.damagingEntity.typeId !== "minecraft:player")
            return;
        const player = ev.damagingEntity;
        openShopFor(player, ev.hitEntity, player.isSneaking);
    });
    // NPC는 어떤 방법으로도 다치지 않아요 (엔티티 설정에도 막혀 있어요)
    world.beforeEvents.entityHurt.subscribe((ev) => {
        if (ev.hurtEntity.typeId === NPC_TYPE)
            ev.cancel = true;
    });
}
