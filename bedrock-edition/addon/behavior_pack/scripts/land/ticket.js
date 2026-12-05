// 땅 소유권: 오버월드에서 블록 2개를 눌러 꼭짓점을 정하고, 가격을 확인하고, 이름을 정하면 내 땅이 돼요.
import { system, world } from "@minecraft/server";
import { LAND_PRICE_PER_BLOCK, SPECIAL_ITEMS } from "../data/prices.js";
import { addLog } from "../log.js";
import { addMoney, flashActionBar, getMoney, trySpend } from "../money.js";
import { comma, won } from "../util/format.js";
import { askText, confirm, notice, runExclusive } from "../util/forms.js";
import { countItems, inventoryOf, removeItems } from "../util/inventory.js";
import { boundingRect, makeRect, outlinePointsNear, rectArea, rectDepth, rectWidth, rectsOverlap } from "./geometry.js";
import { SPAWN_RECT } from "./rules.js";
import { addLand, allLands, landsOf } from "./store.js";
export const LAND_TICKET_ID = SPECIAL_ITEMS.landTicket.id;
const OVERWORLD = "minecraft:overworld";
/** 입자로 보여주는 거리 */
const SHOW_RADIUS = 20;
const selections = new Map();
const lastTap = new Map();
function holdingTicket(player) {
    try {
        return inventoryOf(player)?.getItem(player.selectedSlotIndex)?.typeId === LAND_TICKET_ID;
    }
    catch {
        return false;
    }
}
/** 땅 이름 다듬기: 색 코드 빼고, 너무 길면 자르기 */
export function cleanLandName(raw) {
    if (!raw)
        return "";
    return raw.replace(/§./g, "").replace(/\s+/g, " ").trim().slice(0, 24);
}
/** 땅을 만들 수 없는 이유 (괜찮으면 undefined) */
function problemOf(player, rect) {
    if (rectsOverlap(rect, SPAWN_RECT)) {
        return `스폰지역 (${SPAWN_RECT.x1},${SPAWN_RECT.z1})~(${SPAWN_RECT.x2},${SPAWN_RECT.z2})과 겹쳐요.`;
    }
    const hit = allLands().filter((l) => l.rects.some((r) => rectsOverlap(r, rect)));
    if (hit.length > 0) {
        const names = hit.map((l) => (l.ownerId === player.id ? `내 땅 '${l.name}'` : `${l.ownerName}님의 땅 '${l.name}'`));
        return `다른 땅과 겹쳐요: ${names.join(", ")}`;
    }
    const price = rectArea(rect) * LAND_PRICE_PER_BLOCK;
    const money = getMoney(player.id);
    if (money < price)
        return `돈이 모자라요. 땅값 ${won(price)}, 보유 ${won(money)}`;
    if (countItems(player, (s) => s.typeId === LAND_TICKET_ID) < 1)
        return "인벤토리에 땅 소유권이 없어요.";
    return undefined;
}
async function purchaseFlow(player, rect) {
    const title = "땅 소유권";
    const area = rectArea(rect);
    const price = area * LAND_PRICE_PER_BLOCK;
    const first = problemOf(player, rect);
    if (first) {
        await notice(player, title, `§c땅을 만들 수 없어요.§r\n\n${first}\n\n소유권과 돈은 그대로예요. 블록 2개를 다시 눌러 주세요.`);
        return;
    }
    const money = getMoney(player.id);
    const body = [
        `범위: (${rect.x1}, ${rect.z1}) ~ (${rect.x2}, ${rect.z2})`,
        `크기: ${rectWidth(rect)} × ${rectDepth(rect)} = ${comma(area)}칸`,
        "§7(양 끝 칸 포함, 맨 아래부터 맨 위까지)§r",
        "",
        `땅값: ${comma(area)}칸 × ${won(LAND_PRICE_PER_BLOCK)} = §e${won(price)}§r`,
        `보유 금액: ${won(money)} → ${won(money - price)}`,
        "",
        "구매하면 땅값을 내고 땅 소유권 1장을 써요.",
    ].join("\n");
    if (!(await confirm(player, "땅 사기", body, "§2구매", "취소"))) {
        if (player.isValid)
            player.sendMessage("§7땅 사기를 취소했어요. 블록을 다시 누르면 새로 고를 수 있어요.");
        return;
    }
    const defaultName = `${player.name}의 땅 ${landsOf(player.id).length + 1}`;
    const typed = await askText(player, "땅 이름", "땅 이름을 정해 주세요 (최대 24자)", defaultName, defaultName);
    if (!player.isValid)
        return;
    const name = cleanLandName(typed) || defaultName;
    // 창을 보는 동안 바뀌었을 수 있어서 다시 확인해요.
    const again = problemOf(player, rect);
    if (again) {
        await notice(player, title, `§c땅을 만들 수 없어요.§r\n\n${again}\n\n소유권과 돈은 그대로예요.`);
        return;
    }
    if (!trySpend(player.id, price)) {
        await notice(player, title, "§c돈이 모자라요.§r 소유권과 돈은 그대로예요.");
        return;
    }
    if (removeItems(player, (s) => s.typeId === LAND_TICKET_ID, 1) < 1) {
        addMoney(player.id, price);
        await notice(player, title, "§c땅 소유권을 찾지 못했어요.§r 돈은 돌려드렸어요.");
        return;
    }
    const land = addLand({
        ownerId: player.id,
        ownerName: player.name,
        name,
        rects: [rect],
        allowed: [],
        paid: price,
    });
    addLog("땅 구매", [player.name], `${player.name}: '${land.name}' ${comma(area)}칸 -${won(price)}`);
    player.sendMessage(`§a땅 '${land.name}'을(를) 샀어요! §7(${comma(area)}칸, ${won(price)})§r\n` +
        "§7/집 에서 친구 허락, 이름 바꾸기, 땅 합치기 등을 할 수 있어요.");
    player.playSound("random.levelup");
}
function onTap(player, dimId, pos, sneaking) {
    if (!player.isValid)
        return;
    if (dimId !== OVERWORLD) {
        player.sendMessage("§c땅 소유권은 오버월드에서만 쓸 수 있어요.");
        return;
    }
    if (sneaking) {
        selections.delete(player.id);
        player.sendMessage("§e꼭짓점 고르기를 처음부터 다시 해요. 첫 번째 꼭짓점 블록을 누르세요.");
        return;
    }
    const sel = selections.get(player.id);
    if (!sel || sel.b) {
        selections.set(player.id, { a: pos });
        player.sendMessage(`§a첫 번째 꼭짓점: (${pos.x}, ${pos.z})§r  이제 반대쪽 꼭짓점 블록을 누르세요.`);
        player.playSound("random.click");
        return;
    }
    sel.b = pos;
    const rect = makeRect(sel.a.x, sel.a.z, pos.x, pos.z);
    player.sendMessage(`§a두 번째 꼭짓점: (${pos.x}, ${pos.z})`);
    player.playSound("random.click");
    runExclusive(player, async () => {
        try {
            await purchaseFlow(player, rect);
        }
        finally {
            if (selections.get(player.id) === sel)
                selections.delete(player.id);
        }
    });
}
function drawRect(player, rect, y, particle, every) {
    const loc = player.location;
    for (const p of outlinePointsNear(rect, loc.x, loc.z, SHOW_RADIUS)) {
        if (every > 1 && (p.x + p.z) % every !== 0)
            continue;
        try {
            player.spawnParticle(particle, { x: p.x, y, z: p.z });
        }
        catch {
            // 불러오지 않은 곳
        }
    }
}
function near(rect, x, z, d) {
    return x >= rect.x1 - d && x <= rect.x2 + 1 + d && z >= rect.z1 - d && z <= rect.z2 + 1 + d;
}
/** 소유권을 든 사람에게 고르는 범위와 주변 땅 경계를 보여줘요 */
function showSelection(player) {
    const loc = player.location;
    if (player.dimension.id !== OVERWORLD) {
        flashActionBar(player, "§c땅 소유권은 오버월드에서만 쓸 수 있어요.", 12);
        return;
    }
    const y = Math.floor(loc.y) + 1.2;
    // 이미 있는 땅과 스폰지역 (주황 불꽃, 2칸마다)
    const others = [SPAWN_RECT];
    for (const l of allLands())
        if (near(boundingRect(l.rects), loc.x, loc.z, SHOW_RADIUS))
            others.push(...l.rects);
    for (const r of others)
        if (near(r, loc.x, loc.z, SHOW_RADIUS))
            drawRect(player, r, y, "minecraft:basic_flame_particle", 2);
    const sel = selections.get(player.id);
    if (!sel) {
        flashActionBar(player, "§f땅 소유권: §a첫 번째 꼭짓점 블록을 누르세요 §7(웅크리고 누르면 다시 고르기)", 12);
        return;
    }
    let b = sel.b;
    if (!b) {
        try {
            const hit = player.getBlockFromViewDirection({ maxDistance: 64 });
            if (hit)
                b = { x: hit.block.x, y: hit.block.y, z: hit.block.z };
        }
        catch {
            // 무시
        }
    }
    const rect = makeRect(sel.a.x, sel.a.z, b ? b.x : sel.a.x, b ? b.z : sel.a.z);
    drawRect(player, rect, y, "minecraft:villager_happy", 1);
    const area = rectArea(rect);
    const text = sel.b
        ? `§f고른 땅 §e${rectWidth(rect)}×${rectDepth(rect)} = ${comma(area)}칸 → ${won(area * LAND_PRICE_PER_BLOCK)}`
        : `§f두 번째 꼭짓점을 누르세요 · 지금 §e${rectWidth(rect)}×${rectDepth(rect)} = ${comma(area)}칸 → ${won(area * LAND_PRICE_PER_BLOCK)}`;
    flashActionBar(player, text, 12);
}
export function setupLandTicket() {
    world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
        if (ev.itemStack?.typeId !== LAND_TICKET_ID)
            return;
        // 소유권으로는 블록을 놓거나 쓰지 않아요.
        ev.cancel = true;
        if (!ev.isFirstEvent)
            return;
        const player = ev.player;
        const now = system.currentTick;
        if (now - (lastTap.get(player.id) ?? -100) < 6)
            return;
        lastTap.set(player.id, now);
        const b = ev.block;
        const pos = { x: b.x, y: b.y, z: b.z };
        const dimId = b.dimension.id;
        const sneaking = player.isSneaking;
        system.run(() => onTap(player, dimId, pos, sneaking));
    });
    // 허공을 누르면 안내, 웅크리고 누르면 다시 고르기
    world.afterEvents.itemUse.subscribe((ev) => {
        if (ev.itemStack.typeId !== LAND_TICKET_ID)
            return;
        const player = ev.source;
        if (player.isSneaking) {
            if (selections.delete(player.id))
                player.sendMessage("§e꼭짓점 고르기를 처음부터 다시 해요.");
            return;
        }
        if (system.currentTick - (lastTap.get(player.id) ?? -100) < 6)
            return;
        flashActionBar(player, "§e땅 소유권은 블록을 눌러서 써요.", 40);
    });
    world.afterEvents.playerLeave.subscribe((ev) => {
        selections.delete(ev.playerId);
        lastTap.delete(ev.playerId);
    });
    system.runInterval(() => {
        for (const player of world.getAllPlayers()) {
            if (holdingTicket(player))
                showSelection(player);
        }
    }, 10);
}
