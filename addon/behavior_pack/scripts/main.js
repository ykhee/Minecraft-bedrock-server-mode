// 경제 서버 애드온 시작점
import { system, world } from "@minecraft/server";
import { openAdmin } from "./admin.js";
import { setupAdminAccess } from "./adminAccess.js";
import { setupAdminGuide } from "./adminGuide.js";
import { registerCommands } from "./commands.js";
import { PROP } from "./config.js";
import { setupDeathHandling } from "./items/death.js";
import { setupGuidebooks } from "./items/guidebooks.js";
import { setupReturnTickets } from "./items/returnTicket.js";
import { setupBorderGuard } from "./land/border.js";
import { openHome, setupHomes } from "./land/home.js";
import { setupProtection } from "./land/protect.js";
import { loadLands, refreshOwnerName } from "./land/store.js";
import { setupLandTicket } from "./land/ticket.js";
import { rememberName, startMoneyHud } from "./money.js";
import { openRanking } from "./ranking.js";
import { setupShopNpcs } from "./shop/npc.js";
import { ensureSpawnBuilt, isSpawnBuilt, setupSpawnArea, spawnFloorY } from "./spawn/spawn.js";
// 명령어는 월드가 열리기 전에 등록해야 해요.
system.beforeEvents.startup.subscribe((ev) => {
    registerCommands(ev.customCommandRegistry, { openHome, openRanking, openAdmin });
});
function onPlayerReady(player) {
    if (!player.isValid)
        return;
    rememberName(player);
    refreshOwnerName(player.id, player.name);
    const key = PROP.seen(player.id);
    if (world.getDynamicProperty(key) === true)
        return;
    world.setDynamicProperty(key, true);
    const F = spawnFloorY();
    if (isSpawnBuilt() && F !== undefined && player.dimension.id === "minecraft:overworld") {
        player.teleport({ x: 0.5, y: F + 1, z: 0.5 });
    }
    player.sendMessage("§e[경제 서버]§r 어서 오세요! 스폰 남쪽에 상점 3곳이 있어요.\n" +
        "§7- 판매 상점에서 물건을 팔아 돈을 벌고, 구매 상점·특별 상점에서 써요.\n" +
        "§7- 구매 상점의 '가이드북'에서 설명서 3권을 0원에 받을 수 있어요.");
}
world.afterEvents.worldLoad.subscribe(() => {
    loadLands();
    try {
        // 인벤토리 저장권: 게임은 항상 물건을 지키고, 저장권이 없을 때만 스크립트가 떨어뜨려요.
        world.gameRules.keepInventory = true;
        if (isSpawnBuilt())
            world.gameRules.spawnRadius = 0;
    }
    catch (e) {
        console.warn("[econ] 게임 규칙을 바꾸지 못했어요: " + e);
    }
    startMoneyHud();
    setupShopNpcs();
    setupSpawnArea();
    setupReturnTickets();
    setupDeathHandling();
    setupGuidebooks();
    setupAdminAccess();
    setupAdminGuide();
    setupLandTicket();
    setupHomes();
    setupProtection();
    setupBorderGuard();
    world.afterEvents.playerSpawn.subscribe((ev) => {
        if (!ev.initialSpawn)
            return;
        ensureSpawnBuilt();
        onPlayerReady(ev.player);
    });
    ensureSpawnBuilt();
    for (const p of world.getAllPlayers())
        onPlayerReady(p);
});
