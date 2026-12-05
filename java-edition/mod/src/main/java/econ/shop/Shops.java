package econ.shop;

import econ.Log;
import econ.Money;
import econ.data.Prices;
import econ.item.EconItems;
import econ.ui.Ui;
import econ.ui.Ui.Button;
import econ.util.Format;
import econ.util.Ids;
import econ.util.Inv;
import it.unimi.dsi.fastutil.objects.Object2IntMap;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.BiPredicate;
import net.minecraft.core.Holder;
import net.minecraft.core.NonNullList;
import net.minecraft.core.component.DataComponents;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.sounds.SoundEvents;
import net.minecraft.world.effect.MobEffect;
import net.minecraft.world.effect.MobEffects;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.alchemy.PotionContents;
import net.minecraft.world.item.alchemy.Potions;
import net.minecraft.world.item.component.SuspiciousStewEffects;
import net.minecraft.world.item.enchantment.Enchantment;
import net.minecraft.world.item.enchantment.EnchantmentHelper;
import net.minecraft.world.item.enchantment.ItemEnchantments;
import net.minecraft.world.level.block.SuspiciousEffectHolder;

/** 특별 상점, 구매 상점, 판매 상점 화면 */
public final class Shops {
    private Shops() {}

    // ── 공통 ────────────────────────────────────────────────────

    private static String moneyLine(ServerPlayer p) {
        return "§e보유 금액: " + Format.won(Money.get(Money.id(p))) + "§r";
    }

    private static void ding(ServerPlayer p) {
        Inv.sound(p, SoundEvents.EXPERIENCE_ORB_PICKUP, 0.6f, 1f);
    }

    /** 아이템 상태 (내구도, 마법부여, 구매품) */
    public static Valuation.Condition conditionOf(ItemStack s) {
        int levels = 0;
        ItemEnchantments ench = s.getOrDefault(DataComponents.ENCHANTMENTS, ItemEnchantments.EMPTY);
        for (Object2IntMap.Entry<Holder<Enchantment>> e : ench.entrySet()) levels += e.getIntValue();
        int max = s.isDamageableItem() ? s.getMaxDamage() : 0;
        int dmg = s.isDamageableItem() ? s.getDamageValue() : 0;
        return new Valuation.Condition(max, dmg, levels, EconItems.isPurchased(s));
    }

    /** 이 아이템 1개를 팔 때 받는 돈 (팔 수 없으면 -1) */
    public static long unitSellPrice(ItemStack s) {
        if (s.isEmpty()) return -1;
        String econ = EconItems.idOf(s);
        if (!econ.equals(Ids.of(s))) {
            // 특별 아이템(종이·책으로 만든 것)은 팔 수 없어요. 가이드북 3권만 0원에 팔 수 있어요 (관리자 가이드북은 안 돼요)
            if (!econ.startsWith("econ:guide_") || econ.equals(Prices.ADMIN_GUIDE_ID)) return -1;
            Prices.SellEntry g = Prices.findSell(econ);
            return g == null ? -1 : g.sell;
        }
        Prices.SellEntry e = Prices.findSell(Ids.of(s));
        if (e == null) return -1;
        return Valuation.sellPrice(e.sell, conditionOf(s), Prices.ENCHANT_BONUS_PER_LEVEL);
    }

    // ── 구매 상점 ───────────────────────────────────────────────

    public static void openBuy(ServerPlayer p) {
        List<Prices.Category<Prices.BuyEntry>> cats = Prices.BUY_CATEGORIES;
        List<Button> bs = new ArrayList<>();
        for (Prices.Category<Prices.BuyEntry> c : cats) bs.add(Button.of(iconOf(c.items.get(0).id), "§f" + c.name, "§8" + c.items.size() + "가지"));
        bs.add(Button.of(Items.BARRIER, "§7닫기"));
        Ui.menu(p, "구매 상점", moneyLine(p) + "\n살 물건의 분류를 고르세요.", bs, sel -> {
            if (sel == null || sel >= cats.size()) return;
            buyCategory(p, cats.get(sel));
        });
    }

    private static ItemStack iconOf(String id) {
        if (id.startsWith("econ:")) return EconItems.make(id, 1);
        ItemStack s = Ids.stack(id, 1);
        return s.isEmpty() ? new ItemStack(Items.CHEST) : s;
    }

