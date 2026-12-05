// 특별 상점, 구매 상점, 판매 상점 화면
import { ItemComponentTypes, ItemStack, Player, Potions } from "@minecraft/server";
import { ITEM_PROP, PURCHASED_LORE } from "../config.js";
import {
  BUY_CATEGORIES,
  BuyEntry,
  Category,
  SELL_CATEGORIES,
  SellEntry,
  HOME_STAND_NAME,
  SPECIAL_ITEMS,
  SUSPICIOUS_STEW_EFFECTS,
  findSellEntry,
} from "../data/prices.js";
import { addLog } from "../log.js";
import { addMoney, getMoney, trySpend } from "../money.js";
import { comma, won } from "../util/format.js";
import { askAmount, confirm, menu, notice } from "../util/forms.js";
import { giveMany, inventoryOf } from "../util/inventory.js";
import { ItemCondition, itemSellPrice } from "./valuation.js";
import { makeSpecialItem } from "../items/specialItems.js";

// ─────────────────────────────────────────────────────────────
// 공통
// ─────────────────────────────────────────────────────────────

function moneyLine(player: Player): string {
  return `§e보유 금액: ${won(getMoney(player.id))}§r`;
}

/** 장비처럼 '구매품' 표시가 필요한 아이템인지 */
function isGear(stack: ItemStack): boolean {
  return stack.hasComponent(ItemComponentTypes.Durability) || stack.hasComponent(ItemComponentTypes.Enchantable);
}

function markPurchased(stack: ItemStack): ItemStack {
  if (!isGear(stack)) return stack;
  stack.setLore([PURCHASED_LORE]);
  try {
    stack.setDynamicProperty(ITEM_PROP.purchased, true);
  } catch {
    // 겹쳐지는 아이템에는 동적 속성을 못 붙여요. 설명(lore)만 남겨요.
  }
  return stack;
}

function isPurchased(stack: ItemStack): boolean {
  try {
    if (stack.getDynamicProperty(ITEM_PROP.purchased) === true) return true;
  } catch {
    // 무시
  }
  return stack.getLore().some((l) => l.includes("구매품"));
}

/** 아이템 상태 (내구도, 마법부여, 구매품) */
export function conditionOf(stack: ItemStack): ItemCondition {
  const dur = stack.getComponent(ItemComponentTypes.Durability);
  const ench = stack.getComponent(ItemComponentTypes.Enchantable);
  let levels = 0;
  if (ench) {
    try {
      for (const e of ench.getEnchantments()) levels += e.level;
    } catch {
      levels = 0;
    }
  }
  return {
    maxDurability: dur ? dur.maxDurability : undefined,
    damage: dur ? dur.damage : undefined,
    enchantLevels: levels,
    purchased: isPurchased(stack),
  };
}

/** 이 아이템 1개를 팔 때 받는 돈 (팔 수 없으면 undefined) */
export function unitSellPrice(stack: ItemStack): number | undefined {
  const entry = findSellEntry(stack.typeId);
  if (!entry) return undefined;
  return itemSellPrice(entry.sell, conditionOf(stack));
}

// ─────────────────────────────────────────────────────────────
// 구매 상점
// ─────────────────────────────────────────────────────────────

export async function openBuyShop(player: Player): Promise<void> {
  for (;;) {
    const cats = BUY_CATEGORIES;
    const sel = await menu(
      player,
      "구매 상점",
      `${moneyLine(player)}\n살 물건의 분류를 고르세요.`,
      [...cats.map((c) => `${c.name}\n§8${c.items.length}가지`), "§7닫기"],
    );
    if (sel === undefined || sel >= cats.length) return;
    const stay = await buyCategory(player, cats[sel]);
    if (!stay) return;
  }
}

