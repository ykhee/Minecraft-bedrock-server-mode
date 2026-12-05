// 땅 데이터 저장소: 월드 동적 속성에 JSON으로 나눠서 저장해요.
import { world } from "@minecraft/server";
import { PROP } from "../config.js";
import { totalArea } from "./geometry.js";
import { zoneAt as pureZoneAt } from "./rules.js";
/** 한 칸에 담는 글자 수 (한글이 3바이트라도 32KB 한도를 넘지 않게) */
const CHUNK = 8000;
let lands = [];
function isRect(r) {
    const o = r;
    return !!o && [o.x1, o.z1, o.x2, o.z2].every((n) => typeof n === "number" && isFinite(n));
}
function sanitize(raw) {
    if (!Array.isArray(raw))
        return [];
    const out = [];
    for (const l of raw) {
        if (!l || typeof l.id !== "number" || typeof l.ownerId !== "string" || !Array.isArray(l.rects))
            continue;
        const rects = l.rects.filter(isRect);
        if (rects.length === 0)
            continue;
        out.push({
            id: l.id,
            ownerId: l.ownerId,
            ownerName: typeof l.ownerName === "string" ? l.ownerName : "?",
            name: typeof l.name === "string" ? l.name : "땅 " + l.id,
            rects,
            allowed: Array.isArray(l.allowed) ? l.allowed.filter((a) => typeof a === "string") : [],
            paid: typeof l.paid === "number" ? Math.max(0, Math.round(l.paid)) : 0,
            home: l.home && typeof l.home.x === "number" ? l.home : undefined,
        });
    }
    return out;
}
/** 월드가 열린 뒤 한 번 불러와요 */
export function loadLands() {
    const n = world.getDynamicProperty(PROP.landsCount);
    if (typeof n !== "number" || n <= 0) {
        lands = [];
        return;
    }
    let json = "";
    for (let i = 0; i < n; i++) {
        const part = world.getDynamicProperty(PROP.landsChunk(i));
        if (typeof part === "string")
            json += part;
    }
    try {
        lands = sanitize(JSON.parse(json));
    }
    catch (e) {
        console.warn("[econ] 땅 데이터를 읽지 못했어요: " + e);
        lands = [];
    }
}
function saveLands() {
    const json = JSON.stringify(lands);
    const old = world.getDynamicProperty(PROP.landsCount);
    const parts = [];
    for (let i = 0; i < json.length; i += CHUNK)
        parts.push(json.slice(i, i + CHUNK));
    for (let i = 0; i < parts.length; i++)
        world.setDynamicProperty(PROP.landsChunk(i), parts[i]);
    if (typeof old === "number") {
        for (let i = parts.length; i < old; i++)
            world.setDynamicProperty(PROP.landsChunk(i), undefined);
    }
    world.setDynamicProperty(PROP.landsCount, parts.length);
}
export function allLands() {
    return lands;
}
export function landsOf(ownerId) {
    return lands.filter((l) => l.ownerId === ownerId);
}
export function getLand(id) {
    return lands.find((l) => l.id === id);
}
/** 위치의 구역 (야생 / 스폰지역 / 땅) */
export function zoneAt(dimensionId, x, z) {
    return pureZoneAt(dimensionId, x, z, lands);
}
function nextId() {
    const v = world.getDynamicProperty(PROP.landNextId);
    const id = typeof v === "number" ? v : lands.reduce((m, l) => Math.max(m, l.id), 0) + 1;
    world.setDynamicProperty(PROP.landNextId, id + 1);
    return id;
}
export function addLand(data) {
    const land = { ...data, id: nextId() };
    lands.push(land);
    saveLands();
    return land;
}
/** 땅 정보를 바꾼 뒤 저장해요 */
export function saveLand(_land) {
    saveLands();
}
export function removeLand(id) {
    lands = lands.filter((l) => l.id !== id);
    saveLands();
}
/** keep 땅에 absorb 땅을 합쳐요. 이름과 허락 목록은 keep 것을 써요. */
export function mergeLands(keep, absorb) {
    keep.rects = [...keep.rects, ...absorb.rects];
    keep.paid += absorb.paid;
    if (!keep.home && absorb.home)
        keep.home = absorb.home;
    lands = lands.filter((l) => l.id !== absorb.id);
    saveLands();
}
export function landArea(land) {
    return totalArea(land.rects);
}
/** 주인이 이름을 바꿨으면 땅 정보의 주인 이름도 고쳐요 */
export function refreshOwnerName(ownerId, name) {
    let changed = false;
    for (const l of lands) {
        if (l.ownerId === ownerId && l.ownerName !== name) {
            l.ownerName = name;
            changed = true;
        }
    }
    if (changed)
        saveLands();
}
