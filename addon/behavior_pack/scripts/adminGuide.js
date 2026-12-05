// 관리자 가이드북: econ_admin 태그가 있는 사람에게만 저절로 생기고, 태그가 없어지면 사라져요.
// 다른 사람 손에 들어가면 지우고, 바닥에 떨어지면 바로 없애요. 태그가 없는 사람은 읽을 수 없어요.
import { EntityComponentTypes, ItemStack, system, world } from "@minecraft/server";
import { isEconAdmin } from "./admin.js";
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
                        `${ADMIN_TAG} 태그가 있는 사람만 메뉴가 열려요.`,
                        "명령어 이름은 모두의 명령어 목록에 보이지만, 태그가 없는 사람이 쓰면 아무 일도 일어나지 않아요.",
                        "치트는 필요 없어요.",
                    ].join("\n"),
                },
                {
                    title: "돈 관리",
                    body: () => [
                        "한 번이라도 접속한 사람을 골라서:",
                        "- 돈 주기: 입력한 만큼 더해요.",
                        "- 돈 빼기: 입력한 만큼 빼요. 잔액보다 많으면 0원까지만 빠져요.",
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
            ],
        },
        {
            title: `${ADMIN_TAG} 권한`,
            body: () => [
                `§l${ADMIN_TAG} 태그가 있으면§r`,
                "",
                "- /관리 메뉴를 쓸 수 있어요.",
                "- 스폰지역과 모든 땅에서 보호를 받지 않아요:",
                "  블록 부수기·놓기, 상자·문·버튼 등 사용, 양동이,",
                "  동물·주민·갑옷 거치대 공격, 떨어진 아이템 줍기",
                "- 이 관리자 가이드북이 저절로 생겨요.",
                "",
                "§l그대로인 것§r",
                "- PvP 규칙 (스폰지역·남의 땅 PvP는 똑같이 막혀요)",
                "- 돈, 땅, 상점 가격",
            ].join("\n"),
        },
        {
            title: "태그 붙이기·빼기",
            body: () => [
                "태그를 붙이고 빼려면 §c치트가 켜져 있어야§r 해요.",
                "(치트를 한 번이라도 켠 월드는 업적을 얻을 수 없어요.)",
                "",
                `붙이기: /tag 닉네임 add ${ADMIN_TAG}`,
                `빼기:   /tag 닉네임 remove ${ADMIN_TAG}`,
                "확인:   /tag 닉네임 list",
                "",
                "나 자신에게는 닉네임 대신 @s 를 써요.",
                "태그는 치트를 꺼도 남아요. 다 쓰면 치트를 끄기 전에 먼저 빼세요.",
            ].join("\n"),
        },
        {
            title: "비밀 지키기",
            body: () => [
                "관리자 기능은 다른 가이드북이나 상점 어디에도 나오지 않아요.",
                "",
                "- 이 책은 태그가 있는 사람에게만 생기고, 태그를 빼면 사라져요.",
                "- 다른 사람에게 주거나 바닥에 버리면 바로 없어져요.",
                "  (상자에 넣어 두면 그대로 남으니 넣지 마세요.)",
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
export function setupAdminGuide() {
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
