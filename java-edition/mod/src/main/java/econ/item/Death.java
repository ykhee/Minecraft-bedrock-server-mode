package econ.item;

import econ.EconMod;
import econ.data.Prices;
import econ.ui.Ui;
import econ.util.Inv;
import net.minecraft.core.component.DataComponents;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.tags.DamageTypeTags;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.ExperienceOrb;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.entity.monster.Creeper;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.component.ResolvableProfile;
import net.minecraft.world.item.enchantment.EnchantmentEffectComponents;
import net.minecraft.world.item.enchantment.EnchantmentHelper;
import net.minecraft.world.level.gamerules.GameRules;
import net.minecraft.world.phys.Vec3;

/**
 * 죽었을 때 처리
 * 1) 인벤토리 저장권: 게임 규칙 keepInventory를 켜 두고, 저장권이 없으면 원래 게임처럼 물건과 경험치를 떨어뜨려요.
 * 2) 충전된 크리퍼 폭발로 죽은 플레이어는 그 사람 얼굴의 플레이어 머리를 떨어뜨려요.
 */
public final class Death {
    private Death() {}

    private static boolean isTicket(ItemStack s) {
        return EconItems.is(s, Prices.INVENTORY_TICKET.id);
    }

    public static void setup() {
        // 인벤토리 저장권: 게임은 항상 물건을 지키고, 저장권이 없을 때만 여기서 떨어뜨려요
        ServerLevel level = EconMod.overworld();
        level.getGameRules().set(GameRules.KEEP_INVENTORY, true, EconMod.server());
    }

    private static void spawnItem(ServerLevel level, Vec3 at, ItemStack s) {
        ItemEntity e = new ItemEntity(level, at.x, at.y, at.z, s);
        e.setDefaultPickUpDelay();
        level.addFreshEntity(e);
    }

    /** 원래 게임처럼 물건을 떨어뜨리고 경험치를 잃어요 */
    private static void dropEverything(ServerPlayer p, Vec3 at) {
        ServerLevel level = p.level();
        Inventory inv = p.getInventory();
        for (int i = 0; i < inv.getContainerSize(); i++) {
            ItemStack s = inv.getItem(i);
            if (s.isEmpty()) continue;
            inv.setItem(i, ItemStack.EMPTY);
            if (EnchantmentHelper.has(s, EnchantmentEffectComponents.PREVENT_EQUIPMENT_DROP)) continue;
            ItemEntity drop = p.createItemStackToDrop(s, true, false);
            if (drop != null) level.addFreshEntity(drop);
        }
        // 경험치: 원래 게임처럼 레벨 × 7 (최대 100)만 떨어뜨려요
        int xp = Math.min(100, p.experienceLevel * 7);
        p.setExperienceLevels(0);
        p.setExperiencePoints(0);
        p.totalExperience = 0;
        if (xp > 0) ExperienceOrb.award(level, at, xp);
    }

    /** 플레이어가 죽은 뒤 (아이템은 아직 그대로예요) */
    public static void onDeath(ServerPlayer p, DamageSource src) {
        Vec3 at = p.position();
        // 플레이어 머리
        if (src.is(DamageTypeTags.IS_EXPLOSION) && src.getDirectEntity() instanceof Creeper c && c.isPowered()) {
            ItemStack head = new ItemStack(Items.PLAYER_HEAD);
            head.set(DataComponents.PROFILE, ResolvableProfile.createResolved(p.getGameProfile()));
            spawnItem(p.level(), at, head);
        }
        // 인벤토리 저장권
        int tickets = Inv.count(p, Death::isTicket);
        if (tickets > 0) {
            Inv.remove(p, Death::isTicket, 1);
            p.sendSystemMessage(Ui.text("§a인벤토리 저장권 1장을 써서 물건과 경험치를 지켰어요. §7(남은 저장권 " + (tickets - 1) + "장)"));
            return;
        }
        dropEverything(p, at);
    }
}
