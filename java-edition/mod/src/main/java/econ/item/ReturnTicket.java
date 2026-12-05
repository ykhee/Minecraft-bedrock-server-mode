package econ.item;

import econ.EconMod;
import econ.Money;
import econ.Tasks;
import econ.data.Prices;
import econ.ui.Ui;
import econ.util.Format;
import econ.util.Inv;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import net.minecraft.core.registries.Registries;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.sounds.SoundEvents;
import net.minecraft.world.entity.Relative;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.Level;
import net.minecraft.world.phys.Vec3;

/**
 * 귀환권: 처음 3초 꾹 누르면 그 자리를 저장, 저장된 귀환권을 1.5초 꾹 누르면 그곳으로 이동 (1회용).
 * 아이템은 '음식'처럼 꾹 눌러 쓰는 방식이에요. 다 쓰면 게임이 1장을 없애고, 여기서 결과를 처리해요.
 * 누르는 동안 움직이면 사용이 멈춰서 귀환권은 그대로 남아요.
 */
public final class ReturnTicket {
    private ReturnTicket() {}

    private static final double SAVE_SECONDS = 3;
    private static final double USE_SECONDS = 1.5;
    /** 이만큼 넘게 움직이면 취소 */
    private static final double MOVE_LIMIT = 0.6;

    private record Use(boolean saved, Vec3 start, ResourceKey<Level> dim, long startTick) {}

    private static final Map<UUID, Use> using = new HashMap<>();

    public static boolean isTicket(ItemStack s) {
        String id = EconItems.idOf(s);
        return id.equals(Prices.RETURN_TICKET.id) || id.equals(Prices.SAVED_RETURN_TICKET_ID);
    }

    private static String bar(double ratio) {
        int n = 10;
        int filled = (int) Math.max(0, Math.min(n, Math.round(ratio * n)));
        return "§a" + "|".repeat(filled) + "§8" + "|".repeat(n - filled);
    }

    private static String xyz(double x, double y, double z) {
        return "(" + (int) Math.floor(x) + ", " + (int) Math.floor(y) + ", " + (int) Math.floor(z) + ")";
    }

    /** 오른쪽 버튼을 누르기 시작할 때 */
    public static void onStartUse(ServerPlayer p, ItemStack s) {
        if (!isTicket(s)) return;
        using.put(p.getUUID(), new Use(EconItems.is(s, Prices.SAVED_RETURN_TICKET_ID), p.position(), p.level().dimension(), Tasks.now()));
    }

    /** 다 썼을 때 (ItemStack.finishUsingItem 처음, 1장이 줄어들기 전) */
    public static void onFinish(ServerPlayer p, ItemStack used) {
        if (!isTicket(used)) return;
        Use st = using.remove(p.getUUID());
        ItemStack copy = used.copyWithCount(1);
        Vec3 at = p.position();
        ResourceKey<Level> dim = p.level().dimension();
        if (st != null && (st.start.distanceTo(at) > MOVE_LIMIT || st.dim != dim)) {
            // 움직였는데 다 쓴 경우: 귀환권을 돌려줘요
            Tasks.later(1, () -> {
                Inv.give(p, copy);
                p.sendSystemMessage(Ui.text("§e움직여서 취소됐어요. 귀환권은 돌려드렸어요."));
            });
            return;
        }
        Money.clearFlash(p);
        Tasks.later(1, () -> complete(p, copy, at, dim));
    }

    private static void complete(ServerPlayer p, ItemStack used, Vec3 at, ResourceKey<Level> dim) {
        if (p.isRemoved()) return;
        String dimId = dim.identifier().toString();
        if (EconItems.is(used, Prices.RETURN_TICKET.id)) {
            double x = Math.floor(at.x) + 0.5;
            double y = Math.floor(at.y + 0.001);
            double z = Math.floor(at.z) + 0.5;
            String where = Format.dimName(dimId) + " " + xyz(x, y, z);
            Inv.give(p, EconItems.savedReturnTicket(dimId, x, y, z, where));
            p.sendSystemMessage(Ui.text("§a귀환 지점을 저장했어요: " + where));
            Inv.sound(p, SoundEvents.EXPERIENCE_ORB_PICKUP, 0.6f, 1f);
            return;
        }
        // 저장된 귀환권: 그 자리로 이동
        CompoundTag tag = EconItems.data(used);
        String d = tag.getStringOr("econ_dim", "");
        ServerLevel target = d.isEmpty() ? null : EconMod.server().getLevel(ResourceKey.create(Registries.DIMENSION, Identifier.parse(d)));
        if (target == null) {
            Inv.give(p, used);
            p.sendSystemMessage(Ui.text("§e저장된 위치를 읽지 못했어요. 귀환권은 돌려드렸어요."));
            return;
        }
        double x = tag.getDoubleOr("econ_x", 0);
        double y = tag.getDoubleOr("econ_y", 0);
        double z = tag.getDoubleOr("econ_z", 0);
        p.teleportTo(target, x, y, z, Set.<Relative>of(), p.getYRot(), p.getXRot(), true);
        p.sendSystemMessage(Ui.text("§a귀환했어요: " + Format.dimName(d) + " " + xyz(x, y, z)));
        Tasks.later(2, () -> Inv.sound(p, SoundEvents.ENDERMAN_TELEPORT, 0.8f, 1f));
    }

    public static void onLeave(ServerPlayer p) {
        using.remove(p.getUUID());
    }

    /** 진행 표시와 움직임 확인 */
    public static void setup() {
        Tasks.every(2, () -> {
            using.entrySet().removeIf(en -> {
                ServerPlayer p = EconMod.player(en.getKey());
                Use st = en.getValue();
                if (p == null) return true;
                if (!p.isUsingItem() || !isTicket(p.getUseItem())) {
                    if (Tasks.now() - st.startTick > 2) Money.flash(p, "§7귀환권 사용을 취소했어요.", 30);
                    return true;
                }
                if (st.start.distanceTo(p.position()) > MOVE_LIMIT || p.level().dimension() != st.dim) {
                    p.stopUsingItem();
                    Money.flash(p, "§c움직여서 취소됐어요. 귀환권은 그대로예요.", 40);
                    return true;
                }
                double total = st.saved ? USE_SECONDS : SAVE_SECONDS;
                double elapsed = Math.min(total, (Tasks.now() - st.startTick) / 20.0);
                String label = st.saved ? "귀환하는 중" : "귀환 지점 저장 중";
                Money.flash(p, "§f" + label + " " + bar(elapsed / total) + " §f" + String.format("%.1f/%.1f초", elapsed, total), 10);
                return false;
            });
        });
    }
}
