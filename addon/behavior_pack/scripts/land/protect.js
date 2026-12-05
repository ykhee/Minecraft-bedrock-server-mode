// 땅·스폰지역 보호
// - 남의 땅·스폰지역: 블록 부수기·놓기·상호작용, 양동이, 동물·주민·갑옷 거치대 등 공격·상호작용 막기
// - PvP: 공격자와 피해자가 둘 다 '누구의 땅도 아닌 곳' 또는 '공격자 본인의 땅'에 있을 때만
// - 폭발: 땅 밖에서 생긴 폭발·밖에서 불붙은 TNT는 땅 안을 부수지 않아요. 스폰지역 블록은 절대 안 부서져요.
// - TNT 카트: 땅 밖에서 들어오면 없애고 아이템을 땅 밖에 떨어뜨려요.
import { Direction, EntityComponentTypes, EntityDamageCause, ItemComponentTypes, ItemStack, system, world, } from "@minecraft/server";
import { ENTITY_PROP, NPC_TYPE } from "../config.js";
import { flashActionBar } from "../money.js";
import { nearestOutside } from "./geometry.js";
import { BUCKETS, INTERACTIVE_BLOCK, safeItemKind } from "./lists.js";
import { ALWAYS_ATTACKABLE, WILD, canUse, decodeZone, encodeZone, explosionMayAffect, pvpAllowed, } from "./rules.js";
import { allLands, getLand, zoneAt } from "./store.js";
import { LAND_TICKET_ID } from "./ticket.js";
/** 이 태그가 있는 플레이어는 보호를 받지 않고 무엇이든 할 수 있어요 (관리자용, /tag 명령어로 붙여요) */
export const ADMIN_TAG = "econ_admin";
const OVERWORLD = "minecraft:overworld";
const TNT = "minecraft:tnt";
const TNT_CART = "minecraft:tnt_minecart";
function isAdmin(p) {
    try {
        return p.hasTag(ADMIN_TAG);
    }
    catch {
        return false;
    }
}
function zoneOfEntity(e) {
    return zoneAt(e.dimension.id, e.location.x, e.location.z);
}
function mayUse(p, zone) {
    return canUse(zone, p.id, p.name) || isAdmin(p);
}
function faceOffset(face) {
    switch (face) {
        case Direction.North:
            return { x: 0, z: -1 };
        case Direction.South:
            return { x: 0, z: 1 };
        case Direction.West:
            return { x: -1, z: 0 };
        case Direction.East:
            return { x: 1, z: 0 };
        default:
            return { x: 0, z: 0 };
    }
}
// ── 안내 문구 (너무 자주 뜨지 않게) ─────────────────────────────
const lastWarn = new Map();
function warn(p, text) {
    const now = system.currentTick;
    if (now - (lastWarn.get(p.id) ?? -100) < 20)
        return;
    lastWarn.set(p.id, now);
    system.run(() => {
        if (p.isValid)
            flashActionBar(p, text, 40);
    });
}
function warnZone(p, zone) {
    if (zone.kind === "spawn")
        warn(p, "§c스폰지역에서는 블록과 물건을 건드릴 수 없어요.");
    else if (zone.kind === "land") {
        const owner = getLand(zone.land.id)?.ownerName ?? "다른 사람";
        warn(p, `§c${owner}님의 땅이에요. 허락받아야 쓸 수 있어요.`);
    }
}
// ── 블록 ────────────────────────────────────────────────────────
function isSafeItem(item) {
    if (!item)
        return false;
    const kind = safeItemKind(item.typeId);
    if (kind !== undefined)
        return kind;
    try {
        return item.hasComponent(ItemComponentTypes.Food);
    }
    catch {
        return false;
    }
}
function setupBlockProtection() {
    world.beforeEvents.playerBreakBlock.subscribe((ev) => {
        const p = ev.player;
        const b = ev.block;
        const zone = zoneAt(ev.dimension.id, b.x, b.z);
        if (mayUse(p, zone))
            return;
        ev.cancel = true;
        warnZone(p, zone);
    });
    world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
        const item = ev.itemStack;
        if (item?.typeId === LAND_TICKET_ID)
            return; // 땅 소유권은 따로 처리해요
        const p = ev.player;
        if (isAdmin(p))
            return;
        const b = ev.block;
        const dimId = b.dimension.id;
        const zone = zoneAt(dimId, b.x, b.z);
        if (!canUse(zone, p.id, p.name)) {
            // 먹기·읽기처럼 블록을 바꾸지 않는 물건은 막지 않아요 (상자·문 같은 블록은 빼고).
            if (isSafeItem(item) && !INTERACTIVE_BLOCK.test(b.typeId))
                return;
            ev.cancel = true;
            if (ev.isFirstEvent)
                warnZone(p, zone);
            return;
        }
        // 내가 쓸 수 있는 블록이어도, 바로 옆 칸이 남의 땅이면 그쪽에 놓을 수 없어요.
        if (item && !isSafeItem(item)) {
            const off = faceOffset(ev.blockFace);
            if (off.x === 0 && off.z === 0)
                return;
            const next = zoneAt(dimId, b.x + off.x, b.z + off.z);
            if (!canUse(next, p.id, p.name)) {
                ev.cancel = true;
                if (ev.isFirstEvent)
                    warnZone(p, next);
            }
        }
    });
    // 양동이로 물·용암을 뜨거나 붓기 (블록을 누르지 않고 쓰는 경우)
    world.beforeEvents.itemUse.subscribe((ev) => {
        if (!BUCKETS.has(ev.itemStack.typeId))
            return;
        const p = ev.source;
        if (isAdmin(p))
            return;
        let hit;
        try {
            hit = p.getBlockFromViewDirection({ includeLiquidBlocks: true, includePassableBlocks: true, maxDistance: 7 });
        }
        catch {
            return;
        }
        if (!hit)
            return;
        const dimId = p.dimension.id;
        const b = hit.block;
        const z1 = zoneAt(dimId, b.x, b.z);
        const off = faceOffset(hit.face);
        const z2 = zoneAt(dimId, b.x + off.x, b.z + off.z);
        const bad = !canUse(z1, p.id, p.name) ? z1 : !canUse(z2, p.id, p.name) ? z2 : undefined;
        if (!bad)
            return;
        ev.cancel = true;
        warnZone(p, bad);
    });
    // 위에서 막지 못하고 놓인 블록은 지워요.
    world.afterEvents.playerPlaceBlock.subscribe((ev) => {
        const p = ev.player;
        const b = ev.block;
        const zone = zoneAt(b.dimension.id, b.x, b.z);
        if (mayUse(p, zone))
            return;
        try {
            b.setType("minecraft:air");
        }
        catch {
            // 무시
        }
        warnZone(p, zone);
    });
}
// ── 엔티티 ──────────────────────────────────────────────────────
function isAlwaysAttackable(e) {
    if (ALWAYS_ATTACKABLE.has(e.typeId))
        return true;
    try {
        return !!e.getComponent(EntityComponentTypes.TypeFamily)?.hasTypeFamily("monster");
    }
    catch {
        return false;
    }
}
/** 피해를 준 플레이어 (직접, 화살 등 발사체, 길들인 동물) */
function playerBehind(src) {
    const e = src.damagingEntity;
    if (!e)
        return undefined;
    if (e.typeId === "minecraft:player")
        return e;
    try {
        const ownerId = e.getComponent(EntityComponentTypes.Tameable)?.tamedToPlayerId;
        if (ownerId) {
            const owner = world.getEntity(ownerId);
            if (owner && owner.typeId === "minecraft:player")
                return owner;
        }
    }
    catch {
        // 무시
    }
    return undefined;
}
function setupEntityProtection() {
    world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
        const t = ev.target;
        if (t.typeId === NPC_TYPE || t.typeId === "minecraft:player")
            return;
        const p = ev.player;
        const zone = zoneOfEntity(t);
        if (mayUse(p, zone))
            return;
        ev.cancel = true;
        warnZone(p, zone);
    });
    world.beforeEvents.entityHurt.subscribe((ev) => {
        const victim = ev.hurtEntity;
        if (victim.typeId === NPC_TYPE)
            return; // 상점 NPC는 따로 막아요
        const src = ev.damageSource;
        if (src.cause === EntityDamageCause.blockExplosion || src.cause === EntityDamageCause.entityExplosion) {
            if (!explosionMayHurt(victim, src))
                ev.cancel = true;
            return;
        }
        const attacker = playerBehind(src);
        if (!attacker || attacker.id === victim.id)
            return;
        const victimZone = zoneOfEntity(victim);
        if (victim.typeId === "minecraft:player") {
            if (!pvpAllowed(attacker.id, zoneOfEntity(attacker), victimZone)) {
                ev.cancel = true;
                if (src.damagingEntity === attacker)
                    warn(attacker, "§c여기서는 PvP를 할 수 없어요.");
            }
            return;
        }
        if (isAlwaysAttackable(victim))
            return;
        if (mayUse(attacker, victimZone))
            return;
        ev.cancel = true;
        if (src.damagingEntity === attacker)
            warnZone(attacker, victimZone);
    });
}
const blasts = [];
function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
function recordedOrigin(e) {
    if (e.typeId !== TNT && e.typeId !== TNT_CART)
        return undefined;
    try {
        const v = e.getDynamicProperty(ENTITY_PROP.origin);
        return typeof v === "string" ? decodeZone(v, allLands()) : undefined;
    }
    catch {
        return undefined;
    }
}
function explosionMayHurt(victim, src) {
    const dimId = victim.dimension.id;
    if (dimId !== OVERWORLD)
        return true;
    const zone = zoneOfEntity(victim);
    if (zone.kind === "wild")
        return true;
    const now = system.currentTick;
    const loc = victim.location;
    let best;
    let bestD = Infinity;
    for (const b of blasts) {
        if (b.dimId !== dimId || now - b.tick > 2)
            continue;
        const d = b.center ? dist(b.center, loc) : 30;
        if (d < bestD) {
            bestD = d;
            best = b;
        }
    }
    let origin = best && bestD <= 30 ? best.origin : undefined;
    if (!origin && src.damagingEntity) {
        try {
            const e = src.damagingEntity;
            origin = { center: zoneOfEntity(e), ignitedIn: recordedOrigin(e) };
        }
        catch {
            origin = undefined;
        }
    }
    if (!origin)
        return true;
    return explosionMayAffect(zone, origin, false);
}
function setupExplosionRules() {
    world.beforeEvents.explosion.subscribe((ev) => {
        const dimId = ev.dimension.id;
        if (dimId !== OVERWORLD)
            return;
        const blocks = ev.getImpactedBlocks();
        const src = ev.source;
        let center;
        let ignitedIn;
        try {
            if (src && src.isValid) {
                center = { ...src.location };
                ignitedIn = recordedOrigin(src);
            }
        }
        catch {
            center = undefined;
        }
        if (!center && blocks.length > 0) {
            let x = 0;
            let y = 0;
            let z = 0;
            for (const b of blocks) {
                x += b.x;
                y += b.y;
                z += b.z;
            }
            center = { x: x / blocks.length + 0.5, y: y / blocks.length + 0.5, z: z / blocks.length + 0.5 };
        }
        const origin = { center: center ? zoneAt(dimId, center.x, center.z) : WILD, ignitedIn };
        blasts.push({ dimId, center, origin, tick: system.currentTick });
        while (blasts.length > 40)
            blasts.shift();
        if (blocks.length === 0)
            return;
        const kept = blocks.filter((b) => explosionMayAffect(zoneAt(dimId, b.x, b.z), origin, true));
        if (kept.length !== blocks.length)
            ev.setImpactedBlocks(kept);
    });
}
/** 남의 땅의 블록을 맞힌 발사체 (불화살로 TNT에 불붙이기 등) */
const outsideFires = [];
const NEIGHBORS = [
    { x: 1, y: 0, z: 0 },
    { x: -1, y: 0, z: 0 },
    { x: 0, y: 0, z: 1 },
    { x: 0, y: 0, z: -1 },
    { x: 0, y: 1, z: 0 },
    { x: 0, y: -1, z: 0 },
];
/** 땅 안에 생긴 TNT를 밖의 디스펜서가 쏘았으면 그 디스펜서 쪽 구역 */
function dispenserOutside(e, zone) {
    const dim = e.dimension;
    const base = { x: Math.floor(e.location.x), y: Math.floor(e.location.y), z: Math.floor(e.location.z) };
    for (const n of NEIGHBORS) {
        const pos = { x: base.x + n.x, y: base.y + n.y, z: base.z + n.z };
        try {
            if (dim.getBlock(pos)?.typeId !== "minecraft:dispenser")
                continue;
        }
        catch {
            continue;
        }
        const z = zoneAt(dim.id, pos.x, pos.z);
        if (encodeZone(z) !== encodeZone(zone))
            return z;
    }
    return undefined;
}
function setupTntOrigin() {
    world.afterEvents.entitySpawn.subscribe((ev) => {
        const e = ev.entity;
        if (!e.isValid || (e.typeId !== TNT && e.typeId !== TNT_CART))
            return;
        if (e.getDynamicProperty(ENTITY_PROP.origin) !== undefined)
            return;
        let zone = zoneOfEntity(e);
        if (e.typeId === TNT && zone.kind !== "wild") {
            const now = system.currentTick;
            const lit = outsideFires.some((f) => f.dimId === e.dimension.id && now - f.tick <= 10 && dist(f.at, e.location) <= 3);
            if (lit)
                zone = WILD;
            else
                zone = dispenserOutside(e, zone) ?? zone;
        }
        e.setDynamicProperty(ENTITY_PROP.origin, encodeZone(zone));
    });
    world.afterEvents.projectileHitBlock.subscribe((ev) => {
        const shooter = ev.source;
        if (!shooter || shooter.typeId !== "minecraft:player")
            return;
        const p = shooter;
        const b = ev.getBlockHit().block;
        const dimId = ev.dimension.id;
        const zone = zoneAt(dimId, b.x, b.z);
        if (zone.kind === "wild" || mayUse(p, zone))
            return;
        const at = { x: b.x + 0.5, y: b.y + 0.5, z: b.z + 0.5 };
        outsideFires.push({ dimId, at, tick: system.currentTick });
        while (outsideFires.length > 30)
            outsideFires.shift();
        // 이미 생긴 TNT도 '밖에서 불붙인 것'으로 바꿔요.
        try {
            for (const t of ev.dimension.getEntities({ type: TNT, location: at, maxDistance: 3 })) {
                t.setDynamicProperty(ENTITY_PROP.origin, encodeZone(WILD));
            }
        }
        catch {
            // 무시
        }
    });
}
// ── TNT 카트 ────────────────────────────────────────────────────
const cartSafe = new Map();
function guardTntCarts() {
    const dim = world.getDimension(OVERWORLD);
    let carts;
    try {
        carts = dim.getEntities({ type: TNT_CART });
    }
    catch {
        return;
    }
    const seen = new Set();
    for (const cart of carts) {
        if (!cart.isValid)
            continue;
        seen.add(cart.id);
        const zone = zoneOfEntity(cart);
        const origin = recordedOrigin(cart) ?? WILD;
        const ok = zone.kind !== "land" || (origin.kind === "land" && origin.land.id === zone.land.id);
        if (ok) {
            cartSafe.set(cart.id, { ...cart.location });
            continue;
        }
        let back = cartSafe.get(cart.id);
        if (!back && zone.kind === "land") {
            const out = nearestOutside(zone.land.rects, Math.floor(cart.location.x), Math.floor(cart.location.z));
            back = { x: out.x + 0.5, y: cart.location.y, z: out.z + 0.5 };
        }
        cartSafe.delete(cart.id);
        try {
            cart.remove();
        }
        catch {
            continue;
        }
        if (back) {
            try {
                dim.spawnItem(new ItemStack(TNT_CART, 1), back);
            }
            catch {
                // 무시
            }
        }
    }
    for (const id of [...cartSafe.keys()])
        if (!seen.has(id))
            cartSafe.delete(id);
}
// ── 떨어진 아이템 ──────────────────────────────────────────────
/** 남의 땅에 떨어진 아이템은 주인과 허락받은 사람만 주울 수 있어요 (스폰지역은 누구나) */
function setupItemPickup() {
    world.beforeEvents.entityItemPickup.subscribe((ev) => {
        const p = ev.entity;
        const zone = zoneOfEntity(ev.item);
        if (zone.kind !== "land" || mayUse(p, zone))
            return;
        ev.cancel = true;
        const owner = getLand(zone.land.id)?.ownerName ?? "다른 사람";
        warn(p, `§c${owner}님의 땅에 떨어진 물건은 주울 수 없어요.`);
    }, { entityFilter: { type: "minecraft:player" } });
}
export function setupProtection() {
    setupItemPickup();
    setupBlockProtection();
    setupEntityProtection();
    setupExplosionRules();
    setupTntOrigin();
    system.runInterval(guardTntCarts, 4);
}
