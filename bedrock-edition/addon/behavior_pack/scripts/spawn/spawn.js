// 스폰지역: 처음 한 번 평평하게 만들고 상점 건물을 지어요. 상점 NPC를 제자리에 지켜요.
import { BlockComponentTypes, BlockPermutation, BlockVolume, EntityComponentTypes, EntityInitializationCause, SignSide, system, world, } from "@minecraft/server";
import { NPC_TYPE, PROP, SHOPS, shopTag } from "../config.js";
import { SPAWN_RECT } from "../land/rules.js";
const TICKING_AREA_ID = "econ_spawn";
/** fillBlocks 한 번에 채우는 최대 블록 수 */
const MAX_FILL = 32768;
export function isSpawnBuilt() {
    return world.getDynamicProperty(PROP.spawnBuilt) === true;
}
export function spawnFloorY() {
    const v = world.getDynamicProperty(PROP.floorY);
    return typeof v === "number" ? v : undefined;
}
export function inSpawnArea(dimensionId, loc) {
    if (dimensionId !== "minecraft:overworld")
        return false;
    const x = Math.floor(loc.x);
    const z = Math.floor(loc.z);
    return x >= SPAWN_RECT.x1 && x <= SPAWN_RECT.x2 && z >= SPAWN_RECT.z1 && z <= SPAWN_RECT.z2;
}
// ─────────────────────────────────────────────────────────────
// 바닥 높이 찾기
// ─────────────────────────────────────────────────────────────
const VEGETATION = /(leaves|_log$|_wood$|stem|hyphae|vine|sapling|flower|tulip|rose|fern|bush|mushroom|snow_layer|kelp|seagrass|bamboo|sugar_cane|cactus|lily|petals|dripleaf|azalea|propagule|roots|carpet|pumpkin|melon|cocoa|berr|coral|dandelion|poppy|orchid|allium|bluet|daisy|lilac|peony|eyeblossom|web|short_grass|tall_grass|dry_grass|deadbush|leaf_litter|firefly|torch|sign|banner|bee_nest)/;
function isGround(block) {
    if (block.isAir)
        return false;
    if (block.isLiquid)
        return true;
    const id = block.typeId;
    if (id === "minecraft:grass_block" || id === "minecraft:mycelium" || id === "minecraft:podzol")
        return true;
    return !VEGETATION.test(id);
}
function findFloor(dim) {
    const min = dim.heightRange.min;
    // 하늘 끝에서 내려오며 처음 만나는 공기가 아닌 블록부터 살펴봐요 (물도 포함)
    for (let y = dim.heightRange.max - 1; y > min; y--) {
        const b = dim.getBlock({ x: 0, y, z: 0 });
        if (!b || b.isAir)
            continue;
        if (isGround(b))
            return b.y; // 물이면 수면 블록의 높이가 그대로 바닥 높이가 돼요
    }
    return 64;
}
// ─────────────────────────────────────────────────────────────
// 건설
// ─────────────────────────────────────────────────────────────
function fill(dim, x1, y1, z1, x2, y2, z2, block, filter) {
    try {
        dim.fillBlocks(new BlockVolume({ x: x1, y: y1, z: z1 }, { x: x2, y: y2, z: z2 }), block, {
            ignoreChunkBoundErrors: true,
            blockFilter: filter,
        });
    }
    catch (e) {
        console.warn(`[econ] fillBlocks 실패 (${x1},${y1},${z1})~(${x2},${y2},${z2}): ${e}`);
    }
}
function setBlock(dim, x, y, z, block) {
    try {
        dim.setBlockType({ x, y, z }, block);
    }
    catch (e) {
        console.warn(`[econ] 블록 놓기 실패 (${x},${y},${z}): ${e}`);
    }
}
function placeSign(dim, s, floor) {
    const pos = { x: s.x, y: floor + 1, z: 20 };
    try {
        // 8 = 북쪽을 바라봐요. 앞뒤 모두 같은 글을 써서 방향이 달라도 읽을 수 있어요.
        dim.setBlockPermutation(pos, BlockPermutation.resolve("minecraft:standing_sign", { ground_sign_direction: 8 }));
        const sign = dim.getBlock(pos)?.getComponent(BlockComponentTypes.Sign);
        if (sign) {
            const text = `§l${s.name}§r\n${s.signLine}\n§8주민을 누르세요`;
            sign.setText(text, SignSide.Front);
            sign.setText(text, SignSide.Back);
            sign.setWaxed(true);
        }
    }
    catch (e) {
        console.warn("[econ] 표지판 실패: " + e);
    }
}
function buildBooth(dim, s, F) {
    const x1 = s.x - 2;
    const x2 = s.x + 2;
    fill(dim, x1, F, 21, x2, F, 23, "minecraft:oak_planks");
    fill(dim, x1, F + 1, 23, x2, F + 3, 23, "minecraft:oak_planks");
    fill(dim, x1, F + 1, 21, x1, F + 3, 22, "minecraft:oak_planks");
    fill(dim, x2, F + 1, 21, x2, F + 3, 22, "minecraft:oak_planks");
    fill(dim, x1, F + 4, 20, x2, F + 4, 23, s.roof);
    setBlock(dim, s.x - 1, F + 1, 22, "minecraft:lantern");
    setBlock(dim, s.x + 1, F + 1, 22, "minecraft:lantern");
    placeSign(dim, s, F);
}
function* buildJob(dim, F) {
    const { x1, z1, x2, z2 } = SPAWN_RECT;
    const area = (x2 - x1 + 1) * (z2 - z1 + 1);
    const layers = Math.max(1, Math.floor(MAX_FILL / area));
    const top = dim.heightRange.max - 1;
    // 1) 바닥 위를 모두 비워요
    for (let y = F + 1; y <= top; y += layers) {
        fill(dim, x1, y, z1, x2, Math.min(top, y + layers - 1), z2, "minecraft:air");
        yield;
    }
    // 2) 바닥 아래를 메워요 (바다·구멍 위에도 광장이 서도록)
    fill(dim, x1, F - 3, z1, x2, F - 1, z2, "minecraft:dirt");
    yield;
    fill(dim, x1, F - 8, z1, x2, F - 4, z2, "minecraft:stone", {
        includeTypes: ["minecraft:air", "minecraft:water", "minecraft:flowing_water", "minecraft:lava", "minecraft:flowing_lava"],
    });
    yield;
    // 3) 바닥과 테두리, 길
    fill(dim, x1, F, z1, x2, F, z2, "minecraft:grass_block");
    yield;
    fill(dim, x1, F, z1, x2, F, z1, "minecraft:stone_bricks");
    fill(dim, x1, F, z2, x2, F, z2, "minecraft:stone_bricks");
    fill(dim, x1, F, z1, x1, F, z2, "minecraft:stone_bricks");
    fill(dim, x2, F, z1, x2, F, z2, "minecraft:stone_bricks");
    fill(dim, -1, F, -1, 1, F, 19, "minecraft:stone_bricks");
    fill(dim, -1, F, 18, 18, F, 19, "minecraft:stone_bricks");
    setBlock(dim, 0, F, 0, "minecraft:chiseled_stone_bricks");
    yield;
    // 4) 상점 건물
    for (const s of SHOPS) {
        buildBooth(dim, s, F);
        yield;
    }
}
function runJobAsync(gen) {
    return new Promise((resolve) => {
        function* wrapped() {
            try {
                yield* gen;
            }
            finally {
                resolve();
            }
        }
        system.runJob(wrapped());
    });
}
async function waitForChunks(dim, tries) {
    const pts = [
        { x: SPAWN_RECT.x1, y: 64, z: SPAWN_RECT.z1 },
        { x: SPAWN_RECT.x2, y: 64, z: SPAWN_RECT.z1 },
        { x: SPAWN_RECT.x1, y: 64, z: SPAWN_RECT.z2 },
        { x: SPAWN_RECT.x2, y: 64, z: SPAWN_RECT.z2 },
        { x: 0, y: 64, z: 0 },
    ];
    for (let i = 0; i < tries; i++) {
        if (pts.every((p) => dim.isChunkLoaded(p)))
            return true;
        await system.waitTicks(10);
    }
    return false;
}
let building = false;
/** 스폰지역이 아직 지어지지 않았으면 지어요 (새 월드에서 처음 한 번) */
export function ensureSpawnBuilt() {
    if (building || isSpawnBuilt())
        return;
    building = true;
    buildSpawn()
        .catch((e) => console.warn("[econ] 스폰지역 건설 실패: " + e))
        .finally(() => {
        building = false;
    });
}
/** 관리자용: 저장된 바닥 높이로 스폰지역을 처음처럼 다시 지어요. 이미 짓는 중이면 false */
export function rebuildSpawn() {
    if (building)
        return false;
    building = true;
    buildSpawn(spawnFloorY())
        .catch((e) => console.warn("[econ] 스폰지역 다시 짓기 실패: " + e))
        .finally(() => {
        building = false;
    });
    return true;
}
/** 관리자용: 상점 NPC를 모두 지우고 새로 만들어요. 스폰지역이 불러와져 있지 않으면 false */
export function recreateNpcs() {
    const F = spawnFloorY();
    if (F === undefined)
        return false;
    const dim = world.getDimension("minecraft:overworld");
    if (!SHOPS.every((s) => dim.isChunkLoaded(npcHome(s, F))))
        return false;
    for (const e of dim.getEntities({ type: NPC_TYPE }))
        e.remove();
    missingNpc.clear();
    ensureNpcs(true);
    return true;
}
/** floor를 주면 그 높이로 다시 지어요 (관리자의 다시 짓기) */
async function buildSpawn(floor) {
    const rebuild = floor !== undefined;
    const dim = world.getDimension("minecraft:overworld");
    const tam = world.tickingAreaManager;
    try {
        if (tam.hasTickingArea(TICKING_AREA_ID))
            tam.removeTickingArea(TICKING_AREA_ID);
        // 프로미스가 끝나지 않는 경우를 대비해 기다리는 시간에 한도를 둬요.
        await Promise.race([
            tam.createTickingArea(TICKING_AREA_ID, {
                dimension: dim,
                from: { x: SPAWN_RECT.x1, y: 0, z: SPAWN_RECT.z1 },
                to: { x: SPAWN_RECT.x2, y: 0, z: SPAWN_RECT.z2 },
            }),
            system.waitTicks(400),
        ]);
    }
    catch (e) {
        console.warn("[econ] 티킹 영역을 만들지 못했어요: " + e);
    }
    if (!(await waitForChunks(dim, 120))) {
        console.warn("[econ] 스폰지역 청크가 불러와지지 않아서 나중에 다시 시도해요.");
        return;
    }
    world.sendMessage("§e[경제 서버] 스폰지역과 상점을 짓고 있어요. 잠시만 기다려 주세요...");
    const F = floor ?? findFloor(dim);
    await runJobAsync(buildJob(dim, F));
    world.setDynamicProperty(PROP.floorY, F);
    world.setDefaultSpawnLocation({ x: 0, y: F + 1, z: 0 });
    world.gameRules.spawnRadius = 0;
    world.setDynamicProperty(PROP.spawnBuilt, true);
    ensureNpcs(true);
    for (const p of world.getAllPlayers()) {
        if (p.dimension.id !== "minecraft:overworld")
            continue;
        // 다시 지을 때는 스폰지역 안에 있던 사람만 광장 가운데로 옮겨요.
        if (!rebuild || inSpawnArea(p.dimension.id, p.location))
            p.teleport({ x: 0.5, y: F + 1, z: 0.5 });
    }
    world.sendMessage("§a[경제 서버] 스폰지역이 완성됐어요! 상점은 남쪽(z=21)에 있어요.");
    try {
        tam.removeTickingArea(TICKING_AREA_ID);
    }
    catch {
        // 무시
    }
}
// ─────────────────────────────────────────────────────────────
// 상점 NPC
// ─────────────────────────────────────────────────────────────
function npcHome(s, F) {
    return { x: s.x + 0.5, y: F + 1, z: s.z + 0.5 };
}
/** 청크가 막 불러와졌을 때는 NPC가 아직 안 보일 수 있어서, 두 번 연속 없을 때만 새로 만들어요 */
const missingNpc = new Map();
/** NPC가 없으면 만들고, 움직였으면 제자리·북쪽으로 돌려놔요 */
export function ensureNpcs(force = false) {
    const F = spawnFloorY();
    if (F === undefined)
        return;
    const dim = world.getDimension("minecraft:overworld");
    for (const s of SHOPS) {
        const home = npcHome(s, F);
        if (!dim.isChunkLoaded(home)) {
            missingNpc.delete(s.type);
            continue;
        }
        const found = dim.getEntities({ type: NPC_TYPE, tags: [shopTag(s.type)] });
        for (let i = 1; i < found.length; i++)
            found[i].remove();
        let npc = found[0];
        if (!npc) {
            const n = (missingNpc.get(s.type) ?? 0) + 1;
            missingNpc.set(s.type, n);
            if (!force && n < 2)
                continue;
            missingNpc.delete(s.type);
            try {
                npc = dim.spawnEntity(NPC_TYPE, home, { initialRotation: 180 });
            }
            catch (e) {
                console.warn("[econ] NPC를 만들지 못했어요: " + e);
                continue;
            }
            npc.addTag(shopTag(s.type));
            if (s.baby)
                npc.triggerEvent("econ:become_baby");
        }
        else {
            missingNpc.delete(s.type);
        }
        if (npc.nameTag !== s.name)
            npc.nameTag = s.name;
        const l = npc.location;
        if (Math.abs(l.x - home.x) > 0.15 || Math.abs(l.z - home.z) > 0.15 || Math.abs(l.y - home.y) > 0.6) {
            npc.teleport(home, { rotation: { x: 0, y: 180 } });
        }
        else {
            const r = npc.getRotation();
            if (Math.abs(Math.abs(r.y) - 180) > 1)
                npc.setRotation({ x: 0, y: 180 });
        }
    }
}
// ─────────────────────────────────────────────────────────────
// 스폰지역에 몬스터가 생기지 않게
// ─────────────────────────────────────────────────────────────
export function setupSpawnArea() {
    world.afterEvents.entitySpawn.subscribe((ev) => {
        if (ev.cause !== EntityInitializationCause.Spawned)
            return;
        const e = ev.entity;
        if (!e.isValid || !inSpawnArea(e.dimension.id, e.location))
            return;
        const fam = e.getComponent(EntityComponentTypes.TypeFamily);
        if (fam && fam.hasTypeFamily("monster"))
            e.remove();
    });
    system.runInterval(() => {
        if (isSpawnBuilt())
            ensureNpcs();
    }, 40);
}
