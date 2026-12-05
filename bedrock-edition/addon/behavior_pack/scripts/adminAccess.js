// 관리자 목록: config.ts의 ADMIN_NAMES(관리자가 될 수 있는 사람), ADMIN_REMOVERS(관리자 권한을 없앨 수 있는 사람)
// 운영자 친구가 /tag로 자기에게 태그를 붙여도 목록에 없으면 지워지고,
// 관리자의 태그를 /tag로 빼도 다시 붙어요. 권한은 /관리 → 관리자 권한에서만 뺄 수 있어요.
import { GameMode, system, world } from "@minecraft/server";
import { ADMIN_NAMES, ADMIN_REMOVERS, ADMIN_TAG, GRANT_TAG, PROP } from "./config.js";
import { addLog } from "./log.js";
import { decideAdmin, nameIn } from "./util/adminRules.js";
function loadStates() {
    const raw = world.getDynamicProperty(PROP.adminState);
    if (typeof raw !== "string")
        return {};
    try {
        return JSON.parse(raw);
    }
    catch {
        return {};
    }
}
function saveStates(s) {
    world.setDynamicProperty(PROP.adminState, JSON.stringify(s));
}
/** 태그가 있고 관리자 목록에 있는 사람 */
export function isEconAdmin(player) {
    try {
        return player.hasTag(ADMIN_TAG) && nameIn(ADMIN_NAMES, player.name);
    }
    catch {
        return false;
    }
}
/** 관리자 권한을 없앨 수 있는 사람 (관리자이기도 해야 해요) */
export function canRemoveAdmins(player) {
    return isEconAdmin(player) && nameIn(ADMIN_REMOVERS, player.name);
}
/** ADMIN_NAMES에 있는 사람들과 지금 상태 */
export function adminEntries() {
    const states = loadStates();
    const players = world.getAllPlayers();
    return ADMIN_NAMES.map((name) => {
        const p = players.find((x) => x.name.toLowerCase() === name.toLowerCase());
        const st = states[name.toLowerCase()];
        return {
            name: p?.name ?? name,
            isAdmin: p ? isEconAdmin(p) : st === "on",
            online: !!p,
        };
    });
}
/** 관리자 권한 빼기. 접속 중이면 바로, 아니면 다음 접속 때 태그를 지워요 */
export function removeAdmin(by, name) {
    if (!canRemoveAdmins(by))
        return;
    const states = loadStates();
    const key = name.toLowerCase();
    const p = world.getAllPlayers().find((x) => x.name.toLowerCase() === key);
    if (p) {
        p.removeTag(ADMIN_TAG);
        showLabel(p, false);
        states[key] = "off";
        if (p.id !== by.id)
            p.sendMessage("§e관리자가 내 관리자 권한을 뺐어요.");
    }
    else
        states[key] = "pending";
    saveStates(states);
    addLog("관리자", [by.name, name], `${by.name}이(가) ${name}의 관리자 권한을 뺌${p ? "" : " (다음 접속 때 적용)"}`);
}
/** 관리자 이름 앞에 붙는 표시 (머리 위 이름표) */
export const ADMIN_LABEL = "§6[관리자]§r ";
/** 관리자는 머리 위 이름표에 [관리자]를 붙이고, 관리자가 아니면 원래 이름으로 돌려요 */
function showLabel(p, admin) {
    const want = admin ? ADMIN_LABEL + p.name : p.name;
    // 관리자 표시가 아닌 다른 이름표(다른 기능이 붙인 것)는 건드리지 않아요
    if (!admin && !p.nameTag.startsWith(ADMIN_LABEL))
        return;
    if (p.nameTag !== want)
        p.nameTag = want;
}
function syncAccess() {
    const states = loadStates();
    let changed = false;
    for (const p of world.getAllPlayers()) {
        try {
            const key = p.name.toLowerCase();
            // /tag로 붙인 econ_admin 태그를 '관리자' 태그로 바꿔요 (목록에 없는 사람이면 지우기만 해요)
            if (p.hasTag(GRANT_TAG)) {
                p.removeTag(GRANT_TAG);
                if (nameIn(ADMIN_NAMES, p.name))
                    p.addTag(ADMIN_TAG);
                else
                    addLog("관리자", [p.name], `관리자 목록에 없는 ${p.name}의 관리자 태그를 지움`);
            }
            const d = decideAdmin(nameIn(ADMIN_NAMES, p.name), p.hasTag(ADMIN_TAG), states[key]);
            if (d.tag === "add")
                p.addTag(ADMIN_TAG);
            else if (d.tag === "remove")
                p.removeTag(ADMIN_TAG);
            if (d.state !== states[key]) {
                if (d.state)
                    states[key] = d.state;
                else
                    delete states[key];
                changed = true;
            }
            const admin = isEconAdmin(p);
            showLabel(p, admin);
            // 관리자가 아닌 사람은 크리에이티브 모드를 쓸 수 없어요 (운영자여도요)
            if (!admin && p.getGameMode() === GameMode.Creative) {
                p.setGameMode(GameMode.Survival);
                p.sendMessage(CREATIVE_BLOCKED);
            }
            if (d.event === "not_listed")
                addLog("관리자", [p.name], `관리자 목록에 없는 ${p.name}의 관리자 태그를 지움`);
            else if (d.event === "granted")
                addLog("관리자", [p.name], `${p.name}이(가) 관리자가 됨`);
            else if (d.event === "restored")
                addLog("관리자", [p.name], `${p.name}의 관리자 태그가 메뉴가 아닌 방법으로 빠져서 다시 붙임`);
        }
        catch {
            // 플레이어가 막 나간 경우
        }
    }
    if (changed)
        saveStates(states);
}
export const CREATIVE_BLOCKED = "§c크리에이티브 모드는 관리자만 쓸 수 있어요.";
export function setupAdminAccess() {
    system.runInterval(syncAccess, 20);
    // /gamemode 등으로 크리에이티브 모드로 바꾸려 하면 막아요 (관리자만 돼요)
    world.beforeEvents.playerGameModeChange.subscribe((ev) => {
        if (ev.toGameMode !== GameMode.Creative || isEconAdmin(ev.player))
            return;
        ev.cancel = true;
        const p = ev.player;
        system.run(() => {
            if (p.isValid)
                p.sendMessage(CREATIVE_BLOCKED);
        });
    });
}
