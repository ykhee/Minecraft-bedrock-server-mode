// 베드락 애드온의 가격 데이터(prices.ts)를 Java 모드용 prices.json으로 바꿔요.
// 두 에디션의 가격을 똑같이 맞추려고 써요. 베드락 쪽을 빌드한 뒤 실행해요:
//   (cd ../bedrock-edition && npm run build) && node tools/make_prices_json.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const bedrockPrices = path.join(here, "../../bedrock-edition/addon/behavior_pack/scripts/data/prices.js");
const out = path.join(here, "../mod/src/main/resources/data/econ/prices.json");
const p = await import(pathToFileURL(bedrockPrices).href);

// 베드락과 Java에서 이름이 다른 아이템 ID
const JAVA_ID = {
  "minecraft:quartz_ore": "minecraft:nether_quartz_ore",
  "minecraft:waxed_copper": "minecraft:waxed_copper_block",
  "minecraft:magma": "minecraft:magma_block",
  "minecraft:hardened_clay": "minecraft:terracotta",
  "minecraft:dirt_with_roots": "minecraft:rooted_dirt",
  "minecraft:melon_block": "minecraft:melon",
};
const id = (s) => JAVA_ID[s] ?? s;
// 베드락은 물약 화살도 minecraft:arrow 지만, Java는 따로 있어요 (같은 값으로 팔아요)
const EXTRA_SELL = { "minecraft:arrow": [{ id: "minecraft:tipped_arrow", name: "물약 화살" }] };

const sell = p.SELL_CATEGORIES.map((c) => ({
  id: c.id,
  name: c.name,
  items: c.items.flatMap((e) => [
    { id: id(e.id), name: e.name, sell: e.sell, group: e.group },
    ...(EXTRA_SELL[e.id] ?? []).map((x) => ({ id: x.id, name: x.name, sell: e.sell, group: e.group })),
  ]),
}));
const buy = p.BUY_CATEGORIES.map((c) => ({
  id: c.id,
  name: c.name,
  items: c.items.map((e) => ({ id: id(e.id), name: e.name, buy: e.buy, group: e.group, ...(e.special ? { special: e.special } : {}) })),
}));

const data = {
  "//": "make_prices_json.mjs 로 베드락 가격 데이터에서 만든 파일이에요. 직접 고치지 말고 베드락 쪽 prices.ts를 고친 뒤 다시 만들어요.",
  landPricePerBlock: p.LAND_PRICE_PER_BLOCK,
  landRefundRate: p.LAND_REFUND_RATE,
  enchantBonusPerLevel: p.ENCHANT_BONUS_PER_LEVEL,
  special: Object.fromEntries(Object.entries(p.SPECIAL_ITEMS).map(([k, v]) => [k, { id: v.id, name: v.name, buy: v.buy }])),
  guidebooks: p.GUIDEBOOKS.map((g) => ({ id: g.id, name: g.name })),
  rare: p.RARE_ITEMS.map((r) => ({ id: id(r.id), name: r.name })),
  sell,
  buy,
};
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(data, null, 1) + "\n");
console.log("prices.json 생성:", sell.reduce((n, c) => n + c.items.length, 0), "판매 품목,", buy.reduce((n, c) => n + c.items.length, 0), "구매 품목");
