package econ;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import econ.admin.AdminRules;
import econ.admin.AdminRules.Decision;
import econ.admin.AdminRules.Event;
import econ.admin.AdminRules.State;
import econ.admin.AdminRules.TagAction;
import econ.shop.Valuation;
import econ.shop.Valuation.Condition;
import econ.util.Format;
import econ.util.LogFormat;
import econ.util.Rank;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** 장비 값, 순위, 관리자 목록, 기록, 글자 모양 (베드락 테스트와 같은 내용) */
class MiscTest {
    static long price(long base, int max, int dmg, int ench, boolean bought) {
        return Valuation.sellPrice(base, new Condition(max, dmg, ench, bought), 0.2);
    }

    @Test @DisplayName("장비 값: 새것, 내구도, 마법부여, 구매품")
    void valuation() {
        assertEquals(1330, price(1330, 250, 0, 0, false));
        assertEquals(665, price(1330, 250, 125, 0, false));
        assertEquals(12, price(25, 59, 30, 0, false)); // 12.28 → 12
        assertEquals(1200, price(1000, 0, 0, 1, false));
        assertEquals(1600, price(1000, 0, 0, 3, false));
        assertEquals(1064, price(1330, 250, 125, 3, false)); // 1330 × 0.5 × 1.6
        assertEquals(1000, price(1000, 0, 0, 5, true)); // 구매품은 보너스 없음
        assertEquals(0, price(1000, 100, 150, 0, false));
        assertEquals(1000, price(1000, 100, -5, 0, false));
    }

    @Test @DisplayName("구매가 = 판매가 × 1.25 반올림")
    void buyFromSell() {
        assertEquals(63, Valuation.buyFromSell(50));
        assertEquals(188, Valuation.buyFromSell(150));
        assertEquals(25, Valuation.buyFromSell(20));
        assertEquals(3, Valuation.buyFromSell(2));
        assertEquals(1, Valuation.buyFromSell(1));
        assertEquals(0, Valuation.buyFromSell(0));
    }

    @Test @DisplayName("돈이 많은 순서, 같은 돈은 같은 등수")
    void rank() {
        List<Rank.Ranked> out = Rank.rank(List.of(
            new Rank.Entry("a", "가", 100), new Rank.Entry("b", "나", 500),
            new Rank.Entry("c", "다", 100), new Rank.Entry("d", "라", 0)));
        assertEquals(List.of("b", "a", "c", "d"), out.stream().map(r -> r.entry().id()).toList());
        assertEquals(List.of(1, 2, 2, 4), out.stream().map(Rank.Ranked::rank).toList());
        assertTrue(Rank.rank(List.of()).isEmpty());
    }

    @Test @DisplayName("관리자 목록 규칙")
    void adminRules() {
        assertTrue(AdminRules.nameIn(List.of("Ykhee0215"), "ykhee0215"));
        assertFalse(AdminRules.nameIn(List.of("Ykhee0215"), "Ykhee02155"));
        assertEquals(new Decision(TagAction.REMOVE, null, Event.NOT_LISTED), AdminRules.decide(false, true, null));
        assertEquals(new Decision(TagAction.KEEP, null, Event.NONE), AdminRules.decide(false, false, null));
        assertEquals(new Decision(TagAction.KEEP, State.ON, Event.GRANTED), AdminRules.decide(true, true, null));
        assertEquals(new Decision(TagAction.KEEP, State.ON, Event.GRANTED), AdminRules.decide(true, true, State.OFF));
        assertEquals(new Decision(TagAction.KEEP, State.ON, Event.NONE), AdminRules.decide(true, true, State.ON));
        assertEquals(new Decision(TagAction.ADD, State.ON, Event.RESTORED), AdminRules.decide(true, false, State.ON));
        assertEquals(new Decision(TagAction.KEEP, State.OFF, Event.NONE), AdminRules.decide(true, false, State.OFF));
        assertEquals(new Decision(TagAction.KEEP, null, Event.NONE), AdminRules.decide(true, false, null));
        assertEquals(new Decision(TagAction.REMOVE, State.OFF, Event.REMOVED), AdminRules.decide(true, true, State.PENDING));
        assertEquals(new Decision(TagAction.KEEP, State.OFF, Event.REMOVED), AdminRules.decide(true, false, State.PENDING));
    }

    @Test @DisplayName("기록: 한국 시간, 최근 것만")
    void logs() {
        long t = ZonedDateTime.of(2026, 12, 4, 23, 30, 0, 0, ZoneOffset.UTC).toInstant().toEpochMilli();
        assertEquals("12/05 08:30", LogFormat.kstTime(t)); // 2026-12-04 23:30 UTC = 12/05 08:30 한국 시간
        assertEquals(List.of(2, 3), LogFormat.trim(List.of(1, 2, 3), 2));
        assertEquals(1, LogFormat.trim(List.of(1), 2).size());
    }

    @Test @DisplayName("돈 표시와 차원 이름")
    void format() {
        assertEquals("0원", Format.won(0));
        assertEquals("1,234,567원", Format.won(1234567));
        assertEquals("-3,000", Format.comma(-3000));
        assertEquals("엔드", Format.dimName("minecraft:the_end"));
    }

    @Test @DisplayName("가이드북 글자는 모두 검정 (굵게는 그대로)")
    void bookBlack() {
        org.junit.jupiter.api.Assertions.assertEquals("§l제목§r §0빨강 §0회색 §0금색", econ.item.Book.bookColors("§l제목§r §4빨강 §8회색 §6금색"));
    }
}
