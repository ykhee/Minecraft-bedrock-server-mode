// /집: 내 땅 목록과 관리 메뉴 (오버월드에서만)
// 순간이동 · 경계 보기 · 허락 · 허락 취소 · 이름 바꾸기 · 땅 합치기 · 땅 포기
import { system, world } from "@minecraft/server";
import { HOME_STAND_NAME, LAND_REFUND_RATE } from "../data/prices.js";
import { addLog } from "../log.js";
import { addMoney } from "../money.js";
import { comma, roundWon, won, xyz } from "../util/format.js";
import { askText, confirm, menu, notice, runExclusive } from "../util/forms.js";
import { boundingRect, landOutlineNear, landsTouch, rectsContain } from "./geometry.js";
import { allLands, getLand, landArea, landsOf, mergeLands, removeLand, saveLand } from "./store.js";
import { cleanLandName } from "./ticket.js";
const OVERWORLD = "minecraft:overworld";
const HOME_NAME = HOME_STAND_NAME;
const ARMOR_STAND = "minecraft:armor_stand";
function overworld() {
    return world.getDimension(OVERWORLD);
}
/** 내 땅이 맞으면 최신 정보를 돌려줘요 */
function mine(player, id) {
    const land = getLand(id);
    return land && land.ownerId === player.id ? land : undefined;
}
function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
export function centerText(land) {
    const r = land.rects[0];
    return `(${Math.floor((r.x1 + r.x2) / 2)}, ${Math.floor((r.z1 + r.z2) / 2)})`;
}
export function infoText(land) {
    const lines = [
        `크기: ${comma(landArea(land))}칸 · 땅값 ${won(land.paid)}`,
        "범위:",
        ...land.rects.map((r) => `  (${r.x1}, ${r.z1}) ~ (${r.x2}, ${r.z2})`),
        `허락한 사람: ${land.allowed.length ? land.allowed.join(", ") : "없음"}`,
        land.home ? `집 위치: ${xyz(land.home)}` : "집 위치: §7아직 몰라요 (이름이 '집'인 갑옷 거치대)",
    ];
    return lines.join("\n");
}
// ─────────────────────────────────────────────────────────────
// '집' 갑옷 거치대 찾기
// ─────────────────────────────────────────────────────────────
function loadedHomeStands() {
    try {
        return overworld().getEntities({ type: ARMOR_STAND, name: HOME_NAME });
    }
    catch {
        return [];
    }
}
function standsIn(land, stands = loadedHomeStands()) {
    return stands.filter((e) => e.isValid && rectsContain(land.rects, Math.floor(e.location.x), Math.floor(e.location.z)));
}
/** 멀리 있어서 불러오지 않은 곳은 잠깐 불러와서 찾아봐요 */
async function findFar(land, at) {
    const dim = overworld();
    const tam = world.tickingAreaManager;
    const id = "econ_home_" + land.id;
    const opts = { dimension: dim, from: { x: at.x, y: 0, z: at.z }, to: { x: at.x, y: 0, z: at.z } };
    try {
        if (!tam.hasCapacity(opts))
            return undefined;
        await Promise.race([tam.createTickingArea(id, opts), system.waitTicks(100)]);
        for (let i = 0; i < 20; i++) {
            if (dim.isChunkLoaded(at)) {
                const found = standsIn(land)[0];
                if (found)
                    return { ...found.location };
            }
            await system.waitTicks(5);
        }
        return undefined;
    }
    catch (e) {
        console.warn("[econ] 집 찾기 실패: " + e);
        return undefined;
    }
    finally {
        try {
            if (tam.hasTickingArea(id))
                tam.removeTickingArea(id);
        }
        catch {
            // 무시
        }
    }
}
function rememberHome(land, at) {
    const home = { x: at.x, y: at.y, z: at.z };
    if (!land.home || dist(land.home, home) > 0.5) {
        land.home = home;
        saveLand(land);
    }
}
async function teleportHome(player, land) {
    if (player.dimension.id !== OVERWORLD) {
        await notice(player, "순간이동", "§c오버월드에서만 쓸 수 있어요.");
        return false;
    }
    let target;
    const near = standsIn(land)[0];
    if (near)
        target = { ...near.location };
    else if (land.home && !overworld().isChunkLoaded(land.home)) {
        player.sendMessage("§7집을 찾고 있어요...");
        target = await findFar(land, land.home);
    }
    if (!player.isValid)
        return false;
    const fresh = mine(player, land.id);
    if (!fresh)
        return false;
    if (!target) {
        if (fresh.home && overworld().isChunkLoaded(fresh.home)) {
            fresh.home = undefined;
            saveLand(fresh);
        }
        await notice(player, "순간이동", "이 땅 안에서 이름이 '집'인 갑옷 거치대를 찾지 못했어요.\n\n" +
            "모루에서 이름표에 '집'이라고 쓰고, 땅 안의 갑옷 거치대에 쓰면 돼요.\n" +
            "§7(멀리 있는 땅은 거치대 근처에 한 번 가 보면 위치를 기억해요.)");
        return false;
    }
    rememberHome(fresh, target);
    player.teleport(target, { dimension: overworld() });
    player.sendMessage(`§a'${fresh.name}'의 집으로 왔어요.`);
    system.runTimeout(() => {
        if (player.isValid)
            player.playSound("mob.endermen.portal");
    }, 2);
    return true;
}
/** 불러와져 있는 '집' 거치대 위치를 땅 정보에 기억해 둬요 (멀리서 순간이동할 때 써요) */
const missing = new Map();
function refreshHomes() {
    const stands = loadedHomeStands();
    const dim = overworld();
    let changed = false;
    for (const land of allLands()) {
        const inLand = standsIn(land, stands);
        if (land.home && inLand.some((s) => dist(s.location, land.home) < 1.5)) {
            missing.delete(land.id);
            continue;
        }
        if (inLand.length > 0) {
            const l = inLand[0].location;
            land.home = { x: l.x, y: l.y, z: l.z };
            missing.delete(land.id);
            changed = true;
            continue;
        }
        // 기억한 곳이 불러와져 있는데 두 번 연속 거치대가 없으면 잊어요.
        if (land.home && dim.isChunkLoaded(land.home)) {
            const n = (missing.get(land.id) ?? 0) + 1;
            missing.set(land.id, n);
            if (n >= 2) {
                land.home = undefined;
                missing.delete(land.id);
                changed = true;
            }
        }
    }
    if (changed) {
        const any = allLands()[0];
        if (any)
            saveLand(any);
    }
}
// ─────────────────────────────────────────────────────────────
// 메뉴
// ─────────────────────────────────────────────────────────────
async function allow(player, land) {
    const online = world
        .getAllPlayers()
        .filter((p) => p.id !== player.id && !land.allowed.includes(p.name.toLowerCase()))
        .map((p) => p.name);
    const sel = await menu(player, "허락", `'${land.name}'을(를) 함께 쓸 사람을 고르세요.`, [
        ...online.map((n) => `${n} §8(접속 중)`),
        "닉네임 직접 입력",
        "뒤로",
    ]);
    if (sel === undefined || sel > online.length)
        return;
    let name = online[sel];
    if (sel === online.length) {
        name = await askText(player, "허락", "허락할 사람의 닉네임", "닉네임");
        if (name === undefined)
            return;
    }
    const n = (name ?? "").replace(/^@/, "").replace(/"/g, "").trim();
    if (!n) {
        await notice(player, "허락", "닉네임을 입력해 주세요.");
        return;
    }
    const lower = n.toLowerCase();
    if (lower === player.name.toLowerCase()) {
        await notice(player, "허락", "내 땅이라서 허락하지 않아도 돼요.");
        return;
    }
    const fresh = mine(player, land.id);
    if (!fresh)
        return;
    if (fresh.allowed.includes(lower)) {
        await notice(player, "허락", `${n}님은 이미 허락했어요.`);
        return;
    }
    fresh.allowed.push(lower);
    saveLand(fresh);
    player.sendMessage(`§a${n}님이 '${fresh.name}'을(를) 함께 쓸 수 있게 허락했어요.`);
    world
        .getAllPlayers()
        .find((p) => p.name.toLowerCase() === lower)
        ?.sendMessage(`§a${player.name}님이 땅 '${fresh.name}'을(를) 함께 쓸 수 있게 허락했어요.`);
}
async function revoke(player, land) {
    if (land.allowed.length === 0) {
        await notice(player, "허락 취소", "허락한 사람이 없어요.");
        return;
    }
    const list = [...land.allowed];
    const sel = await menu(player, "허락 취소", `'${land.name}'에서 허락을 취소할 사람을 고르세요.`, [...list, "뒤로"]);
    if (sel === undefined || sel >= list.length)
        return;
    const fresh = mine(player, land.id);
    if (!fresh)
        return;
    fresh.allowed = fresh.allowed.filter((a) => a !== list[sel]);
    saveLand(fresh);
    player.sendMessage(`§e${list[sel]}님의 허락을 취소했어요.`);
}
async function rename(player, land) {
    const typed = await askText(player, "이름 바꾸기", "새 이름 (최대 24자)", land.name, land.name);
    if (typed === undefined)
        return;
    const name = cleanLandName(typed);
    if (!name) {
        await notice(player, "이름 바꾸기", "이름을 입력해 주세요.");
        return;
    }
    const fresh = mine(player, land.id);
    if (!fresh)
        return;
    const old = fresh.name;
    fresh.name = name;
    saveLand(fresh);
    player.sendMessage(`§a'${old}'의 이름을 '${name}'(으)로 바꿨어요.`);
}
async function merge(player, land) {
    const others = landsOf(player.id).filter((l) => l.id !== land.id && landsTouch(land.rects, l.rects));
    if (others.length === 0) {
        await notice(player, "땅 합치기", "이 땅과 붙어 있는 내 다른 땅이 없어요.\n§7(변이 맞닿아 있어야 해요. 꼭짓점만 닿으면 합칠 수 없어요.)");
        return;
    }
    const sel = await menu(player, "땅 합치기", `'${land.name}'에 합칠 땅을 고르세요.\n이름과 허락 목록은 '${land.name}' 것을 써요. 무료예요.`, [...others.map((l) => `${l.name}\n§8${comma(landArea(l))}칸`), "뒤로"]);
    if (sel === undefined || sel >= others.length)
        return;
    const other = others[sel];
    const ok = await confirm(player, "땅 합치기", `'${land.name}' + '${other.name}' → '${land.name}'\n\n` +
        `합친 뒤 넓이: ${comma(landArea(land) + landArea(other))}칸\n` +
        `'${other.name}'의 이름과 허락 목록은 없어져요.`, "§2합치기");
    if (!ok)
        return;
    const a = mine(player, land.id);
    const b = mine(player, other.id);
    if (!a || !b || !landsTouch(a.rects, b.rects)) {
        await notice(player, "땅 합치기", "§c합칠 수 없어요. 땅 정보가 바뀌었어요.");
        return;
    }
    mergeLands(a, b);
    player.sendMessage(`§a'${b.name}'을(를) '${a.name}'에 합쳤어요. §7(${comma(landArea(a))}칸)`);
}
/** 포기했으면 true */
async function abandon(player, land) {
    const refund = roundWon(land.paid * LAND_REFUND_RATE);
    const ok = await confirm(player, "땅 포기", `'${land.name}'을(를) 포기할까요?\n\n` +
        "땅이 지워지고 누구의 땅도 아닌 곳이 돼요. 블록은 그대로 남아요.\n" +
        `땅값 ${won(land.paid)}의 ${Math.round(LAND_REFUND_RATE * 100)}% = §e${won(refund)}§r을 돌려받아요.\n` +
        "땅 소유권 값(수수료)은 돌려받지 않아요.", "§c포기하기", "취소");
    if (!ok)
        return false;
    const fresh = mine(player, land.id);
    if (!fresh)
        return true;
    removeLand(fresh.id);
    addMoney(player.id, refund);
    addLog("땅 포기", [player.name], `${player.name}: '${fresh.name}' 포기 +${won(refund)}`);
    player.sendMessage(`§e'${fresh.name}'을(를) 포기하고 ${won(refund)}을 돌려받았어요.`);
    return true;
}
// ─────────────────────────────────────────────────────────────
// 경계 보기: 그 사람에게만 땅 경계를 불꽃 입자로 30초 동안 보여줘요
// ─────────────────────────────────────────────────────────────
const BORDER_SECONDS = 30;
/** 플레이어 주변 이만큼(블록) 안의 경계만 그려요 */
const BORDER_RADIUS = 32;
const borderViews = new Map();
export function showBorder(player, land) {
    borderViews.set(player.id, { landId: land.id, until: system.currentTick + BORDER_SECONDS * 20 });
    const b = boundingRect(land.rects);
    const loc = player.location;
    const far = loc.x < b.x1 - BORDER_RADIUS || loc.x > b.x2 + 1 + BORDER_RADIUS || loc.z < b.z1 - BORDER_RADIUS || loc.z > b.z2 + 1 + BORDER_RADIUS;
    player.sendMessage(`§e'${land.name}' 경계를 ${BORDER_SECONDS}초 동안 불꽃으로 보여줘요. §7(나에게만 보여요)` +
        (far ? `\n§7지금은 멀리 있어요. 땅 가운데 ${centerText(land)} 근처로 가면 보여요.` : ""));
}
function drawBorders() {
    const now = system.currentTick;
    for (const [id, view] of borderViews) {
        const player = world.getEntity(id);
        const land = getLand(view.landId);
        if (!player || !player.isValid || !land || now > view.until) {
            borderViews.delete(id);
            continue;
        }
        if (player.dimension.id !== OVERWORLD)
            continue;
        const loc = player.location;
        const y = Math.floor(loc.y) + 1.2;
        for (const p of landOutlineNear(land.rects, loc.x, loc.z, BORDER_RADIUS)) {
            try {
                player.spawnParticle("minecraft:basic_flame_particle", { x: p.x, y, z: p.z });
            }
            catch {
                // 불러오지 않은 곳
            }
        }
    }
}
async function landMenu(player, id) {
    for (;;) {
        const land = mine(player, id);
        if (!land)
            return "back";
        const sel = await menu(player, land.name, infoText(land), [
            "순간이동",
            "경계 보기",
            "허락",
            "허락 취소",
            "이름 바꾸기",
            "땅 합치기",
            "§c땅 포기",
            "뒤로",
        ]);
        if (sel === undefined)
            return "closed";
        switch (sel) {
            case 0:
                if (await teleportHome(player, land))
                    return "closed";
                break;
            case 1:
                showBorder(player, land);
                return "closed";
            case 2:
                await allow(player, land);
                break;
            case 3:
                await revoke(player, land);
                break;
            case 4:
                await rename(player, land);
                break;
            case 5:
                await merge(player, land);
                break;
            case 6:
                if (await abandon(player, land))
                    return "back";
                break;
            default:
                return "back";
        }
        if (!player.isValid)
            return "closed";
    }
}
async function landList(player) {
    for (;;) {
        const lands = landsOf(player.id);
        if (lands.length === 0) {
            await notice(player, "내 땅", "아직 땅이 없어요.\n\n특별 상점에서 땅 소유권을 사서 땅을 만들 수 있어요.");
            return;
        }
        const sel = await menu(player, "내 땅", `땅 ${lands.length}개 · 관리할 땅을 고르세요.`, [
            ...lands.map((l) => `${l.name}\n§8${comma(landArea(l))}칸 · ${centerText(l)}`),
            "§7닫기",
        ]);
        if (sel === undefined || sel >= lands.length)
            return;
        const r = await landMenu(player, lands[sel].id);
        if (r === "closed")
            return;
    }
}
/** /집 명령어 */
export function openHome(player) {
    if (!player.isValid)
        return;
    if (player.dimension.id !== OVERWORLD) {
        player.sendMessage("§c/집은 오버월드에서만 쓸 수 있어요.");
        return;
    }
    runExclusive(player, () => landList(player));
}
/** 최근에 '집' 거치대를 놓으려고 누른 곳 (놓인 거치대에 이름을 붙여 주려고 기억해요) */
const recentHomePlace = [];
/**
 * 이름이 '집'인 갑옷 거치대 아이템을 놓으면, 놓인 거치대에도 '집' 이름이 붙게 해요.
 * (원래 게임이 아이템 이름을 옮겨 주지 않는 경우를 위한 안전장치예요)
 */
function setupHomeStandNaming() {
    world.afterEvents.playerInteractWithBlock.subscribe((ev) => {
        const item = ev.beforeItemStack;
        if (!item || item.typeId !== ARMOR_STAND || item.nameTag !== HOME_NAME)
            return;
        recentHomePlace.push({ dim: ev.player.dimension.id, loc: ev.block.location, tick: system.currentTick });
        if (recentHomePlace.length > 20)
            recentHomePlace.shift();
    });
    world.afterEvents.entitySpawn.subscribe((ev) => {
        const e = ev.entity;
        if (!e.isValid || e.typeId !== ARMOR_STAND || e.nameTag)
            return;
        const now = system.currentTick;
        const i = recentHomePlace.findIndex((r) => now - r.tick <= 10 &&
            r.dim === e.dimension.id &&
            Math.abs(r.loc.x + 0.5 - e.location.x) <= 2 &&
            Math.abs(r.loc.y - e.location.y) <= 3 &&
            Math.abs(r.loc.z + 0.5 - e.location.z) <= 2);
        if (i < 0)
            return;
        recentHomePlace.splice(i, 1);
        e.nameTag = HOME_NAME;
    });
}
export function setupHomes() {
    setupHomeStandNaming();
    system.runInterval(refreshHomes, 100);
    system.runInterval(drawBorders, 10);
    world.afterEvents.playerLeave.subscribe((ev) => borderViews.delete(ev.playerId));
}
