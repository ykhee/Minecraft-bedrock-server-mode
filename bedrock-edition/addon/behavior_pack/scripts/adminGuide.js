// 관리자 가이드북: econ_admin 태그가 있는 사람에게만 저절로 생기고, 태그가 없어지면 사라져요.
// 다른 사람 손에 들어가면 지우고, 바닥에 떨어지면 바로 없애고, 이 책이 든 상자·수레 등은 아무도 열 수 없어요.
// 태그를 붙이는 방법은 책에 넣지 않아요 (GitHub 문서에만 있어요).
import { BlockComponentTypes, EntityComponentTypes, ItemStack, system, world } from "@minecraft/server";
import { isEconAdmin } from "./adminAccess.js";
import { ADMIN_TAG } from "./config.js";
import { ADMIN_GUIDE_ID, LAND_REFUND_RATE } from "./data/prices.js";
import { showToc } from "./items/guidebooks.js";
import { runExclusive } from "./util/forms.js";
import { countItems, giveStack, removeItems } from "./util/inventory.js";
const TITLE = "관리자 가이드북";
const isBook = (s) => s.typeId === ADMIN_GUIDE_ID;
function sections() {
    const refund = Math.round(LAND_REFUND_RATE * 100);
    return [
        {
            title: "/관리 명령어",
            children: () => [
                {
                    title: "여는 법",
                    body: () => [
                        "§l/관리§r  §7(안 되면 /admin 또는 /econ:관리)",
                        "",
                        "관리자만 메뉴가 열려요.",
                        "관리자 = 이 서버의 관리자 목록에 있고 태그도 있는 사람이에요.",
                        "명령어 이름은 모두의 명령어 목록에 보이지만, 태그가 없는 사람이 쓰면 아무 일도 일어나지 않아요.",
                        "치트는 필요 없어요.",
                    ].join("\n"),
                },
                {
                    title: "돈 관리",
                    body: () => [
                        "한 번이라도 접속한 사람을 골라서:",
                        "- 돈 주기: 입력한 만큼 더해요.",
                        "- 돈 빼기: 입력한 만큼 빼요. 잔액보다 많이 빼면 음수가 돼요.",
                        "  (음수인 사람은 0원 이상이 될 때까지 살 수도, 보낼 수도 없어요)",
                        "- 돈 정하기: 입력한 금액으로 바꿔요.",
                        "",
                        "그 사람이 접속해 있으면 '관리자가 돈을 바꿨어요' 알림이 가요.",
                        "모든 변경은 거래 기록에 남아요.",
                    ].join("\n"),
                },
                {
                    title: "거래 기록",
                    body: () => [
                        "송금, 상점 구매·판매, 땅 구매·포기, 관리자의 돈 변경·땅 삭제·스폰 다시 짓기가 남아요.",
                        "",
                        "- 전체 최근 기록 또는 사람별 기록을 골라요.",
                        "- 새것부터 40개까지 보여줘요. 시간은 한국 시간이에요.",
                        "- 최근 300개까지 저장되고, 그보다 오래된 것은 지워져요.",
                    ].join("\n"),
                },
                {
                    title: "땅 관리",
                    body: () => [
                        "서버의 모든 땅이 주인 이름 순서로 나와요. 땅을 고르면:",
                        "- 순간이동: 그 땅의 '집' 거치대나 가운데로 가요.",
                        "- 경계 보기: 30초 동안 경계를 불꽃으로 보여줘요. (나에게만 보여요)",
                        `- 땅 삭제: 땅값의 ${refund}%를 주인에게 돌려주거나, 돌려주지 않고 지워요.`,
                        "",
                        "지운 땅의 블록은 그대로 남고, 누구의 땅도 아닌 곳이 돼요.",
                        "주인이 접속해 있으면 알림이 가요.",
                    ].join("\n"),
                },
                {
                    title: "스폰·상점 복구",
                    body: () => [
                        "- 상점 NPC 다시 만들기: 상점 주인 3명을 지우고 새로 만들어요. 스폰지역 근처에서 해야 해요.",
                        "- 스폰 광장 다시 짓기: 스폰지역 (-23,-23)~(23,23) 안의 바닥 위 블록을 §c모두 지우고§r 처음처럼 광장과 상점을 지어요.",
                        "  스폰지역 안에 있던 사람은 광장 가운데로 옮겨져요.",
                    ].join("\n"),
                },
                {
                    title: "크리에이티브 모드",
                    body: () => [
                        "- 크리에이티브 모드로 바꾸기 / 서바이벌 모드로 바꾸기: 나의 게임 모드를 바꿔요.",
                        "  치트는 필요 없어요.",
                        "",
                        "크리에이티브 모드는 §l관리자만§r 쓸 수 있어요.",
                        "관리자가 아닌 사람은 운영자여도 /gamemode 등으로 바꿀 수 없고,",
                        "크리에이티브 모드인 채로 있으면 1초 안에 서바이벌 모드로 바뀌어요.",
                        "관리자 권한이 없어지면 나도 서바이벌 모드로 바뀌어요.",
                    ].join("\n"),
                },
                {
                    title: "관리자 권한",
                    body: () => [
                        "관리자 권한을 뺄 수 있는 사람에게만 이 메뉴가 보여요.",
                        "",
                        "- 관리자가 될 수 있는 사람의 목록과 지금 관리자인지가 나와요.",
                        "- 관리자를 고르면 권한을 뺄 수 있어요. 나 자신도 뺄 수 있어요.",
                        "- 접속하지 않은 사람은 다음에 접속할 때 빠져요.",
                        "",
                        "관리자 권한은 §l이 메뉴로만§r 뺄 수 있어요.",
                        "다른 방법으로 태그가 빠지면 1초 안에 다시 생겨요.",
                    ].join("\n"),
                },
            ],
        },
        {
            title: "관리자가 되면",
            body: () => [
                `§l관리자 목록에 있고 ${ADMIN_TAG} 태그가 있으면§r`,
                "",
                "- /관리 메뉴를 쓸 수 있어요.",
                "- 스폰지역과 모든 땅에서 보호를 받지 않아요:",
                "  블록 부수기·놓기, 상자·문·버튼 등 사용, 양동이,",
                "  동물·주민·갑옷 거치대 공격, 떨어진 아이템 줍기",
                "- 이 관리자 가이드북이 저절로 생겨요. 권한이 없어지면 사라져요.",
                "- 크리에이티브 모드를 쓸 수 있어요.",
                "- 이름 앞에 [관리자]가 붙어요.",
                "",
                "§l관리자 목록§r",
                "- 목록에 없는 사람에게 태그가 붙으면 1초 안에 지워져요.",
                "- 관리자의 태그가 /관리 메뉴가 아닌 방법으로 빠지면 다시 붙어요.",
                "",
                "§l그대로인 것§r",
                "- PvP 규칙 (스폰지역·남의 땅 PvP는 똑같이 막혀요)",
                "- 돈, 땅, 상점 가격",
            ].join("\n"),
        },
        {
            title: "비밀 지키기",
            body: () => [
                "관리자 기능은 다른 가이드북이나 상점 어디에도 나오지 않아요.",
                "",
                "- 이 책은 태그가 있는 사람에게만 생겨요.",
                "- 다른 사람에게 주거나 바닥에 버리면 바로 없어져요.",
                "- 이 책을 상자에 넣으면 그 상자는 §c아무도 열 수 없게§r 돼요 (나도요).",
                "  상자를 부수면 책은 사라지고 나머지 물건은 떨어져요.",
                "- 태그가 없는 사람은 이 책을 열 수 없어요.",
                "- 책을 잃어버려도 태그가 있으면 1초 안에 다시 생겨요.",
            ].join("\n"),
        },
    ];
}
/** 태그가 있는 사람에게는 책 1권, 없는 사람에게서는 책을 없애요 */
function syncBooks() {
    for (const p of world.getAllPlayers()) {
        try {
            const has = countItems(p, isBook);
            if (isEconAdmin(p)) {
                if (has === 0) {
                    giveStack(p, new ItemStack(ADMIN_GUIDE_ID, 1));
                    p.sendMessage(`§e${TITLE}을(를) 받았어요.`);
                }
                else if (has > 1)
                    removeItems(p, isBook, has - 1);
            }
            else if (has > 0) {
                removeItems(p, isBook, has);
            }
        }
        catch {
            // 플레이어가 막 나간 경우
        }
    }
}
function containerHasBook(c) {
    if (!c)
        return false;
    for (let i = 0; i < c.size; i++) {
        const s = c.getItem(i);
        if (s && s.typeId === ADMIN_GUIDE_ID)
            return true;
    }
    return false;
}
function blockHasBook(b) {
    try {
        return !!b && containerHasBook(b.getComponent(BlockComponentTypes.Inventory)?.container);
    }
    catch {
        return false;
    }
}
/** 이 블록(큰 상자면 붙은 옆 칸까지)에 관리자 가이드북이 들어 있는지 */
function storageHasBook(b) {
    if (blockHasBook(b))
        return true;
    if (!/chest$/.test(b.typeId))
        return false;
    for (const n of [b.north(), b.south(), b.east(), b.west()]) {
        if (n && n.typeId === b.typeId && blockHasBook(n))
            return true;
    }
    return false;
}
function entityHasBook(e) {
    if (e.typeId === "minecraft:player")
        return false;
    try {
        return containerHasBook(e.getComponent(EntityComponentTypes.Inventory)?.container);
    }
    catch {
        return false;
    }
}
function lockedMessage(player) {
    system.run(() => {
        if (player.isValid)
            player.onScreenDisplay.setActionBar("§c열 수 없어요.");
    });
}
export function setupAdminGuide() {
    // 관리자 가이드북이 든 상자·통·셜커 상자·호퍼 등은 아무도 열 수 없어요.
    world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
        if (storageHasBook(ev.block)) {
            ev.cancel = true;
            if (ev.isFirstEvent)
                lockedMessage(ev.player);
        }
    });
    // 상자 달린 수레·보트, 당나귀 등도 마찬가지예요.
    world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
        if (entityHasBook(ev.target)) {
            ev.cancel = true;
            lockedMessage(ev.player);
        }
    });
    system.runInterval(syncBooks, 20);
    // 바닥에 떨어진 관리자 가이드북은 바로 없애요.
    world.afterEvents.entitySpawn.subscribe((ev) => {
        const e = ev.entity;
        if (!e.isValid)
            return;
        try {
            const item = e.getComponent(EntityComponentTypes.Item);
            if (item && item.itemStack.typeId === ADMIN_GUIDE_ID)
                e.remove();
        }
        catch {
            // 무시
        }
    });
    world.afterEvents.itemUse.subscribe((ev) => {
        if (ev.itemStack.typeId !== ADMIN_GUIDE_ID)
            return;
        const player = ev.source;
        if (!isEconAdmin(player))
            return;
        runExclusive(player, async () => {
            await showToc(player, TITLE, sections(), false);
        });
    });
}
