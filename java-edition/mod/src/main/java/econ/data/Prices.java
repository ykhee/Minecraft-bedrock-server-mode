package econ.data;

import com.google.gson.Gson;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 가격 데이터. data/econ/prices.json (베드락 애드온과 같은 값)을 읽어요.
 * 마인크래프트 코드를 쓰지 않아서 자동 테스트에서도 불러올 수 있어요.
 */
public final class Prices {
    private Prices() {}

    public static final class SellEntry { public String id, name, group; public long sell; }

    public static final class BuyEntry { public String id, name, group, special; public long buy; }

    public static final class Category<T> { public String id, name; public List<T> items = new ArrayList<>(); }

    public static final class Named { public String id, name; }

    public static final class Special { public String id, name; public long buy; }

    private static final class Data {
        long landPricePerBlock;
        double landRefundRate;
        double enchantBonusPerLevel;
        Map<String, Special> special;
        List<Named> guidebooks;
        List<Named> rare;
        List<Category<SellEntry>> sell;
        List<Category<BuyEntry>> buy;
    }

    private static final Data DATA = load();

    private static Data load() {
        try (InputStream in = Prices.class.getResourceAsStream("/data/econ/prices.json")) {
            if (in == null) throw new IllegalStateException("prices.json 이 없어요");
            return new Gson().fromJson(new InputStreamReader(in, StandardCharsets.UTF_8), Data.class);
        } catch (Exception e) {
            throw new IllegalStateException("prices.json 을 읽지 못했어요", e);
        }
    }

    /** 땅 1칸 가격 */
    public static final long LAND_PRICE_PER_BLOCK = DATA.landPricePerBlock;
    /** 땅을 포기할 때 돌려받는 비율 */
    public static final double LAND_REFUND_RATE = DATA.landRefundRate;
    /** 마법부여 레벨 1당 판매가 보너스 */
    public static final double ENCHANT_BONUS_PER_LEVEL = DATA.enchantBonusPerLevel;

    public static final Special RETURN_TICKET = DATA.special.get("returnTicket");
    public static final Special INVENTORY_TICKET = DATA.special.get("inventoryTicket");
    public static final Special LAND_TICKET = DATA.special.get("landTicket");
    /** 이름이 '집'인 원래 게임의 갑옷 거치대 (/집 순간이동 위치) */
    public static final Special HOME_STAND = DATA.special.get("homeStand");
    /** '집' 갑옷 거치대의 이름 */
    public static final String HOME_STAND_NAME = "집";
    /** 저장된 귀환권 (상점에서 팔지 않음) */
    public static final String SAVED_RETURN_TICKET_ID = "econ:return_ticket_saved";
    /** 관리자 가이드북 (상점에 없음) */
    public static final String ADMIN_GUIDE_ID = "econ:guide_admin";

    public static final List<Named> GUIDEBOOKS = DATA.guidebooks;
    public static final List<Named> RARE_ITEMS = DATA.rare;
    public static final List<Category<SellEntry>> SELL_CATEGORIES = DATA.sell;
    public static final List<Category<BuyEntry>> BUY_CATEGORIES = DATA.buy;

    private static final Map<String, SellEntry> SELL_BY_ID = new HashMap<>();
    private static final Map<String, Category<SellEntry>> SELL_CAT_BY_ID = new HashMap<>();

    static {
        for (Category<SellEntry> c : SELL_CATEGORIES) {
            for (SellEntry e : c.items) {
                SELL_BY_ID.putIfAbsent(e.id, e);
                SELL_CAT_BY_ID.putIfAbsent(e.id, c);
            }
        }
    }

    /** 아이템 ID → 판매 품목 (팔 수 없으면 null) */
    public static SellEntry findSell(String id) { return SELL_BY_ID.get(id); }

    public static Category<SellEntry> findSellCategory(String id) { return SELL_CAT_BY_ID.get(id); }

    public static List<Special> specials() { return List.of(RETURN_TICKET, INVENTORY_TICKET, LAND_TICKET, HOME_STAND); }

    public static String guideName(String id) {
        for (Named g : GUIDEBOOKS) if (g.id.equals(id)) return g.name;
        if (id.equals(ADMIN_GUIDE_ID)) return "관리자 가이드북";
        return id;
    }

    /** 판매·구매 데이터에 나오는 모든 마인크래프트 아이템 ID (검사용) */
    public static List<String> allVanillaIds() {
        List<String> out = new ArrayList<>();
        for (Category<SellEntry> c : SELL_CATEGORIES) for (SellEntry e : c.items) if (e.id.startsWith("minecraft:")) out.add(e.id);
        for (Category<BuyEntry> c : BUY_CATEGORIES) for (BuyEntry e : c.items) if (e.id.startsWith("minecraft:")) out.add(e.id);
        for (Named r : RARE_ITEMS) out.add(r.id);
        return out;
    }
}
