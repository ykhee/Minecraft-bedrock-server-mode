package econ.shop;

import econ.util.Format;

/** 장비를 팔 때 가격 계산 (마인크래프트 코드를 쓰지 않아요) */
public final class Valuation {
    private Valuation() {}

    /** maxDurability: 최대 내구도(없으면 0), damage: 닳은 양, enchantLevels: 마법부여 레벨 합, purchased: 구매품 */
    public record Condition(int maxDurability, int damage, int enchantLevels, boolean purchased) {}

    /** 남은 내구도 비율 (0~1) */
    public static double durabilityRatio(Condition c) {
        if (c.maxDurability() <= 0) return 1;
        double left = c.maxDurability() - Math.max(0, c.damage());
        return Math.min(1, Math.max(0, left / c.maxDurability()));
    }

    /** 마법부여 보너스 배수 (구매품은 보너스 없음) */
    public static double enchantMultiplier(Condition c, double bonusPerLevel) {
        if (c.purchased()) return 1;
        return 1 + bonusPerLevel * Math.max(0, c.enchantLevels());
    }

    /** 1개 판매가 = 기본 판매가 × 남은 내구도 비율 × (1 + 0.2 × 마법부여 레벨 합) */
    public static long sellPrice(long baseSell, Condition c, double bonusPerLevel) {
        return Format.roundWon(baseSell * durabilityRatio(c) * enchantMultiplier(c, bonusPerLevel));
    }

    /** 구매가 = 판매가 × 1.25 반올림 (정수 계산) */
    public static long buyFromSell(long sell) {
        return (sell * 125 + 50) / 100;
    }
}
