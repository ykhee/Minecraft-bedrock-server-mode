// 관리자 메뉴 (/관리, /admin): econ_admin 태그가 있는 사람만 열 수 있어요. 태그가 없으면 아무 일도 일어나지 않아요.
// 돈 관리 · 거래 기록 · 땅 관리 · 스폰·상점 복구 · 크리에이티브 모드 · 관리자 권한(ADMIN_REMOVERS에 있는 사람만)
import { GameMode, world } from "@minecraft/server";
import { adminEntries, canRemoveAdmins, isEconAdmin, removeAdmin } from "./adminAccess.js";
import { PROP } from "./config.js";
import { LAND_REFUND_RATE } from "./data/prices.js";
import { boundingRect } from "./land/geometry.js";
import { centerText, infoText, showBorder } from "./land/home.js";
import { allLands, getLand, landArea, removeLand } from "./land/store.js";
import { addLog, recentLogs } from "./log.js";
import { addMoney, getMoney, setMoney } from "./money.js";
import { rebuildSpawn, recreateNpcs, spawnFloorY } from "./spawn/spawn.js";
import { comma, roundWon, won } from "./util/format.js";
import { askText, confirm, menu, notice, runExclusive } from "./util/forms.js";
import { logLine } from "./util/logFormat.js";
const TITLE = "관리자";
const NAME_PREFIX = PROP.playerName("");
const LOG_LIMIT = 40;
/** 한 번이라도 접속한 사람들 (이름 순서) */
function knownPlayers() {
    return world
        .getDynamicPropertyIds()
        .filter((k) => k.startsWith(NAME_PREFIX))
        .map((k) => {
        const v = world.getDynamicProperty(k);
        return { id: k.slice(NAME_PREFIX.length), name: typeof v === "string" ? v : "?" };
    })
        .sort((a, b) => a.name.localeCompare(b.name));
}
function onlinePlayer(id) {
    return world.getAllPlayers().find((p) => p.id === id);
}
function tell(id, text) {
    onlinePlayer(id)?.sendMessage(text);
}
/** 숫자 입력 (쉼표 허용). min 이상의 정수가 아니면 undefined */
async function askWon(admin, title, label, min) {
    const raw = await askText(admin, title, label, "예: 10000");
    if (raw === undefined)
        return undefined;
    const n = Number(raw.replace(/[,\s원]/g, ""));
    if (!Number.isSafeInteger(n) || n < min) {
        await notice(admin, title, `§c${min} 이상의 정수만 쓸 수 있어요.§r 입력한 값: ${raw || "(빈칸)"}`);
        return undefined;
    }
    return n;
}
// ── 돈 관리 ─────────────────────────────────────────────────────
async function moneyMenu(admin) {
    for (;;) {
        const people = knownPlayers();
        const sel = await menu(admin, `${TITLE} - 돈 관리`, "돈을 고칠 사람을 고르세요.", [...people.map((p) => `${p.name}\n§8${won(getMoney(p.id))}${onlinePlayer(p.id) ? " · 접속 중" : ""}`), "§7뒤로"]);
        if (sel === undefined || sel >= people.length)
            return;
        await moneyOf(admin, people[sel]);
        if (!admin.isValid)
            return;
    }
}
async function moneyOf(admin, who) {
    const before = getMoney(who.id);
    const sel = await menu(admin, `${TITLE} - ${who.name}`, `보유 금액: §e${won(before)}`, ["돈 주기", "돈 빼기", "돈 정하기", "§7뒤로"]);
    if (sel === undefined || sel > 2)
        return;
    const action = ["주기", "빼기", "정하기"][sel];
    const amount = await askWon(admin, `${who.name} 돈 ${action}`, sel === 2 ? "얼마로 정할까요? (원)" : `얼마를 ${action === "주기" ? "줄까요" : "뺄까요"}? (원)`, sel === 2 ? 0 : 1);
    if (amount === undefined)
        return;
    const cur = getMoney(who.id);
    const after = sel === 0 ? cur + amount : sel === 1 ? cur - amount : amount;
    const note = sel === 1 && after < 0 ? "\n§c(잔액이 음수가 돼요. 돈이 0원 이상이 될 때까지 살 수도, 보낼 수도 없어요)" : "";
    const ok = await confirm(admin, "확인", `${who.name}: ${won(cur)} → §e${won(after)}${note}`, "§2바꾸기");
    if (!ok)
        return;
    const now = getMoney(who.id);
    if (sel === 0)
        addMoney(who.id, amount);
    else
        setMoney(who.id, sel === 1 ? now - amount : amount);
    const result = getMoney(who.id);
    const diff = result - now;
    addLog("관리자", [admin.name, who.name], `${admin.name}이(가) ${who.name} 돈 ${action}: ${won(now)} → ${won(result)}`);
    admin.sendMessage(`§a${who.name}님의 돈: ${won(now)} → ${won(result)}`);
    if (who.id !== admin.id) {
        tell(who.id, `§e관리자가 돈을 ${diff >= 0 ? "+" : "-"}${won(Math.abs(diff))} 바꿨어요. §7(보유 ${won(result)})`);
    }
}
// ── 거래 기록 ───────────────────────────────────────────────────
async function logMenu(admin) {
    for (;;) {
        const people = knownPlayers();
        const sel = await menu(admin, `${TITLE} - 거래 기록`, "송금, 상점, 땅, 관리자 돈 변경 기록이에요. (최근 300개까지 저장)", [
            "전체 최근 기록",
            ...people.map((p) => `${p.name}의 기록`),
            "§7뒤로",
        ]);
        if (sel === undefined || sel > people.length)
            return;
        const name = sel === 0 ? undefined : people[sel - 1].name;
        const logs = recentLogs(LOG_LIMIT, name);
        const body = logs.length ? logs.map(logLine).join("\n") : "기록이 없어요.";
        await notice(admin, name ? `${name}의 기록` : "전체 최근 기록", `§7(새것부터 ${LOG_LIMIT}개까지, 한국 시간)§r\n\n${body}`, "뒤로");
        if (!admin.isValid)
            return;
    }
}
// ── 땅 관리 ─────────────────────────────────────────────────────
async function landsMenu(admin) {
    for (;;) {
        const lands = [...allLands()].sort((a, b) => a.ownerName.localeCompare(b.ownerName) || a.id - b.id);
        if (lands.length === 0) {
            await notice(admin, `${TITLE} - 땅 관리`, "아직 아무 땅도 없어요.");
            return;
        }
        const sel = await menu(admin, `${TITLE} - 땅 관리`, `모든 땅 ${lands.length}개`, [
            ...lands.map((l) => `${l.name}\n§8${l.ownerName} · ${comma(landArea(l))}칸 · ${centerText(l)}`),
            "§7뒤로",
        ]);
        if (sel === undefined || sel >= lands.length)
            return;
        await landOf(admin, lands[sel].id);
        if (!admin.isValid)
            return;
    }
}
async function landOf(admin, id) {
    for (;;) {
        const land = getLand(id);
        if (!land)
            return;
        const sel = await menu(admin, `${TITLE} - ${land.name}`, `주인: ${land.ownerName}\n${infoText(land)}`, [
            "순간이동",
            "경계 보기",
            "§c땅 삭제",
            "§7뒤로",
        ]);
        if (sel === undefined)
            return;
        if (sel === 0) {
            if (await teleportTo(admin, land))
                return;
        }
        else if (sel === 1) {
            showBorder(admin, land);
            return;
        }
        else if (sel === 2) {
            if (await deleteLand(admin, land))
                return;
        }
        else
            return;
    }
}
/** 순간이동했으면 true */
async function teleportTo(admin, land) {
    const dim = world.getDimension("minecraft:overworld");
    let to = land.home ? { x: land.home.x, y: land.home.y, z: land.home.z } : undefined;
    if (!to) {
        const b = boundingRect(land.rects);
        const r = land.rects[0];
        const cx = Math.floor((r.x1 + r.x2) / 2);
        const cz = Math.floor((r.z1 + r.z2) / 2);
        try {
            const top = dim.getTopmostBlock({ x: cx, z: cz });
            if (top)
                to = { x: cx + 0.5, y: top.y + 1, z: cz + 0.5 };
        }
        catch {
            to = undefined;
        }
        if (!to) {
            await notice(admin, "순간이동", `땅이 멀리 있어서 바닥 높이를 몰라요.\n가운데 좌표: ${centerText(land)}\n범위: (${b.x1}, ${b.z1}) ~ (${b.x2}, ${b.z2})`);
            return false;
        }
    }
    admin.teleport(to, { dimension: dim });
    admin.sendMessage(`§a'${land.name}'(${land.ownerName})으로 이동했어요.`);
    return true;
}
/** 지웠으면 true */
async function deleteLand(admin, land) {
    const refund = roundWon(land.paid * LAND_REFUND_RATE);
    const sel = await menu(admin, "땅 삭제", `'${land.name}' (${land.ownerName}, ${comma(landArea(land))}칸)을 지울까요?\n\n` +
        "땅이 지워지고 누구의 땅도 아닌 곳이 돼요. 블록은 그대로 남아요.\n" +
        `땅값: ${won(land.paid)}`, [`§c지우고 ${Math.round(LAND_REFUND_RATE * 100)}% 돌려주기\n§8주인에게 ${won(refund)}`, "§c지우고 돌려주지 않기", "취소"]);
    if (sel === undefined || sel > 1)
        return false;
    const fresh = getLand(land.id);
    if (!fresh)
        return true;
    const give = sel === 0 ? refund : 0;
    removeLand(fresh.id);
    if (give > 0)
        addMoney(fresh.ownerId, give);
    addLog("관리자", [admin.name, fresh.ownerName], `${admin.name}이(가) ${fresh.ownerName}의 땅 '${fresh.name}' 삭제${give > 0 ? `, +${won(give)} 환불` : ", 환불 없음"}`);
    admin.sendMessage(`§e'${fresh.name}'을(를) 지웠어요.${give > 0 ? ` ${fresh.ownerName}님에게 ${won(give)}을 돌려줬어요.` : ""}`);
    if (fresh.ownerId !== admin.id) {
        tell(fresh.ownerId, `§e관리자가 땅 '${fresh.name}'을(를) 지웠어요.${give > 0 ? ` ${won(give)}을 돌려받았어요.` : ""}`);
    }
    return true;
}
// ── 스폰·상점 복구 ──────────────────────────────────────────────
async function repairMenu(admin) {
    const sel = await menu(admin, `${TITLE} - 스폰·상점 복구`, "", ["상점 NPC 다시 만들기", "§c스폰 광장 다시 짓기", "§7뒤로"]);
    if (sel === 0) {
        if (recreateNpcs())
            admin.sendMessage("§a상점 NPC 3명을 새로 만들었어요.");
        else
            await notice(admin, "상점 NPC", "스폰지역이 불러와져 있지 않아요. 스폰 광장 근처에 가서 다시 해 주세요.");
    }
    else if (sel === 1) {
        if (spawnFloorY() === undefined) {
            await notice(admin, "스폰 광장", "아직 스폰지역이 지어지지 않았어요. 잠시 뒤 저절로 지어져요.");
            return;
        }
        const ok = await confirm(admin, "스폰 광장 다시 짓기", "§c스폰지역 (-23, -23) ~ (23, 23) 안의 바닥 위 모든 블록을 지우고§r 처음처럼 광장과 상점을 다시 지어요.\n" +
            "스폰지역 안에 있는 사람은 광장 가운데로 옮겨져요.", "§c다시 짓기");
        if (!ok)
            return;
        if (rebuildSpawn()) {
            addLog("관리자", [admin.name], `${admin.name}이(가) 스폰 광장을 다시 지음`);
            admin.sendMessage("§e스폰 광장을 다시 짓기 시작했어요.");
        }
        else
            admin.sendMessage("§c이미 짓는 중이에요.");
    }
}
// ── 관리자 권한 ─────────────────────────────────────────────────
async function accessMenu(admin) {
    for (;;) {
        if (!canRemoveAdmins(admin))
            return;
        const list = adminEntries();
        const sel = await menu(admin, `${TITLE} - 관리자 권한`, "관리자가 될 수 있는 사람이에요. 관리자인 사람을 고르면 권한을 뺄 수 있어요.", [...list.map((e) => `${e.name}\n§8${e.isAdmin ? "§a관리자" : "관리자 아님"}${e.online ? " · 접속 중" : ""}`), "§7뒤로"]);
        if (sel === undefined || sel >= list.length)
            return;
        const who = list[sel];
        if (!who.isAdmin) {
            await notice(admin, `${TITLE} - ${who.name}`, "지금 관리자가 아니에요.");
            continue;
        }
        const ok = await confirm(admin, `${who.name} 관리자 권한 빼기`, (who.name.toLowerCase() === admin.name.toLowerCase() ? "§c나 자신§r의 관리자 권한을 빼요. 이 메뉴도 바로 닫혀요.\n" : "") +
            (who.online ? "바로 빠져요." : "지금 접속하지 않았어요. 다음에 접속하면 빠져요."), "§c빼기");
        if (!ok)
            continue;
        removeAdmin(admin, who.name);
        admin.sendMessage(`§e${who.name}의 관리자 권한을 뺐어요.`);
        if (!admin.isValid || !isEconAdmin(admin))
            return;
    }
}
// ── 게임 모드 ───────────────────────────────────────────────────
/** 관리자 본인의 크리에이티브 ↔ 서바이벌 (치트 없이도 돼요) */
function toggleCreative(admin) {
    const creative = admin.getGameMode() === GameMode.Creative;
    admin.setGameMode(creative ? GameMode.Survival : GameMode.Creative);
    admin.sendMessage(creative ? "§e서바이벌 모드로 바꿨어요." : "§e크리에이티브 모드로 바꿨어요.");
}
// ── 메인 메뉴 ───────────────────────────────────────────────────
export function openAdmin(admin) {
    if (!admin.isValid || !isEconAdmin(admin))
        return;
    runExclusive(admin, async () => {
        for (;;) {
            if (!admin.isValid || !isEconAdmin(admin))
                return;
            const remover = canRemoveAdmins(admin);
            const creative = admin.getGameMode() === GameMode.Creative;
            const items = [
                "돈 관리",
                "거래 기록",
                "땅 관리",
                "스폰·상점 복구",
                creative ? "서바이벌 모드로 바꾸기" : "크리에이티브 모드로 바꾸기",
                ...(remover ? ["관리자 권한"] : []),
                "§7닫기",
            ];
            const sel = await menu(admin, TITLE, "관리자만 열 수 있는 메뉴예요.", items);
            if (sel === 0)
                await moneyMenu(admin);
            else if (sel === 1)
                await logMenu(admin);
            else if (sel === 2)
                await landsMenu(admin);
            else if (sel === 3)
                await repairMenu(admin);
            else if (sel === 4)
                toggleCreative(admin);
            else if (sel === 5 && remover)
                await accessMenu(admin);
            else
                return;
            if (!admin.isValid)
                return;
        }
    });
}
