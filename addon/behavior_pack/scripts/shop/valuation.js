// 장비를 팔 때 가격 계산 (마인크래프트 API를 쓰지 않아요)
import { ENCHANT_BONUS_PER_LEVEL } from "../data/prices.js";
import { roundWon } from "../util/format.js";
/** 남은 내구도 비율 (0~1) */
export function durabilityRatio(c) {
    if (!c.maxDurability || c.maxDurability <= 0)
        return 1;
    const left = c.maxDurability - Math.max(0, c.damage ?? 0);
    return Math.min(1, Math.max(0, left / c.maxDurability));
}
/** 마법부여 보너스 배수 (구매품은 보너스 없음) */
export function enchantMultiplier(c) {
    if (c.purchased)
        return 1;
    return 1 + ENCHANT_BONUS_PER_LEVEL * Math.max(0, c.enchantLevels);
}
/** 아이템 1개의 판매가 = 기본 판매가 × 남은 내구도 비율 × (1 + 0.2 × 마법부여 레벨 합) */
export function itemSellPrice(baseSell, c) {
    return roundWon(baseSell * durabilityRatio(c) * enchantMultiplier(c));
}
