// 상점 NPC를 누르거나 치면 상점이 열려요.
import { system, world } from "@minecraft/server";
import { NPC_TYPE, shopTag } from "../config.js";
import { runExclusive } from "../util/forms.js";
import { openBuyShop, openSellShop, openSpecialShop } from "./shops.js";
function openShopFor(player, npc) {
    if (!player.isValid || !npc.isValid)
        return;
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
        system.run(() => openShopFor(player, npc));
    });
    // 치기 (폰에서 화면을 톡 누르면 공격이 되는 경우)
    world.afterEvents.entityHitEntity.subscribe((ev) => {
        if (ev.hitEntity.typeId !== NPC_TYPE)
            return;
        if (ev.damagingEntity.typeId !== "minecraft:player")
            return;
        openShopFor(ev.damagingEntity, ev.hitEntity);
    });
    // NPC는 어떤 방법으로도 다치지 않아요 (엔티티 설정에도 막혀 있어요)
    world.beforeEvents.entityHurt.subscribe((ev) => {
        if (ev.hurtEntity.typeId === NPC_TYPE)
            ev.cancel = true;
    });
}
