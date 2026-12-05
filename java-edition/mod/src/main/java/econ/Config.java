package econ;

import java.util.List;

/** 모드 전체에서 쓰는 설정 값 */
public final class Config {
    private Config() {}

    /** 이 태그가 있고 ADMIN_NAMES에 있는 사람은 땅·스폰 보호를 받지 않고, /관리 메뉴와 관리자 가이드북을 써요 (/tag 명령어로 붙여요) */
    public static final String ADMIN_TAG = "관리자";

    /** 관리자로 만들 때 /tag로 붙이는 태그 (자바 /tag는 한글을 받지 않아요). 1초 안에 ADMIN_TAG로 바뀌어서
     *  태그 목록(/tag 닉네임 list)에는 '관리자'로 보여요. 목록에 없는 사람이면 그냥 지워져요 */
    public static final String GRANT_TAG = "econ_admin";

    /** 관리자가 될 수 있는 닉네임 (대소문자 구분 없음). 여기 없는 사람에게 붙은 태그는 1초 안에 지워져요 */
    public static final List<String> ADMIN_NAMES = List.of("Ykhee0215");

    /** 관리자 권한을 없앨 수 있는 닉네임. /관리 → 관리자 권한에서 빼요 (이 사람도 관리자여야 메뉴가 열려요).
     *  관리자의 태그가 이 메뉴가 아닌 방법(/tag ... remove)으로 빠지면 1초 안에 다시 붙어요 */
    public static final List<String> ADMIN_REMOVERS = List.of("Ykhee0215");

    public enum ShopType { SPECIAL, BUY, SELL }

    /** 상점 한 곳: NPC가 서는 블록 (x, z), 아기 주민인지, 지붕 양털, 표지판 둘째 줄 */
    public record ShopSpot(ShopType type, String name, int x, int z, boolean baby, String roof, String signLine) {
        /** 상점 NPC에 붙이는 태그 */
        public String tag() { return "econ_shop_" + type.name().toLowerCase(); }
    }

    public static final List<ShopSpot> SHOPS = List.of(
        new ShopSpot(ShopType.SPECIAL, "특별 상점", 15, 21, true, "minecraft:purple_wool", "귀환권·저장권·땅"),
        new ShopSpot(ShopType.BUY, "구매 상점", 9, 21, false, "minecraft:lime_wool", "물건 사기"),
        new ShopSpot(ShopType.SELL, "판매 상점", 3, 21, false, "minecraft:orange_wool", "물건 팔기"));

    public static ShopSpot shop(ShopType type) {
        for (ShopSpot s : SHOPS) if (s.type() == type) return s;
        throw new IllegalArgumentException();
    }

    /** 상점 NPC 공통 태그 */
    public static final String NPC_TAG = "econ_npc";
}