    private static void buyCategory(ServerPlayer p, Prices.Category<Prices.BuyEntry> cat) {
        List<Button> bs = new ArrayList<>();
        for (Prices.BuyEntry e : cat.items) bs.add(Button.of(iconOf(e.id), "§f" + e.name, "§2" + Format.won(e.buy)));
        bs.add(Button.of(Items.ARROW, "§7뒤로"));
        Ui.menu(p, "구매 상점 - " + cat.name, moneyLine(p) + "\n살 물건을 고르세요. (가격은 1개 값)", bs, sel -> {
            if (sel == null) return;
            if (sel >= cat.items.size()) {
                openBuy(p);
                return;
            }
            buyItem(p, cat.items.get(sel), () -> buyCategory(p, cat));
        });
    }

    private static ItemStack makeBuyStack(Prices.BuyEntry e, int amount) {
        if ("water_bottle".equals(e.special)) return PotionContents.createItemStack(Items.POTION, Potions.WATER);
        if ("home_stand".equals(e.special)) return EconItems.homeStand(amount);
        if (e.id.startsWith("econ:")) return EconItems.make(e.id, amount);
        return EconItems.markPurchased(Ids.stack(e.id, amount));
    }

    /** 물건 사기. 끝나면 back을 불러요 (목록으로 돌아가기) */
    static void buyItem(ServerPlayer p, Prices.BuyEntry e, Runnable back) {
        long money = Money.get(Money.id(p));
        ItemStack probe = makeBuyStack(e, 1);
        int perStack = Math.max(1, probe.getMaxStackSize());
        int cap = perStack > 1 ? 64 : 9;
        if (e.buy == 0) cap = 1;
        boolean stew = "suspicious_stew".equals(e.special);
        if (stew) {
            int free = Inv.emptySlots(p);
            if (free <= 0) {
                Ui.notice(p, "구매 상점", "수상한 스튜는 인벤토리에 빈칸이 있어야 살 수 있어요.", back);
                return;
            }
            cap = Math.min(cap, free);
        }
        long affordable = e.buy > 0 ? money / e.buy : cap;
        int max = (int) Math.min(cap, affordable);
        if (max < 1) {
            Ui.notice(p, "돈이 부족해요", e.name + ": " + Format.won(e.buy) + "\n" + moneyLine(p), back);
            return;
        }
        Ui.amount(p, e.name + " 사기", "1개 " + Format.won(e.buy) + " · " + moneyLine(p) + "\n몇 개 살까요?", max, qty -> {
            if (qty == null) {
                back.run();
                return;
            }
            long cost = e.buy * qty;
            Ui.confirm(p, "구매 확인", e.name + " " + Format.comma(qty) + "개를 " + Format.won(cost) + "에 살까요?\n\n"
                + moneyLine(p) + "\n남는 돈: " + Format.won(Money.get(Money.id(p)) - cost), "§2사기", ok -> {
                if (!ok) {
                    back.run();
                    return;
                }
                if (!Money.trySpend(Money.id(p), cost)) {
                    p.sendSystemMessage(Ui.text("§c돈이 부족해서 사지 못했어요."));
                    return;
                }
                int dropped = 0;
                if (stew) {
                    int got = giveStews(p, qty);
                    if (got < qty) {
                        Money.add(Money.id(p), e.buy * (qty - got));
                        p.sendSystemMessage(Ui.text("§e수상한 스튜 " + (qty - got) + "개는 주지 못해서 돈을 돌려드렸어요."));
                    }
                } else {
                    dropped = Inv.giveMany(p, qty, n -> makeBuyStack(e, n));
                }
                Log.add("구매", List.of(Money.name(p)), Money.name(p) + ": " + e.name + " " + Format.comma(qty) + "개 -" + Format.won(cost));
                p.sendSystemMessage(Ui.text("§a" + e.name + " " + Format.comma(qty) + "개를 " + Format.won(cost) + "에 샀어요. §7(남은 돈 "
                    + Format.won(Money.get(Money.id(p))) + ")"));
                if (dropped > 0) p.sendSystemMessage(Ui.text("§e인벤토리가 가득 차서 " + dropped + "개를 발밑에 떨어뜨렸어요."));
                ding(p);
                back.run();
            });
        });
    }

    /** 베드락과 같은 9가지 효과 (야간 투시, 점프 강화, 나약함, 실명, 독, 포화, 화염 저항, 재생, 시듦) */
    private static final List<Holder<MobEffect>> STEW_EFFECTS = List.of(
        MobEffects.NIGHT_VISION, MobEffects.JUMP_BOOST, MobEffects.WEAKNESS, MobEffects.BLINDNESS, MobEffects.POISON,
        MobEffects.SATURATION, MobEffects.FIRE_RESISTANCE, MobEffects.REGENERATION, MobEffects.WITHER);

