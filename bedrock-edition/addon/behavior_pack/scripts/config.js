// 애드온 전체에서 쓰는 설정 값
export const NPC_TYPE = "econ:shop_npc";
/** 이 태그가 있고 ADMIN_NAMES에 있는 사람은 땅·스폰 보호를 받지 않고, /관리 메뉴와 관리자 가이드북을 써요.
 *  태그 목록(/tag 닉네임 list)에 이 이름으로 보여요 */
export const ADMIN_TAG = "관리자";
/** 관리자로 만들 때 /tag로 붙이는 태그. 1초 안에 ADMIN_TAG로 바뀌어요 (목록에 없는 사람이면 그냥 지워져요) */
export const GRANT_TAG = "econ_admin";
/** 관리자가 될 수 있는 닉네임 (대소문자 구분 없음). 여기 없는 사람에게 붙은 태그는 1초 안에 지워져요 */
export const ADMIN_NAMES = ["Ykhee0215"];
/** 관리자 권한을 없앨 수 있는 닉네임. /관리 → 관리자 권한에서 빼요 (이 사람도 관리자여야 메뉴가 열려요).
 *  관리자의 태그가 이 메뉴가 아닌 방법(/tag ... remove)으로 빠지면 1초 안에 다시 붙어요 */
export const ADMIN_REMOVERS = ["Ykhee0215"];
export const SHOPS = [
    { type: "special", name: "특별 상점", x: 15, z: 21, baby: true, roof: "minecraft:purple_wool", signLine: "귀환권·저장권·땅" },
    { type: "buy", name: "구매 상점", x: 9, z: 21, baby: false, roof: "minecraft:lime_wool", signLine: "물건 사기" },
    { type: "sell", name: "판매 상점", x: 3, z: 21, baby: false, roof: "minecraft:orange_wool", signLine: "물건 팔기" },
];
/** 상점 종류를 NPC 태그로 구분해요 */
export function shopTag(type) {
    return "econ_shop_" + type;
}
/** 월드 동적 속성 이름 */
export const PROP = {
    spawnBuilt: "econ:spawn_built",
    /** 처음 접속했는지 */
    seen: (playerId) => "econ:seen:" + playerId,
    floorY: "econ:floor_y",
    /** 관리자 목록에 있는 사람의 상태 (JSON: 소문자 닉네임 → on/off/pending) */
    adminState: "econ:admin_state",
    money: (playerId) => "econ:money:" + playerId,
    playerName: (playerId) => "econ:name:" + playerId,
    landsCount: "econ:lands_n",
    landsChunk: (i) => "econ:lands_" + i,
    landNextId: "econ:land_next_id",
    barriers: "econ:barriers",
};
/** 아이템 동적 속성 이름 */
export const ITEM_PROP = {
    purchased: "econ:purchased",
    ticketDim: "econ:dim",
    ticketPos: "econ:pos",
};
/** 엔티티 동적 속성 이름 */
export const ENTITY_PROP = {
    /** TNT·TNT 카트가 생긴 구역: "wild" | "spawn" | "land:<id>" */
    origin: "econ:origin",
};
export const PURCHASED_LORE = "§7구매품 (마법부여 보너스 없음)";
