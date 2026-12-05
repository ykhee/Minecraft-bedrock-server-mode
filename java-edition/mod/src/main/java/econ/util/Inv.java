package econ.util;

import java.util.function.IntFunction;
import java.util.function.Predicate;
import net.minecraft.core.NonNullList;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.network.protocol.game.ClientboundSoundPacket;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.sounds.SoundSource;
import net.minecraft.world.item.ItemStack;

/** 인벤토리 도우미. 인벤토리는 핫바 + 가방 36칸 (갑옷·왼손 제외) */
public final class Inv {
    private Inv() {}

    public static NonNullList<ItemStack> main(ServerPlayer p) {
        return p.getInventory().getNonEquipmentItems();
    }

    public static int emptySlots(ServerPlayer p) {
        int n = 0;
        for (ItemStack s : main(p)) if (s.isEmpty()) n++;
        return n;
    }

    /** 아이템을 주고, 다 안 들어가면 남은 것을 발밑에 떨어뜨려요. 떨어뜨린 개수를 돌려줘요 */
    public static int give(ServerPlayer p, ItemStack stack) {
        ItemStack s = stack.copy();
        p.getInventory().add(s);
        int left = s.getCount();
        if (left > 0) {
            net.minecraft.world.entity.item.ItemEntity drop = p.createItemStackToDrop(s, false, false);
            if (drop != null) {
                drop.setNoPickUpDelay();
                p.level().addFreshEntity(drop);
            }
        }
        p.inventoryMenu.broadcastChanges();
        return left;
    }

    /** 같은 아이템을 여러 개 줘요. make(n)이 n개 묶음을 만들어요 */
    public static int giveMany(ServerPlayer p, int total, IntFunction<ItemStack> make) {
        int dropped = 0;
        int remaining = total;
        while (remaining > 0) {
            ItemStack probe = make.apply(1);
            int per = Math.max(1, probe.getMaxStackSize());
            int n = Math.min(per, remaining);
            dropped += give(p, n == 1 ? probe : make.apply(n));
            remaining -= n;
        }
        return dropped;
    }

    public static int count(ServerPlayer p, Predicate<ItemStack> match) {
        int n = 0;
        for (ItemStack s : main(p)) if (!s.isEmpty() && match.test(s)) n += s.getCount();
        return n;
    }

    /** 조건에 맞는 아이템을 amount개 없애요. 실제로 없앤 개수를 돌려줘요 */
    public static int remove(ServerPlayer p, Predicate<ItemStack> match, int amount) {
        int left = amount;
        NonNullList<ItemStack> items = main(p);
        for (int i = 0; i < items.size() && left > 0; i++) {
            ItemStack s = items.get(i);
            if (s.isEmpty() || !match.test(s)) continue;
            int n = Math.min(left, s.getCount());
            s.shrink(n);
            if (s.isEmpty()) items.set(i, ItemStack.EMPTY);
            left -= n;
        }
        p.getInventory().setChanged();
        p.inventoryMenu.broadcastChanges();
        return amount - left;
    }

    /** 그 사람에게만 들리는 소리 */
    public static void sound(ServerPlayer p, SoundEvent sound, float volume, float pitch) {
        p.connection.send(new ClientboundSoundPacket(BuiltInRegistries.SOUND_EVENT.wrapAsHolder(sound), SoundSource.PLAYERS,
            p.getX(), p.getY(), p.getZ(), volume, pitch, p.getRandom().nextLong()));
    }
}
