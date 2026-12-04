// 죽었을 때 처리
// 1) 인벤토리 저장권: 게임 규칙 keepInventory를 켜 두고, 저장권이 없으면 스크립트가 원래 게임처럼 물건과 경험치를 떨어뜨려요.
// 2) 충전된 크리퍼 폭발로 죽은 플레이어는 플레이어 머리를 떨어뜨려요.
import { EntityComponentTypes, EntityDamageCause, EquipmentSlot, ItemComponentTypes, ItemStack, system, world, } from "@minecraft/server";
import { SPECIAL_ITEMS } from "../data/prices.js";
import { countItems, inventoryOf, removeItems } from "../util/inventory.js";
const TICKET_ID = SPECIAL_ITEMS.inventoryTicket.id;
function hasVanishing(stack) {
    try {
        return !!stack.getComponent(ItemComponentTypes.Enchantable)?.hasEnchantment("minecraft:vanishing");
    }
    catch {
        return false;
    }
}
/** 원래 게임처럼 물건을 떨어뜨리고 경험치를 잃어요 */
function dropEverything(player, where) {
    const dim = player.dimension;
    const drop = (stack) => {
        if (!stack || hasVanishing(stack))
            return;
        try {
            dim.spawnItem(stack, where);
        }
        catch {
            // 월드 밖(공허)이면 사라져요
        }
    };
    const inv = inventoryOf(player);
    if (inv) {
        for (let i = 0; i < inv.size; i++) {
            const s = inv.getItem(i);
            if (s) {
                drop(s);
                inv.setItem(i, undefined);
            }
        }
    }
    const eq = player.getComponent(EntityComponentTypes.Equippable);
    if (eq) {
        for (const slot of [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet, EquipmentSlot.Offhand]) {
            const s = eq.getEquipment(slot);
            if (s) {
                drop(s);
                eq.setEquipment(slot, undefined);
            }
        }
    }
    // 경험치: 원래 게임처럼 레벨 × 7 (최대 100)만 떨어뜨려요.
    const xp = Math.min(100, player.level * 7);
    player.resetLevel();
    if (xp > 0) {
        try {
            dim.spawnXp(where, xp);
        }
        catch {
            // 무시
        }
    }
}
const chargedBlasts = [];
export function setupDeathHandling() {
    // 충전된 크리퍼 폭발 기록
    world.beforeEvents.explosion.subscribe((ev) => {
        const src = ev.source;
        if (!src || src.typeId !== "minecraft:creeper")
            return;
        if (!src.hasComponent(EntityComponentTypes.IsCharged))
            return;
        chargedBlasts.push({ dimId: ev.dimension.id, at: { ...src.location }, tick: system.currentTick });
        if (chargedBlasts.length > 20)
            chargedBlasts.shift();
    });
    world.afterEvents.entityDie.subscribe((ev) => {
        const dead = ev.deadEntity;
        if (dead.typeId !== "minecraft:player")
            return;
        const player = dead;
        const where = { ...player.location };
        // 플레이어 머리
        if (ev.damageSource.cause === EntityDamageCause.entityExplosion) {
            const now = system.currentTick;
            const dimId = player.dimension.id;
            const hit = chargedBlasts.some((b) => b.dimId === dimId && now - b.tick <= 5 && Math.hypot(b.at.x - where.x, b.at.y - where.y, b.at.z - where.z) <= 12);
            const src = ev.damageSource.damagingEntity;
            let chargedSource = false;
            try {
                chargedSource = !!src && src.isValid && src.typeId === "minecraft:creeper" && src.hasComponent(EntityComponentTypes.IsCharged);
            }
            catch {
                chargedSource = false;
            }
            if (hit || chargedSource) {
                try {
                    player.dimension.spawnItem(new ItemStack("minecraft:player_head", 1), where);
                }
                catch {
                    // 무시
                }
            }
        }
        // 인벤토리 저장권
        const tickets = countItems(player, (s) => s.typeId === TICKET_ID);
        if (tickets > 0) {
            removeItems(player, (s) => s.typeId === TICKET_ID, 1);
            player.sendMessage(`§a인벤토리 저장권 1장을 써서 물건과 경험치를 지켰어요. §7(남은 저장권 ${tickets - 1}장)`);
            return;
        }
        dropEverything(player, where);
    });
}
