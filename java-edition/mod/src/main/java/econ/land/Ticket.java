package econ.land;

import econ.EconMod;
import econ.Log;
import econ.Money;
import econ.State;
import econ.Tasks;
import econ.data.Prices;
import econ.item.EconItems;
import econ.ui.Ui;
import econ.util.Format;
import econ.util.Inv;
import econ.util.Particles;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import net.minecraft.core.BlockPos;
import net.minecraft.core.particles.ParticleOptions;
import net.minecraft.core.particles.ParticleTypes;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.sounds.SoundEvents;
import net.minecraft.world.level.Level;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.HitResult;

/** 땅 소유권: 오버월드에서 블록 2개를 눌러 꼭짓점을 정하고, 가격을 확인하고, 이름을 정하면 내 땅이 돼요 */
public final class Ticket {
    private Ticket() {}

    /** 입자로 보여주는 거리 */
    private static final int SHOW_RADIUS = 20;

    private static final class Selection {
        BlockPos a;
        BlockPos b;
    }

    private static final Map<UUID, Selection> selections = new HashMap<>();
    private static final Map<UUID, Long> lastTap = new HashMap<>();

    public static boolean isTicket(net.minecraft.world.item.ItemStack s) {
        return EconItems.is(s, Prices.LAND_TICKET.id);
    }

    private static boolean holding(ServerPlayer p) {
        return isTicket(p.getMainHandItem());
    }

    /** 땅 이름 다듬기: 색 코드 빼고, 너무 길면 자르기 */
    public static String cleanName(String raw) {
        if (raw == null) return "";
        String s = raw.replaceAll("§.", "").replaceAll("\\s+", " ").trim();
        return s.length() > 24 ? s.substring(0, 24) : s;
    }

    /** 땅을 만들 수 없는 이유 (괜찮으면 null) */
    private static String problemOf(ServerPlayer p, Rect rect) {
        Rect sp = Rules.SPAWN_RECT;
        if (rect.overlaps(sp)) return "스폰지역 (" + sp.x1() + "," + sp.z1() + ")~(" + sp.x2() + "," + sp.z2() + ")과 겹쳐요.";
        List<String> names = new ArrayList<>();
        for (Land l : State.get().lands) {
            boolean hit = false;
            for (Rect r : l.rects) if (r.overlaps(rect)) hit = true;
            if (hit) names.add(l.ownerId.equals(Money.id(p)) ? "내 땅 '" + l.name + "'" : l.ownerName + "님의 땅 '" + l.name + "'");
        }
        if (!names.isEmpty()) return "다른 땅과 겹쳐요: " + String.join(", ", names);
        long price = rect.area() * Prices.LAND_PRICE_PER_BLOCK;
        long money = Money.get(Money.id(p));
        if (money < price) return "돈이 모자라요. 땅값 " + Format.won(price) + ", 보유 " + Format.won(money);
        if (Inv.count(p, Ticket::isTicket) < 1) return "인벤토리에 땅 소유권이 없어요.";
        return null;
    }