    /** 효과마다 꽃으로 만든 스튜와 같은 시간 (꽃이 없으면 8초) */
    private static Map<Holder<MobEffect>, SuspiciousStewEffects.Entry> stewTable;

    private static SuspiciousStewEffects.Entry stewEntry(Holder<MobEffect> eff) {
        if (stewTable == null) {
            stewTable = new HashMap<>();
            for (SuspiciousEffectHolder h : SuspiciousEffectHolder.getAllEffectHolders()) {
                for (SuspiciousStewEffects.Entry en : h.getSuspiciousEffects().effects()) stewTable.putIfAbsent(en.effect(), en);
            }
        }
        SuspiciousStewEffects.Entry en = stewTable.get(eff);
        return en != null ? en : new SuspiciousStewEffects.Entry(eff, SuspiciousStewEffects.DEFAULT_DURATION);
    }

    /** 수상한 스튜를 효과 9가지 중 하나씩 랜덤으로 줘요. 준 개수를 돌려줘요 */
    private static int giveStews(ServerPlayer p, int qty) {
        int given = 0;
        for (int i = 0; i < qty; i++) {
            if (Inv.emptySlots(p) <= 0) break;
            Holder<MobEffect> eff = STEW_EFFECTS.get(p.getRandom().nextInt(STEW_EFFECTS.size()));
            ItemStack s = new ItemStack(Items.SUSPICIOUS_STEW);
            s.set(DataComponents.SUSPICIOUS_STEW_EFFECTS, new SuspiciousStewEffects(List.of(stewEntry(eff))));
            EconItems.markPurchased(s);
            if (p.getInventory().add(s)) given++;
        }
        p.inventoryMenu.broadcastChanges();
        return given;
    }

    // ── 특별 상점 ───────────────────────────────────────────────

    private static String specialDesc(String id) {
        if (id.equals(Prices.RETURN_TICKET.id)) return "3초 꾹 누르면 그 자리를 저장, 다음에 1.5초 꾹 누르면 그곳으로 이동해요. (1회용)";
        if (id.equals(Prices.INVENTORY_TICKET.id)) return "갖고만 있으면 죽을 때 인벤토리·갑옷·경험치를 지켜주고 1장이 사라져요.";
        if (id.equals(Prices.HOME_STAND.id)) return "이름이 '집'인 갑옷 거치대예요. 내 땅 안에 놓으면 /집 메뉴의 순간이동이 이 거치대로 데려다줘요.";
        return "오버월드에서 들고 블록 두 곳을 누르면 그 직사각형 땅을 살 수 있어요. 땅값은 1칸에 "
            + Format.won(Prices.LAND_PRICE_PER_BLOCK) + "이고, 지금 내는 돈은 수수료예요.";
    }

    public static void openSpecial(ServerPlayer p) {
        List<Prices.Special> list = Prices.specials();
        List<Button> bs = new ArrayList<>();
        for (Prices.Special e : list) bs.add(Button.of(EconItems.make(e.id, 1), "§e" + e.name, "§2" + Format.won(e.buy)));
        bs.add(Button.of(Items.BARRIER, "§7닫기"));
        Ui.menu(p, "특별 상점", moneyLine(p) + "\n살 물건을 고르세요.", bs, sel -> {
            if (sel == null || sel >= list.size()) return;
            Prices.Special e = list.get(sel);
            Ui.confirm(p, e.name, specialDesc(e.id) + "\n\n가격: " + Format.won(e.buy) + "\n" + moneyLine(p), "§2살게요", "§7뒤로", ok -> {
                if (!ok) {
                    openSpecial(p);
                    return;
                }
                Prices.BuyEntry be = new Prices.BuyEntry();
                be.id = e.id;
                be.name = e.name;
                be.buy = e.buy;
                be.group = "특별";
                if (e == Prices.HOME_STAND) be.special = "home_stand";
                buyItem(p, be, () -> openSpecial(p));
            });
        });
    }

    // ── 판매 상점 ───────────────────────────────────────────────

    /** 아이템 ID와 1개 가격으로 묶은 팔 물건 */
    private record Offer(String key, String id, String name, long unit, int count, String detail, ItemStack icon) {}