/** 분류 안의 품목 목록. 뒤로 가면 true, 창을 닫으면 false */
async function buyCategory(player: Player, cat: Category<BuyEntry>): Promise<boolean> {
  for (;;) {
    const sel = await menu(
      player,
      `구매 상점 - ${cat.name}`,
      `${moneyLine(player)}\n살 물건을 고르세요. (가격은 1개 값)`,
      [...cat.items.map((e) => `${e.name}\n§2${won(e.buy)}`), "§7뒤로"],
    );
    if (sel === undefined) return false;
    if (sel >= cat.items.length) return true;
    await buyItem(player, cat.items[sel]);
  }
}

function makeBuyStack(entry: BuyEntry, amount: number): ItemStack {
  if (entry.special === "water_bottle") return Potions.resolve("minecraft:water", "Consume");
  if (entry.special === "home_stand") return makeHomeStand(amount);
  if (entry.id.startsWith("econ:")) return makeSpecialItem(entry.id, amount);
  return markPurchased(new ItemStack(entry.id, amount));
}

async function buyItem(player: Player, entry: BuyEntry): Promise<void> {
  const money = getMoney(player.id);
  const probe = makeBuyStack(entry, 1);
  const perStack = Math.max(1, probe.maxAmount);
  let cap = perStack > 1 ? 64 : 9;
  if (entry.buy === 0) cap = 1;
  if (entry.special === "suspicious_stew") {
    const free = inventoryOf(player)?.emptySlotsCount ?? 0;
    if (free <= 0) {
      await notice(player, "구매 상점", "수상한 스튜는 인벤토리에 빈칸이 있어야 살 수 있어요.");
      return;
    }
    cap = Math.min(cap, free);
  }
  const affordable = entry.buy > 0 ? Math.floor(money / entry.buy) : cap;
  const max = Math.min(cap, affordable);
  if (max < 1) {
    await notice(player, "돈이 부족해요", `${entry.name}: ${won(entry.buy)}\n${moneyLine(player)}`);
    return;
  }
  const qty = await askAmount(
    player,
    `${entry.name} 사기`,
    `1개 ${won(entry.buy)} · ${moneyLine(player)}\n몇 개 살까요?`,
    max,
  );
  if (qty === undefined) return;
  const cost = entry.buy * qty;
  const ok = await confirm(
    player,
    "구매 확인",
    `${entry.name} ${comma(qty)}개를 ${won(cost)}에 살까요?\n\n${moneyLine(player)}\n남는 돈: ${won(getMoney(player.id) - cost)}`,
    "§2사기",
  );
  if (!ok) return;
  if (!trySpend(player.id, cost)) {
    player.sendMessage("§c돈이 부족해서 사지 못했어요.");
    return;
  }
  let dropped = 0;
  if (entry.special === "suspicious_stew") {
    const got = giveSuspiciousStews(player, qty);
    if (got < qty) {
      addMoney(player.id, entry.buy * (qty - got));
      player.sendMessage(`§e수상한 스튜 ${qty - got}개는 주지 못해서 돈을 돌려드렸어요.`);
    }
  } else {
    dropped = giveMany(player, qty, (n) => makeBuyStack(entry, n));
  }
  addLog("구매", [player.name], `${player.name}: ${entry.name} ${comma(qty)}개 -${won(cost)}`);
  player.sendMessage(`§a${entry.name} ${comma(qty)}개를 ${won(cost)}에 샀어요. §7(남은 돈 ${won(getMoney(player.id))})`);
  if (dropped > 0) player.sendMessage(`§e인벤토리가 가득 차서 ${dropped}개를 발밑에 떨어뜨렸어요.`);
  player.playSound("random.orb");
}

/** 수상한 스튜를 효과 9가지 중 하나씩 랜덤으로 줘요. 준 개수를 돌려줘요. */
function giveSuspiciousStews(player: Player, qty: number): number {
  let given = 0;
  for (let i = 0; i < qty; i++) {
    const eff = SUSPICIOUS_STEW_EFFECTS[Math.floor(Math.random() * SUSPICIOUS_STEW_EFFECTS.length)];
    try {
      const res = player.runCommand(`give @s suspicious_stew 1 ${eff.data}`);
      if (res.successCount > 0) given++;
    } catch (e) {
      console.warn("[econ] 수상한 스튜 지급 실패: " + e);
    }
  }
  return given;
}

