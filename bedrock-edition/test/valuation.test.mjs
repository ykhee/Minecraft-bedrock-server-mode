import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./helpers.mjs";

const v = await load("shop/valuation.js");
const cond = (o) => ({ enchantLevels: 0, purchased: false, ...o });

test("새 장비는 기본 판매가", () => {
  assert.equal(v.itemSellPrice(1330, cond({ maxDurability: 250, damage: 0 })), 1330);
});

test("내구도가 반이면 반값 (반올림)", () => {
  assert.equal(v.itemSellPrice(1330, cond({ maxDurability: 250, damage: 125 })), 665);
  assert.equal(v.itemSellPrice(25, cond({ maxDurability: 59, damage: 30 })), 12); // 12.28 → 12
});

test("마법부여 레벨 1당 +20%", () => {
  assert.equal(v.itemSellPrice(1000, cond({ enchantLevels: 1 })), 1200);
  assert.equal(v.itemSellPrice(1000, cond({ enchantLevels: 3 })), 1600);
  // 날카로움 III, 내구도 반 → 1330 × 0.5 × 1.6
  assert.equal(v.itemSellPrice(1330, cond({ maxDurability: 250, damage: 125, enchantLevels: 3 })), 1064);
});

test("구매품은 마법부여 보너스가 없어요", () => {
  assert.equal(v.itemSellPrice(1000, cond({ enchantLevels: 5, purchased: true })), 1000);
});

test("내구도 범위 밖 값도 안전해요", () => {
  assert.equal(v.itemSellPrice(1000, cond({ maxDurability: 100, damage: 150 })), 0);
  assert.equal(v.itemSellPrice(1000, cond({ maxDurability: 100, damage: -5 })), 1000);
});