    private static String describe(ItemStack s) {
        Valuation.Condition c = conditionOf(s);
        List<String> parts = new ArrayList<>();
        if (c.maxDurability() > 0) {
            long pct = Math.round((c.maxDurability() - (double) c.damage()) / c.maxDurability() * 100);
            if (pct < 100) parts.add("내구도 " + pct + "%");
        }
        if (c.enchantLevels() > 0) parts.add(c.purchased() ? "구매품" : "마법 " + c.enchantLevels() + "레벨");
        else if (c.purchased()) parts.add("구매품");
        return parts.isEmpty() ? "" : " (" + String.join(", ", parts) + ")";
    }

    /** 인벤토리(36칸, 갑옷·왼손 제외)에서 이 분류로 팔 수 있는 물건 */
    private static List<Offer> scanOffers(ServerPlayer p, Prices.Category<Prices.SellEntry> cat) {
        Map<String, Integer> order = new HashMap<>();
        for (int i = 0; i < cat.items.size(); i++) order.put(cat.items.get(i).id, i);
        Map<String, Offer> map = new LinkedHashMap<>();
        for (ItemStack s : Inv.main(p)) {
            if (s.isEmpty() || !order.containsKey(EconItems.idOf(s))) continue;
            long unit = unitSellPrice(s);
            if (unit < 0) continue;
            String key = EconItems.idOf(s) + "|" + unit;
            Offer o = map.get(key);
            if (o != null) map.put(key, new Offer(key, o.id, o.name, unit, o.count + s.getCount(), o.detail, o.icon));
            else map.put(key, new Offer(key, EconItems.idOf(s), Prices.findSell(EconItems.idOf(s)).name, unit, s.getCount(), describe(s), s.copyWithCount(1)));
        }
        List<Offer> out = new ArrayList<>(map.values());
        out.sort((a, b) -> {
            int d = Integer.compare(order.get(a.id), order.get(b.id));
            return d != 0 ? d : Long.compare(b.unit, a.unit);
        });
        return out;
    }

    private record Sold(int sold, long earned) {}

    /** 조건에 맞는 아이템을 최대 amount개 팔아요 */
    private static Sold sellMatching(ServerPlayer p, BiPredicate<ItemStack, Long> match, int amount) {
        NonNullList<ItemStack> items = Inv.main(p);
        int left = amount;
        int sold = 0;
        long earned = 0;
        for (int i = 0; i < items.size() && left > 0; i++) {
            ItemStack s = items.get(i);
            if (s.isEmpty()) continue;
            long unit = unitSellPrice(s);
            if (unit < 0 || !match.test(s, unit)) continue;
            int n = Math.min(s.getCount(), left);
            s.shrink(n);
            if (s.isEmpty()) items.set(i, ItemStack.EMPTY);
            left -= n;
            sold += n;
            earned += unit * n;
        }
        p.getInventory().setChanged();
        p.inventoryMenu.broadcastChanges();
        if (earned > 0) Money.add(Money.id(p), earned);
        return new Sold(sold, earned);
    }

    public static void openSell(ServerPlayer p) {
        List<Prices.Category<Prices.SellEntry>> cats = Prices.SELL_CATEGORIES;
        List<Button> bs = new ArrayList<>();
        for (Prices.Category<Prices.SellEntry> c : cats) {
            int n = scanOffers(p, c).size();
            bs.add(Button.of(iconOf(c.items.get(0).id), "§f" + c.name, n > 0 ? "§2팔 수 있는 물건 " + n + "종" : "§8팔 수 있는 물건 없음"));
        }
        bs.add(Button.of(Items.BARRIER, "§7닫기"));
        Ui.menu(p, "판매 상점", moneyLine(p) + "\n팔 물건의 분류를 고르세요.\n§7갑옷 칸과 왼손에 든 물건은 팔리지 않아요.", bs, sel -> {
            if (sel == null || sel >= cats.size()) return;
            sellCategory(p, cats.get(sel));
        });
    }