// ─────────────────────────────────────────────────────────────
// 특별 상점
// ─────────────────────────────────────────────────────────────

const SPECIAL_LIST = [SPECIAL_ITEMS.returnTicket, SPECIAL_ITEMS.inventoryTicket, SPECIAL_ITEMS.landTicket, SPECIAL_ITEMS.homeStand];
const SPECIAL_DESC: Record<string, string> = {
  [SPECIAL_ITEMS.returnTicket.id]: "3초 꾹 누르면 그 자리를 저장, 다음에 1.5초 꾹 누르면 그곳으로 이동해요. (1회용)",
  [SPECIAL_ITEMS.inventoryTicket.id]: "갖고만 있으면 죽을 때 인벤토리·갑옷·경험치를 지켜주고 1장이 사라져요.",
  [SPECIAL_ITEMS.landTicket.id]: "오버월드에서 들고 블록 두 곳을 누르면 그 직사각형 땅을 살 수 있어요. 땅값은 1칸에 3,000원이고, 지금 내는 돈은 수수료예요.",
  [SPECIAL_ITEMS.homeStand.id]: "이름이 '집'인 갑옷 거치대예요. 내 땅 안에 놓으면 /집 메뉴의 순간이동이 이 거치대로 데려다줘요.",
};

/** 특별 상점의 '집' 갑옷 거치대 */
export function makeHomeStand(amount: number): ItemStack {
  const s = new ItemStack(SPECIAL_ITEMS.homeStand.id, amount);
  s.nameTag = HOME_STAND_NAME;
  s.setLore(["§7내 땅 안에 놓으면 /집 순간이동 위치가 돼요"]);
  return s;
}

export async function openSpecialShop(player: Player): Promise<void> {
  for (;;) {
    const sel = await menu(
      player,
      "특별 상점",
      `${moneyLine(player)}\n살 물건을 고르세요.`,
      [...SPECIAL_LIST.map((e) => `${e.name}\n§2${won(e.buy)}`), "§7닫기"],
    );
    if (sel === undefined || sel >= SPECIAL_LIST.length) return;
    const e = SPECIAL_LIST[sel];
    const ok = await confirm(player, e.name, `${SPECIAL_DESC[e.id]}\n\n가격: ${won(e.buy)}\n${moneyLine(player)}`, "§2살게요", "뒤로");
    if (!ok) continue;
    await buyItem(player, { id: e.id, name: e.name, buy: e.buy, group: "특별", ...(e.id === SPECIAL_ITEMS.homeStand.id ? { special: "home_stand" as const } : {}) });
  }
}

// ─────────────────────────────────────────────────────────────
// 판매 상점
// ─────────────────────────────────────────────────────────────

interface Offer {
  /** 아이템 ID와 1개 가격으로 묶어요 */
  key: string;
  typeId: string;
  name: string;
  unit: number;
  count: number;
  detail: string;
}

function offerKey(typeId: string, unit: number): string {
  return typeId + "|" + unit;
}

function describe(stack: ItemStack): string {
  const c = conditionOf(stack);
  const parts: string[] = [];
  if (c.maxDurability) {
    const pct = Math.round(((c.maxDurability - (c.damage ?? 0)) / c.maxDurability) * 100);
    if (pct < 100) parts.push(`내구도 ${pct}%`);
  }
  if (c.enchantLevels > 0) parts.push(c.purchased ? "구매품" : `마법 ${c.enchantLevels}레벨`);
  else if (c.purchased) parts.push("구매품");
  return parts.length ? ` (${parts.join(", ")})` : "";
}