    private static void purchaseFlow(ServerPlayer p, Rect rect, Runnable done) {
        String title = "땅 소유권";
        long area = rect.area();
        long price = area * Prices.LAND_PRICE_PER_BLOCK;
        String first = problemOf(p, rect);
        if (first != null) {
            Ui.notice(p, title, "§c땅을 만들 수 없어요.§r\n\n" + first + "\n\n소유권과 돈은 그대로예요. 블록 2개를 다시 눌러 주세요.", done);
            return;
        }
        long money = Money.get(Money.id(p));
        String body = String.join("\n",
            "범위: (" + rect.x1() + ", " + rect.z1() + ") ~ (" + rect.x2() + ", " + rect.z2() + ")",
            "크기: " + rect.width() + " × " + rect.depth() + " = " + Format.comma(area) + "칸",
            "§7(양 끝 칸 포함, 맨 아래부터 맨 위까지)§r",
            "",
            "땅값: " + Format.comma(area) + "칸 × " + Format.won(Prices.LAND_PRICE_PER_BLOCK) + " = §e" + Format.won(price) + "§r",
            "보유 금액: " + Format.won(money) + " → " + Format.won(money - price),
            "",
            "구매하면 땅값을 내고 땅 소유권 1장을 써요.");
        Ui.confirm(p, "땅 사기", body, "§2구매", "§7취소", ok -> {
            if (!ok) {
                p.sendSystemMessage(Ui.text("§7땅 사기를 취소했어요. 블록을 다시 누르면 새로 고를 수 있어요."));
                done.run();
                return;
            }
            String def = Money.name(p) + "의 땅 " + (State.landsOf(Money.id(p)).size() + 1);
            Ui.text(p, "땅 이름", "땅 이름을 정해 주세요 (최대 24자)", def, typed -> {
                // '취소'를 쓰거나 2분 동안 입력하지 않으면 돈을 내지 않고 그만둬요
                if (typed == null) {
                    p.sendSystemMessage(Ui.text("§7땅 사기를 취소했어요. 소유권과 돈은 그대로예요."));
                    done.run();
                    return;
                }
                String name = cleanName(typed);
                if (name.isEmpty()) name = def;
                // 창을 보는 동안 바뀌었을 수 있어서 다시 확인해요
                String again = problemOf(p, rect);
                if (again != null) {
                    Ui.notice(p, title, "§c땅을 만들 수 없어요.§r\n\n" + again + "\n\n소유권과 돈은 그대로예요.", done);
                    return;
                }
                if (!Money.trySpend(Money.id(p), price)) {
                    Ui.notice(p, title, "§c돈이 모자라요.§r 소유권과 돈은 그대로예요.", done);
                    return;
                }
                if (Inv.remove(p, Ticket::isTicket, 1) < 1) {
                    Money.add(Money.id(p), price);
                    Ui.notice(p, title, "§c땅 소유권을 찾지 못했어요.§r 돈은 돌려드렸어요.", done);
                    return;
                }
                Land land = new Land();
                land.ownerId = Money.id(p);
                land.ownerName = Money.name(p);
                land.name = name;
                land.rects.add(rect);
                land.paid = price;
                State.addLand(land);
                Log.add("땅 구매", List.of(Money.name(p)), Money.name(p) + ": '" + land.name + "' " + Format.comma(area) + "칸 -" + Format.won(price));
                p.sendSystemMessage(Ui.text("§a땅 '" + land.name + "'을(를) 샀어요! §7(" + Format.comma(area) + "칸, " + Format.won(price) + ")"));
                p.sendSystemMessage(Ui.text("§7/집 에서 친구 허락, 이름 바꾸기, 땅 합치기 등을 할 수 있어요."));
                Inv.sound(p, SoundEvents.PLAYER_LEVELUP, 0.8f, 1f);
                done.run();
            });
        });
    }

    /** 소유권을 들고 블록을 눌렀을 때 */
    public static void onTap(ServerPlayer p, BlockPos pos) {
        long now = Tasks.now();
        if (now - lastTap.getOrDefault(p.getUUID(), -100L) < 6) return;
        lastTap.put(p.getUUID(), now);
        if (p.level().dimension() != Level.OVERWORLD) {
            p.sendSystemMessage(Ui.text("§c땅 소유권은 오버월드에서만 쓸 수 있어요."));
            return;
        }
        if (p.isShiftKeyDown()) {
            selections.remove(p.getUUID());
            p.sendSystemMessage(Ui.text("§e꼭짓점 고르기를 처음부터 다시 해요. 첫 번째 꼭짓점 블록을 누르세요."));
            return;
        }
        Selection sel = selections.get(p.getUUID());
        if (sel == null || sel.b != null) {
            sel = new Selection();
            sel.a = pos.immutable();
            selections.put(p.getUUID(), sel);
            p.sendSystemMessage(Ui.text("§a첫 번째 꼭짓점: (" + pos.getX() + ", " + pos.getZ() + ")§r  이제 반대쪽 꼭짓점 블록을 누르세요."));
            Inv.sound(p, SoundEvents.UI_BUTTON_CLICK.value(), 0.5f, 1f);
            return;
        }
        sel.b = pos.immutable();
        Rect rect = Rect.of(sel.a.getX(), sel.a.getZ(), pos.getX(), pos.getZ());
        p.sendSystemMessage(Ui.text("§a두 번째 꼭짓점: (" + pos.getX() + ", " + pos.getZ() + ")"));
        Inv.sound(p, SoundEvents.UI_BUTTON_CLICK.value(), 0.5f, 1f);
        final Selection mine = sel;
        purchaseFlow(p, rect, () -> {
            if (selections.get(p.getUUID()) == mine) selections.remove(p.getUUID());
        });
    }