    private static void sellCategory(ServerPlayer p, Prices.Category<Prices.SellEntry> cat) {
        List<Offer> offers = scanOffers(p, cat);
        long total = 0;
        for (Offer o : offers) total += o.unit * o.count;
        List<Button> bs = new ArrayList<>();
        if (!offers.isEmpty()) bs.add(Button.of(Items.EMERALD, "§2이 분류에서 팔 수 있는 것 모두 팔기", "§f합계 " + Format.won(total)));
        for (Offer o : offers) bs.add(Button.of(o.icon, "§f" + o.name + o.detail + " ×" + Format.comma(o.count), "§2개당 " + Format.won(o.unit)));
        bs.add(Button.of(Items.PAPER, "§f가격표 보기"));
        bs.add(Button.of(Items.ARROW, "§7뒤로"));
        String body = offers.isEmpty()
            ? moneyLine(p) + "\n이 분류에서 팔 수 있는 물건이 인벤토리에 없어요."
            : moneyLine(p) + "\n팔 물건을 고르세요.";
        Ui.menu(p, "판매 상점 - " + cat.name, body, bs, sel -> {
            if (sel == null) return;
            int base = offers.isEmpty() ? 0 : 1;
            if (!offers.isEmpty() && sel == 0) {
                sellAll(p, cat);
                return;
            }
            int idx = sel - base;
            if (idx < offers.size()) {
                sellOffer(p, cat, offers.get(idx));
            } else if (idx == offers.size()) {
                Ui.notice(p, cat.name + " 판매가", PriceText.sellList(cat), "§a뒤로", () -> sellCategory(p, cat));
            } else {
                openSell(p);
            }
        });
    }

    private static void sellOffer(ServerPlayer p, Prices.Category<Prices.SellEntry> cat, Offer offer) {
        Runnable back = () -> sellCategory(p, cat);
        Ui.amount(p, offer.name + " 팔기", "개당 " + Format.won(offer.unit) + " · 가진 개수 " + Format.comma(offer.count) + "개\n몇 개 팔까요?", offer.count, qty -> {
            if (qty == null) {
                back.run();
                return;
            }
            Ui.confirm(p, "판매 확인", offer.name + offer.detail + " " + Format.comma(qty) + "개를 " + Format.won(offer.unit * qty) + "에 팔까요?", "§2팔기", ok -> {
                if (!ok) {
                    back.run();
                    return;
                }
                // 그 사이 인벤토리가 바뀌었는지 다시 확인해요
                Offer now = null;
                for (Offer o : scanOffers(p, cat)) if (o.key.equals(offer.key)) now = o;
                if (now == null || now.count < qty) {
                    p.sendSystemMessage(Ui.text("§c인벤토리가 바뀌어서 팔지 못했어요. 다시 골라 주세요."));
                    return;
                }
                Sold r = sellMatching(p, (s, unit) -> EconItems.idOf(s).equals(offer.id) && unit == offer.unit, qty);
                if (r.sold > 0) Log.add("판매", List.of(Money.name(p)), Money.name(p) + ": " + offer.name + " " + Format.comma(r.sold) + "개 +" + Format.won(r.earned));
                p.sendSystemMessage(Ui.text("§a" + offer.name + " " + Format.comma(r.sold) + "개를 " + Format.won(r.earned) + "에 팔았어요. §7(보유 "
                    + Format.won(Money.get(Money.id(p))) + ")"));
                ding(p);
                back.run();
            });
        });
    }

    private static void sellAll(ServerPlayer p, Prices.Category<Prices.SellEntry> cat) {
        List<Offer> offers = scanOffers(p, cat);
        if (offers.isEmpty()) return;
        long total = 0;
        for (Offer o : offers) total += o.unit * o.count;
        List<String> lines = new ArrayList<>();
        for (Offer o : offers.subList(0, Math.min(30, offers.size()))) {
            lines.add("- " + o.name + o.detail + " ×" + Format.comma(o.count) + " = " + Format.won(o.unit * o.count));
        }
        if (offers.size() > 30) lines.add("… 외 " + (offers.size() - 30) + "종");
        Ui.confirm(p, "모두 팔기 확인", cat.name + " 분류에서 팔 수 있는 것을 모두 팔아요.\n\n" + String.join("\n", lines) + "\n\n§l합계 " + Format.won(total), "§2모두 팔기", ok -> {
            if (!ok) {
                sellCategory(p, cat);
                return;
            }
            Set<String> ids = new HashSet<>();
            for (Prices.SellEntry e : cat.items) ids.add(e.id);
            Sold r = sellMatching(p, (s, unit) -> ids.contains(EconItems.idOf(s)), Integer.MAX_VALUE);
            if (r.sold > 0) Log.add("판매", List.of(Money.name(p)), Money.name(p) + ": " + cat.name + " 모두 팔기 " + Format.comma(r.sold) + "개 +" + Format.won(r.earned));
            p.sendSystemMessage(Ui.text("§a" + cat.name + " 분류 물건 " + Format.comma(r.sold) + "개를 " + Format.won(r.earned) + "에 팔았어요. §7(보유 "
                + Format.won(Money.get(Money.id(p))) + ")"));
            ding(p);
            sellCategory(p, cat);
        });
    }
}
