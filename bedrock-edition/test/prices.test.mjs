import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./helpers.mjs";

const p = await load("data/prices.js");
const sellOf = (id) => p.findSellEntry("minecraft:" + id)?.sell;
const allBuy = p.BUY_CATEGORIES.flatMap((c) => c.items);
const allSell = p.SELL_CATEGORIES.flatMap((c) => c.items);

test("구매가 = 판매가 × 1.25 반올림", () => {
  assert.equal(p.buyPriceFromSell(50), 63); // 62.5 → 63
  assert.equal(p.buyPriceFromSell(150), 188); // 187.5 → 188
  assert.equal(p.buyPriceFromSell(20), 25);
  assert.equal(p.buyPriceFromSell(2), 3);
  assert.equal(p.buyPriceFromSell(1), 1);
  assert.equal(p.buyPriceFromSell(0), 0);
});

test("구매 상점 가격은 모두 판매가 × 1.25 (판매하는 물건)", () => {
  for (const e of allBuy) {
    const sell = p.findSellEntry(e.id)?.sell;
    if (sell === undefined) continue;
    assert.equal(e.buy, p.buyPriceFromSell(sell), e.id);
  }
});

test("사서 바로 팔아도 이득이 없어요", () => {
  for (const e of allBuy) {
    const sell = p.findSellEntry(e.id)?.sell;
    if (sell !== undefined) assert.ok(e.buy >= sell, `${e.id}: 구매 ${e.buy} < 판매 ${sell}`);
  }
});

test("모든 가격은 0 이상의 정수", () => {
  for (const e of allSell) assert.ok(Number.isInteger(e.sell) && e.sell >= 0, e.id);
  for (const e of allBuy) assert.ok(Number.isInteger(e.buy) && e.buy >= 0, e.id);
});

test("희귀 아이템은 사고팔 수 없어요", () => {
  const ids = new Set([...allSell, ...allBuy].map((e) => e.id));
  for (const r of p.RARE_ITEMS) assert.ok(!ids.has(r.id), r.id);
});

test("팔 수 없는 것: 나무 종류, 마법부여 책, 물약, 우유, 물병", () => {
  for (const e of allSell) {
    assert.ok(!/_(log|planks|wood|stem|hyphae)$/.test(e.id) && !/stripped_/.test(e.id), e.id);
  }
  for (const id of ["enchanted_book", "potion", "splash_potion", "lingering_potion", "milk_bucket", "bowl", "glass_bottle"]) {
    assert.equal(sellOf(id), undefined, id);
  }
});

test("묘목은 팔 수 있어요", () => {
  assert.ok(sellOf("oak_sapling") > 0);
});

test("조각 = 주괴 ÷ (9 × 1.1) 반올림", () => {
  for (const m of ["iron", "gold", "copper"]) {
    const ingot = sellOf(`${m}_ingot`);
    assert.equal(sellOf(`${m}_nugget`), Math.round(ingot / 9.9), m);
  }
});

test("광물 블록 ≈ 9 × 1.1 × 광물 (10원 안쪽 차이)", () => {
  const pairs = [
    ["iron_ingot", "iron_block"],
    ["gold_ingot", "gold_block"],
    ["diamond", "diamond_block"],
    ["emerald", "emerald_block"],
    ["coal", "coal_block"],
    ["lapis_lazuli", "lapis_block"],
    ["redstone", "redstone_block"],
    ["raw_iron", "raw_iron_block"],
  ];
  for (const [unit, block] of pairs) {
    assert.ok(Math.abs(sellOf(block) - sellOf(unit) * 9.9) <= 10, `${block}: ${sellOf(block)} vs ${sellOf(unit) * 9.9}`);
  }
});

test("특별 상점과 가이드북 가격", () => {
  assert.equal(p.SPECIAL_ITEMS.returnTicket.buy, 30000);
  assert.equal(p.SPECIAL_ITEMS.inventoryTicket.buy, 90000);
  assert.equal(p.SPECIAL_ITEMS.landTicket.buy, 30000);
  const guides = allBuy.filter((e) => e.id.startsWith("econ:guide_"));
  assert.equal(guides.length, 3);
  for (const g of guides) assert.equal(g.buy, 0);
  assert.equal(p.LAND_PRICE_PER_BLOCK, 3000);
});

test("물병은 20원, 수상한 스튜는 효과 9가지", () => {
  const water = allBuy.find((e) => e.special === "water_bottle");
  assert.equal(water?.buy, 20);
  assert.equal(p.SUSPICIOUS_STEW_EFFECTS.length, 9);
  assert.equal(new Set(p.SUSPICIOUS_STEW_EFFECTS.map((e) => e.data)).size, 9);
});

test("한 분류 안에서 아이템이 겹치지 않아요", () => {
  for (const c of [...p.SELL_CATEGORIES, ...p.BUY_CATEGORIES]) {
    const ids = c.items.map((e) => e.id);
    const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
    assert.deepEqual(dupes, [], c.id);
  }
});

test("구매 상점에는 농작물이 없고, 농작물은 모두 판매 상점에서 팔 수 있어요", () => {
  const crop = p.SELL_CATEGORIES.find((c) => c.id === "crop");
  assert.ok(crop);
  assert.ok(!p.BUY_CATEGORIES.some((c) => c.id === "crop"));
  const cropIds = new Set(crop.items.filter((e) => e.group === "농작물").map((e) => e.id));
  for (const id of ["carrot", "potato", "beetroot", "melon_slice", "sweet_berries", "glow_berries", "apple"]) {
    assert.ok(cropIds.has("minecraft:" + id), id);
    assert.ok(!allBuy.some((e) => e.id === "minecraft:" + id), "구매 상점에 남아 있어요: " + id);
  }
});

test("특별 상점의 '집' 갑옷 거치대는 10,000원", () => {
  assert.equal(p.SPECIAL_ITEMS.homeStand.id, "minecraft:armor_stand");
  assert.equal(p.SPECIAL_ITEMS.homeStand.buy, 10000);
  assert.equal(p.HOME_STAND_NAME, "집");
});