/** 인벤토리(핫바 포함 36칸, 갑옷·왼손 제외)에서 이 분류로 팔 수 있는 물건 */
function scanOffers(player: Player, cat: Category<SellEntry>): Offer[] {
  const inv = inventoryOf(player);
  if (!inv) return [];
  const ids = new Set(cat.items.map((e) => e.id));
  const map = new Map<string, Offer>();
  for (let i = 0; i < inv.size; i++) {
    const s = inv.getItem(i);
    if (!s || !ids.has(s.typeId)) continue;
    const unit = unitSellPrice(s);
    if (unit === undefined) continue;
    const key = offerKey(s.typeId, unit);
    const o = map.get(key);
    if (o) o.count += s.amount;
    else {
      const entry = findSellEntry(s.typeId)!;
      map.set(key, { key, typeId: s.typeId, name: entry.name, unit, count: s.amount, detail: describe(s) });
    }
  }
  // 분류 표의 순서대로
  const order = new Map(cat.items.map((e, i) => [e.id, i]));
  return [...map.values()].sort((a, b) => (order.get(a.typeId)! - order.get(b.typeId)!) || b.unit - a.unit);
}

/** 조건에 맞는 아이템을 최대 amount개 팔아요. 실제로 판 개수와 받은 돈을 돌려줘요. */
function sellMatching(player: Player, match: (s: ItemStack, unit: number) => boolean, amount: number): { sold: number; earned: number } {
  const inv = inventoryOf(player);
  if (!inv) return { sold: 0, earned: 0 };
  let left = amount;
  let sold = 0;
  let earned = 0;
  for (let i = 0; i < inv.size && left > 0; i++) {
    const s = inv.getItem(i);
    if (!s) continue;
    const unit = unitSellPrice(s);
    if (unit === undefined || !match(s, unit)) continue;
    const n = Math.min(s.amount, left);
    if (n === s.amount) inv.setItem(i, undefined);
    else {
      s.amount -= n;
      inv.setItem(i, s);
    }
    left -= n;
    sold += n;
    earned += unit * n;
  }
  if (earned > 0) addMoney(player.id, earned);
  return { sold, earned };
}

export async function openSellShop(player: Player): Promise<void> {
  for (;;) {
    const cats = SELL_CATEGORIES;
    const counts = cats.map((c) => scanOffers(player, c).length);
    const sel = await menu(
      player,
      "판매 상점",
      `${moneyLine(player)}\n팔 물건의 분류를 고르세요.\n§7갑옷 칸과 왼손에 든 물건은 팔리지 않아요.`,
      [...cats.map((c, i) => `${c.name}\n${counts[i] > 0 ? `§2팔 수 있는 물건 ${counts[i]}종` : "§8팔 수 있는 물건 없음"}`), "§7닫기"],
    );
    if (sel === undefined || sel >= cats.length) return;
    const stay = await sellCategory(player, cats[sel]);
    if (!stay) return;
  }
}

async function sellCategory(player: Player, cat: Category<SellEntry>): Promise<boolean> {
  for (;;) {
    const offers = scanOffers(player, cat);
    const total = offers.reduce((s, o) => s + o.unit * o.count, 0);
    const buttons: string[] = [];
    if (offers.length > 0) buttons.push(`§2이 분류에서 팔 수 있는 것 모두 팔기\n§r합계 ${won(total)}`);
    for (const o of offers) buttons.push(`${o.name}${o.detail} ×${comma(o.count)}\n§2개당 ${won(o.unit)}`);
    buttons.push("가격표 보기", "§7뒤로");
    const body = offers.length
      ? `${moneyLine(player)}\n팔 물건을 고르세요.`
      : `${moneyLine(player)}\n이 분류에서 팔 수 있는 물건이 인벤토리에 없어요.`;
    const sel = await menu(player, `판매 상점 - ${cat.name}`, body, buttons);
    if (sel === undefined) return false;
    const base = offers.length > 0 ? 1 : 0;
    if (offers.length > 0 && sel === 0) {
      await sellAll(player, cat);
      continue;
    }
    const idx = sel - base;
    if (idx < offers.length) {
      await sellOffer(player, cat, offers[idx]);
      continue;
    }
    if (idx === offers.length) {
      await notice(player, `${cat.name} 판매가`, priceListText(cat), "뒤로");
      continue;
    }
    return true;
  }
}