    /** 소유권을 들고 허공을 눌렀을 때 */
    public static void onUseAir(ServerPlayer p) {
        if (p.isShiftKeyDown()) {
            if (selections.remove(p.getUUID()) != null) p.sendSystemMessage(Ui.text("§e꼭짓점 고르기를 처음부터 다시 해요."));
            return;
        }
        if (Tasks.now() - lastTap.getOrDefault(p.getUUID(), -100L) < 6) return;
        Money.flash(p, "§e땅 소유권은 블록을 눌러서 써요.", 40);
    }

    public static void onLeave(ServerPlayer p) {
        selections.remove(p.getUUID());
        lastTap.remove(p.getUUID());
    }

    private static void drawRect(ServerPlayer p, Rect rect, double y, ParticleOptions particle, int every) {
        for (Geometry.Point pt : Geometry.outlinePointsNear(rect, p.getX(), p.getZ(), SHOW_RADIUS)) {
            if (every > 1 && Math.floorMod(pt.x() + pt.z(), every) != 0) continue;
            Particles.show(p, particle, pt.x(), y, pt.z());
        }
    }

    private static boolean near(Rect r, double x, double z, double d) {
        return x >= r.x1() - d && x <= r.x2() + 1 + d && z >= r.z1() - d && z <= r.z2() + 1 + d;
    }

    /** 소유권을 든 사람에게 고르는 범위와 주변 땅 경계를 보여줘요 */
    private static void showSelection(ServerPlayer p) {
        if (p.level().dimension() != Level.OVERWORLD) {
            Money.flash(p, "§c땅 소유권은 오버월드에서만 쓸 수 있어요.", 12);
            return;
        }
        double y = Math.floor(p.getY()) + 1.2;
        // 이미 있는 땅과 스폰지역 (주황 불꽃, 2칸마다)
        List<Rect> others = new ArrayList<>();
        others.add(Rules.SPAWN_RECT);
        for (Land l : State.get().lands) if (near(Geometry.bounding(l.rects), p.getX(), p.getZ(), SHOW_RADIUS)) others.addAll(l.rects);
        for (Rect r : others) if (near(r, p.getX(), p.getZ(), SHOW_RADIUS)) drawRect(p, r, y, ParticleTypes.FLAME, 2);

        Selection sel = selections.get(p.getUUID());
        if (sel == null) {
            Money.flash(p, "§f땅 소유권: §a첫 번째 꼭짓점 블록을 누르세요 §7(웅크리고 누르면 다시 고르기)", 12);
            return;
        }
        BlockPos b = sel.b;
        if (b == null) {
            HitResult hit = p.pick(64, 1f, false);
            if (hit instanceof BlockHitResult bh && hit.getType() == HitResult.Type.BLOCK) b = bh.getBlockPos();
        }
        Rect rect = Rect.of(sel.a.getX(), sel.a.getZ(), b != null ? b.getX() : sel.a.getX(), b != null ? b.getZ() : sel.a.getZ());
        drawRect(p, rect, y, ParticleTypes.HAPPY_VILLAGER, 1);
        long area = rect.area();
        String size = rect.width() + "×" + rect.depth() + " = " + Format.comma(area) + "칸 → " + Format.won(area * Prices.LAND_PRICE_PER_BLOCK);
        Money.flash(p, sel.b != null ? "§f고른 땅 §e" + size : "§f두 번째 꼭짓점을 누르세요 · 지금 §e" + size, 12);
    }

    public static void setup() {
        Tasks.every(10, () -> {
            for (ServerPlayer p : EconMod.players()) if (holding(p)) showSelection(p);
        });
    }
}
