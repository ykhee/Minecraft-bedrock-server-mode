// 땅·스폰지역 경계 지키기
// - 밖에서 흘러 들어오는 물·용암: 경계 칸을 보이지 않는 벽(방벽)으로 막고, 밖의 물·용암이 없어지면 벽을 치워요.
// - 밖에서 번져 오는 불: 경계 안쪽 2칸 안의 불을 꺼요.
// 플레이어 가까이 있는 땅만 살펴요 (멀리 있는 곳은 물·불이 움직이지 않아요).
import { BlockVolume, system, world } from "@minecraft/server";
import { PROP } from "../config.js";
import { rectsContain } from "./geometry.js";
import { SPAWN_RECT } from "./rules.js";
import { allLands } from "./store.js";
const OVERWORLD = "minecraft:overworld";
const BARRIER = "minecraft:barrier";
const WATER = ["minecraft:water", "minecraft:flowing_water"];
const LAVA = ["minecraft:lava", "minecraft:flowing_lava"];
const FIRE = ["minecraft:fire", "minecraft:soul_fire"];
/** 플레이어가 이만큼(블록) 안에 있는 경계만 살펴요 */
const NEAR = 80;
/** 플레이어 높이에서 위아래로 이만큼만 살펴요 */
const HALF_HEIGHT = 40;
const MAX_BARRIERS = 600;
let barriers = [];
function loadBarriers() {
    const v = world.getDynamicProperty(PROP.barriers);
    if (typeof v !== "string")
        return;
    try {
        const arr = JSON.parse(v);
        if (Array.isArray(arr)) {
            barriers = arr.filter((b) => !!b && [b.x, b.y, b.z, b.ox, b.oz].every((n) => typeof n === "number"));
        }
    }
    catch {
        barriers = [];
    }
}
function saveBarriers() {
    world.setDynamicProperty(PROP.barriers, JSON.stringify(barriers));
}
/** 지키는 구역: 모든 땅 + 스폰지역 */
function guardedAreas() {
    return [[SPAWN_RECT], ...allLands().map((l) => l.rects)];
}
function areaOf(x, z) {
    return guardedAreas().find((rects) => rectsContain(rects, x, z));
}
function liquidKind(id) {
    if (WATER.includes(id))
        return "water";
    if (LAVA.includes(id))
        return "lava";
    return undefined;
}
function depthOf(block) {
    try {
        const d = block.permutation.getState("liquid_depth");
        return typeof d === "number" ? d : 0;
    }
    catch {
        return 0;
    }
}
/** 물·용암이 밖에서 안으로 흐르는 중인지: 밖의 칸이 근원에 더 가까우면 (깊이 값이 더 작으면) 들어오는 중이에요 */
function flowingIn(inside, outside) {
    const kind = liquidKind(inside.typeId);
    if (!kind || !outside || liquidKind(outside.typeId) !== kind)
        return false;
    const din = depthOf(inside);
    if (din === 0 || din >= 8)
        return false; // 근원 블록이거나 위에서 떨어지는 물
    const dout = depthOf(outside);
    const effOut = dout >= 8 ? 0 : dout;
    return effOut < din;
}
/** 경계 밖 가까이에 불이나 용암이 있는지 */
function fireOutsideNear(dim, ox, y, oz, dx, dz) {
    // 밖으로 3칸, 옆으로 ±2칸, 위아래 -2~+3칸
    const xs = dx !== 0 ? [ox, ox + dx * 2] : [ox - 2, ox + 2];
    const zs = dz !== 0 ? [oz, oz + dz * 2] : [oz - 2, oz + 2];
    try {
        const vol = new BlockVolume({ x: Math.min(...xs), y: y - 2, z: Math.min(...zs) }, { x: Math.max(...xs), y: y + 3, z: Math.max(...zs) });
        const found = dim.getBlocks(vol, { includeTypes: [...FIRE, ...LAVA] }, true);
        return found.getCapacity() > 0;
    }
    catch {
        return false;
    }
}
const PERMANENT_FIRE_BASE = /(netherrack|magma|soul_sand|soul_soil|bedrock)/;
/** 각 변의 안쪽 2칸 띠 */
const SIDES = [
    { dx: 0, dz: -1, vol: (r) => ({ x1: r.x1, z1: r.z1, x2: r.x2, z2: Math.min(r.z2, r.z1 + 1) }) },
    { dx: 0, dz: 1, vol: (r) => ({ x1: r.x1, z1: Math.max(r.z1, r.z2 - 1), x2: r.x2, z2: r.z2 }) },
    { dx: -1, dz: 0, vol: (r) => ({ x1: r.x1, z1: r.z1, x2: Math.min(r.x2, r.x1 + 1), z2: r.z2 }) },
    { dx: 1, dz: 0, vol: (r) => ({ x1: Math.max(r.x1, r.x2 - 1), z1: r.z1, x2: r.x2, z2: r.z2 }) },
];
let changedBarriers = false;
function handleBlock(dim, rects, r, side, loc) {
    const block = dim.getBlock(loc);
    if (!block)
        return;
    // 경계에서 몇 칸 안쪽인지 (0 = 맨 바깥 줄)
    const depth = side.dz < 0 ? loc.z - r.z1 : side.dz > 0 ? r.z2 - loc.z : side.dx < 0 ? loc.x - r.x1 : r.x2 - loc.x;
    const ox = loc.x + side.dx * (depth + 1);
    const oz = loc.z + side.dz * (depth + 1);
    if (rectsContain(rects, ox, oz))
        return; // 합친 땅의 안쪽 이음매
    const id = block.typeId;
    if (FIRE.includes(id)) {
        let base = "";
        try {
            base = block.below()?.typeId ?? "";
        }
        catch {
            base = "";
        }
        if (PERMANENT_FIRE_BASE.test(base))
            return;
        if (!fireOutsideNear(dim, ox, loc.y, oz, side.dx, side.dz))
            return;
        block.setType("minecraft:air");
        return;
    }
    if (depth !== 0)
        return;
    let outside;
    try {
        outside = dim.getBlock({ x: ox, y: loc.y, z: oz });
    }
    catch {
        outside = undefined;
    }
    if (!flowingIn(block, outside))
        return;
    if (barriers.length >= MAX_BARRIERS) {
        block.setType("minecraft:air");
        return;
    }
    block.setType(BARRIER);
    barriers.push({ x: loc.x, y: loc.y, z: loc.z, ox, oz });
    changedBarriers = true;
}
function scan() {
    const dim = world.getDimension(OVERWORLD);
    const players = world.getPlayers().filter((p) => p.dimension.id === OVERWORLD).map((p) => p.location);
    if (players.length === 0)
        return;
    const minY = dim.heightRange.min;
    const maxY = dim.heightRange.max - 1;
    for (const rects of guardedAreas()) {
        for (const r of rects) {
            const near = players.filter((p) => p.x >= r.x1 - NEAR && p.x <= r.x2 + 1 + NEAR && p.z >= r.z1 - NEAR && p.z <= r.z2 + 1 + NEAR);
            if (near.length === 0)
                continue;
            const y1 = Math.max(minY, Math.floor(Math.min(...near.map((p) => p.y))) - HALF_HEIGHT);
            const y2 = Math.min(maxY, Math.floor(Math.max(...near.map((p) => p.y))) + HALF_HEIGHT);
            const px1 = Math.floor(Math.min(...near.map((p) => p.x))) - NEAR;
            const px2 = Math.floor(Math.max(...near.map((p) => p.x))) + NEAR;
            const pz1 = Math.floor(Math.min(...near.map((p) => p.z))) - NEAR;
            const pz2 = Math.floor(Math.max(...near.map((p) => p.z))) + NEAR;
            for (const side of SIDES) {
                const v = side.vol(r);
                const x1 = Math.max(v.x1, px1);
                const x2 = Math.min(v.x2, px2);
                const z1 = Math.max(v.z1, pz1);
                const z2 = Math.min(v.z2, pz2);
                if (x1 > x2 || z1 > z2 || y1 > y2)
                    continue;
                let found;
                try {
                    found = dim.getBlocks(new BlockVolume({ x: x1, y: y1, z: z1 }, { x: x2, y: y2, z: z2 }), { includeTypes: [...WATER, ...LAVA, ...FIRE] }, true);
                }
                catch {
                    continue;
                }
                for (const loc of found.getBlockLocationIterator()) {
                    try {
                        handleBlock(dim, rects, r, side, loc);
                    }
                    catch {
                        // 무시
                    }
                }
            }
        }
    }
    if (changedBarriers) {
        changedBarriers = false;
        saveBarriers();
    }
}
/** 밖의 물·용암이 없어졌거나 땅이 없어진 곳의 방벽을 치워요 */
function cleanBarriers() {
    if (barriers.length === 0)
        return;
    const dim = world.getDimension(OVERWORLD);
    const keep = [];
    let changed = false;
    for (const b of barriers) {
        if (!dim.isChunkLoaded(b)) {
            keep.push(b);
            continue;
        }
        let block;
        try {
            block = dim.getBlock(b);
        }
        catch {
            block = undefined;
        }
        if (!block || block.typeId !== BARRIER) {
            changed = true; // 누가 치웠어요
            continue;
        }
        const area = areaOf(b.x, b.z);
        const stillBorder = !!area && !rectsContain(area, b.ox, b.oz);
        let outsideLiquid = false;
        try {
            const out = dim.getBlock({ x: b.ox, y: b.y, z: b.oz });
            outsideLiquid = !!out && !!liquidKind(out.typeId);
        }
        catch {
            outsideLiquid = true; // 확인할 수 없으면 그대로 둬요
        }
        if (stillBorder && outsideLiquid) {
            keep.push(b);
            continue;
        }
        try {
            block.setType("minecraft:air");
        }
        catch {
            keep.push(b);
            continue;
        }
        changed = true;
    }
    if (changed) {
        barriers = keep;
        saveBarriers();
    }
}
export function setupBorderGuard() {
    loadBarriers();
    system.runInterval(() => {
        try {
            scan();
        }
        catch (e) {
            console.warn("[econ] 경계 검사 오류: " + e);
        }
    }, 10);
    system.runInterval(cleanBarriers, 40);
}