async function sellOffer(player: Player, cat: Category<SellEntry>, offer: Offer): Promise<void> {
  const qty = await askAmount(
    player,
    `${offer.name} 팔기`,
    `개당 ${won(offer.unit)} · 가진 개수 ${comma(offer.count)}개\n몇 개 팔까요?`,
    offer.count,
    offer.count,
  );
  if (qty === undefined) return;
  const ok = await confirm(
    player,
    "판매 확인",
    `${offer.name}${offer.detail} ${comma(qty)}개를 ${won(offer.unit * qty)}에 팔까요?`,
    "§2팔기",
  );
  if (!ok) return;
  // 그 사이 인벤토리가 바뀌었는지 다시 확인해요.
  const now = scanOffers(player, cat).find((o) => o.key === offer.key);
  if (!now || now.count < qty) {
    player.sendMessage("§c인벤토리가 바뀌어서 팔지 못했어요. 다시 골라 주세요.");
    return;
  }
  const r = sellMatching(player, (s, unit) => s.typeId === offer.typeId && unit === offer.unit, qty);
  if (r.sold > 0) addLog("판매", [player.name], `${player.name}: ${offer.name} ${comma(r.sold)}개 +${won(r.earned)}`);
  player.sendMessage(`§a${offer.name} ${comma(r.sold)}개를 ${won(r.earned)}에 팔았어요. §7(보유 ${won(getMoney(player.id))})`);
  player.playSound("random.orb");
}

async function sellAll(player: Player, cat: Category<SellEntry>): Promise<void> {
  const offers = scanOffers(player, cat);
  if (offers.length === 0) return;
  const total = offers.reduce((s, o) => s + o.unit * o.count, 0);
  const lines = offers.slice(0, 30).map((o) => `- ${o.name}${o.detail} ×${comma(o.count)} = ${won(o.unit * o.count)}`);
  if (offers.length > 30) lines.push(`… 외 ${offers.length - 30}종`);
  const ok = await confirm(
    player,
    "모두 팔기 확인",
    `${cat.name} 분류에서 팔 수 있는 것을 모두 팔아요.\n\n${lines.join("\n")}\n\n§l합계 ${won(total)}`,
    "§2모두 팔기",
  );
  if (!ok) return;
  const ids = new Set(cat.items.map((e) => e.id));
  const r = sellMatching(player, (s) => ids.has(s.typeId), Number.MAX_SAFE_INTEGER);
  if (r.sold > 0) addLog("판매", [player.name], `${player.name}: ${cat.name} 모두 팔기 ${comma(r.sold)}개 +${won(r.earned)}`);
  player.sendMessage(`§a${cat.name} 분류 물건 ${comma(r.sold)}개를 ${won(r.earned)}에 팔았어요. §7(보유 ${won(getMoney(player.id))})`);
  player.playSound("random.orb");
}

/** 분류의 판매가 표 (글자) */
export function priceListText(cat: Category<SellEntry>): string {
  const lines: string[] = [];
  let group = "";
  for (const e of cat.items) {
    if (e.group !== group) {
      group = e.group;
      lines.push(`\n§l[${group}]§r`);
    }
    lines.push(`${e.name}: ${won(e.sell)}`);
  }
  if (cat.id === "weapon" || cat.id === "monster") {
    lines.push("\n§7닳은 장비는 남은 내구도만큼, 마법부여는 레벨 1당 +20% (구매품 제외)");
  }
  return lines.join("\n").trim();
}

/** 구매 분류의 가격 표 (글자) */
export function buyListText(cat: Category<BuyEntry>): string {
  const lines: string[] = [];
  let group = "";
  for (const e of cat.items) {
    if (e.group !== group) {
      group = e.group;
      lines.push(`\n§l[${group}]§r`);
    }
    lines.push(`${e.name}: ${won(e.buy)}`);
  }
  return lines.join("\n").trim();
}
