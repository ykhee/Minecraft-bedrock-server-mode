package econ;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import econ.data.Prices;
import econ.shop.Valuation;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** 가격표 (베드락 test/prices.test.mjs 와 같은 내용. 가격은 베드락 데이터에서 만들어요) */
class PricesTest {
    static Long sell(String id) {
        Prices.SellEntry e = Prices.findSell("minecraft:" + id);
        return e == null ? null : e.sell;
    }

    static List<Prices.BuyEntry> allBuy() {
        List<Prices.BuyEntry> out = new ArrayList<>();
        for (Prices.Category<Prices.BuyEntry> c : Prices.BUY_CATEGORIES) out.addAll(c.items);
        return out;
    }

    static List<Prices.SellEntry> allSell() {
        List<Prices.SellEntry> out = new ArrayList<>();
        for (Prices.Category<Prices.SellEntry> c : Prices.SELL_CATEGORIES) out.addAll(c.items);
        return out;
    }

    @Test @DisplayName("구매 상점 가격은 모두 판매가 × 1.25, 사서 바로 팔아도 이득이 없어요")
    void buyPrices() {
        for (Prices.BuyEntry e : allBuy()) {
            Prices.SellEntry s = Prices.findSell(e.id);
            if (s == null) continue;
            assertEquals(Valuation.buyFromSell(s.sell), e.buy, e.id);
            assertTrue(e.buy >= s.sell, e.id);
        }
    }

    @Test @DisplayName("모든 가격은 0 이상")
    void nonNegative() {
        for (Prices.SellEntry e : allSell()) assertTrue(e.sell >= 0, e.id);
        for (Prices.BuyEntry e : allBuy()) assertTrue(e.buy >= 0, e.id);
    }

    @Test @DisplayName("희귀 아이템은 사고팔 수 없어요")
    void rare() {
        Set<String> ids = new HashSet<>();
        for (Prices.SellEntry e : allSell()) ids.add(e.id);
        for (Prices.BuyEntry e : allBuy()) ids.add(e.id);
        for (Prices.Named r : Prices.RARE_ITEMS) assertFalse(ids.contains(r.id), r.id);
    }

    @Test @DisplayName("팔 수 없는 것: 나무 종류, 마법부여 책, 물약, 우유, 물병")
    void notSellable() {
        for (Prices.SellEntry e : allSell()) {
            assertFalse(e.id.matches(".*_(log|planks|wood|stem|hyphae)$") || e.id.contains("stripped_"), e.id);
        }
        for (String id : List.of("enchanted_book", "potion", "splash_potion", "lingering_potion", "milk_bucket", "bowl", "glass_bottle")) {
            assertNull(sell(id), id);
        }
        assertTrue(sell("oak_sapling") > 0);
    }

    @Test @DisplayName("조각 = 주괴 ÷ (9 × 1.1) 반올림")
    void nuggets() {
        for (String m : List.of("iron", "gold", "copper")) {
            assertEquals(Math.round(sell(m + "_ingot") / 9.9), (long) sell(m + "_nugget"), m);
        }
    }

    @Test @DisplayName("특별 상점과 가이드북 가격")
    void special() {
        assertEquals(30000, Prices.RETURN_TICKET.buy);
        assertEquals(90000, Prices.INVENTORY_TICKET.buy);
        assertEquals(30000, Prices.LAND_TICKET.buy);
        assertEquals(3000, Prices.LAND_PRICE_PER_BLOCK);
        List<Prices.BuyEntry> guides = allBuy().stream().filter(e -> e.id.startsWith("econ:guide_")).toList();
        assertEquals(3, guides.size());
        for (Prices.BuyEntry g : guides) assertEquals(0, g.buy);
        assertTrue(allBuy().stream().anyMatch(e -> "water_bottle".equals(e.special) && e.buy == 20));
        assertTrue(allBuy().stream().anyMatch(e -> "suspicious_stew".equals(e.special)));
    }

    @Test @DisplayName("자바 에디션 아이템 ID: 베드락 전용 이름이 남아 있지 않아요")
    void javaIds() {
        for (String id : Prices.allVanillaIds()) {
            for (String bedrockOnly : List.of("minecraft:quartz_ore", "minecraft:waxed_copper", "minecraft:magma", "minecraft:hardened_clay",
                "minecraft:dirt_with_roots", "minecraft:melon_block")) {
                assertFalse(id.equals(bedrockOnly), id);
            }
        }
    }

    @Test @DisplayName("구매 상점에는 농작물이 없고, 농작물은 모두 판매 상점에서 팔 수 있어요")
    void noCropsInBuyShop() {
        for (Prices.Category<Prices.BuyEntry> c : Prices.BUY_CATEGORIES) assertFalse(c.id.equals("crop"));
        for (String id : List.of("carrot", "potato", "beetroot", "melon_slice", "sweet_berries", "glow_berries", "apple")) {
            assertTrue(sell(id) != null, id);
            assertTrue(allBuy().stream().noneMatch(e -> e.id.equals("minecraft:" + id)), "구매 상점에 남아 있어요: " + id);
        }
    }

    @Test @DisplayName("특별 상점의 '집' 갑옷 거치대는 10,000원")
    void homeStand() {
        assertEquals("minecraft:armor_stand", Prices.HOME_STAND.id);
        assertEquals(10000, Prices.HOME_STAND.buy);
        assertTrue(Prices.specials().contains(Prices.HOME_STAND));
    }
}
