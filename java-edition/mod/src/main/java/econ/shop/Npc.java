package econ.shop;

import econ.Config;
import econ.EconMod;
import econ.spawn.Spawn;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntitySpawnReason;
import net.minecraft.world.entity.EntityTypes;
import net.minecraft.world.entity.npc.villager.Villager;
import net.minecraft.world.entity.npc.villager.VillagerProfession;
import net.minecraft.world.entity.npc.villager.VillagerType;
import net.minecraft.world.phys.AABB;

/**
 * 상점 NPC (주민). 누르거나 치면 상점이 열려요.
 * AI가 없고, 다치지 않고, 늘 제자리에서 북쪽을 바라봐요.
 */
public final class Npc {
    private Npc() {}

    public static boolean isNpc(Entity e) {
        return e.entityTags().contains(Config.NPC_TAG);
    }

    /** NPC를 누르거나 쳤을 때 상점 열기. NPC가 아니면 false */
    public static boolean open(ServerPlayer p, Entity npc) {
        if (!isNpc(npc)) return false;
        for (Config.ShopSpot s : Config.SHOPS) {
            if (!npc.entityTags().contains(s.tag())) continue;
            switch (s.type()) {
                case SPECIAL -> Shops.openSpecial(p);
                case BUY -> Shops.openBuy(p);
                case SELL -> Shops.openSell(p);
            }
        }
        return true;
    }

    private static double[] home(Config.ShopSpot s, int f) {
        return new double[] {s.x() + 0.5, f + 1, s.z() + 0.5};
    }

    /** 청크가 막 불러와졌을 때는 NPC가 아직 안 보일 수 있어서, 두 번 연속 없을 때만 새로 만들어요 */
    private static final Map<Config.ShopType, Integer> missing = new HashMap<>();

    private static List<Villager> find(ServerLevel level, Config.ShopSpot s) {
        AABB box = new AABB(-64, level.getMinY(), -64, 64, level.getMaxY(), 64);
        return level.getEntities(EntityTypes.VILLAGER, box, v -> v.entityTags().contains(s.tag()));
    }

    /** 관리자용: 상점 NPC를 모두 지우고 새로 만들어요. 스폰지역이 불러와져 있지 않으면 false */
    public static boolean recreate() {
        Integer f = Spawn.floorY();
        if (f == null) return false;
        ServerLevel level = EconMod.overworld();
        for (Config.ShopSpot s : Config.SHOPS) {
            double[] h = home(s, f);
            if (!level.isLoaded(BlockPos.containing(h[0], h[1], h[2]))) return false;
        }
        for (Config.ShopSpot s : Config.SHOPS) for (Villager v : find(level, s)) v.discard();
        missing.clear();
        ensure(true);
        return true;
    }

    /** NPC가 없으면 만들고, 움직였으면 제자리·북쪽으로 돌려놔요 */
    public static void ensure(boolean force) {
        Integer f = Spawn.floorY();
        if (f == null || EconMod.server() == null) return;
        ServerLevel level = EconMod.overworld();
        for (Config.ShopSpot s : Config.SHOPS) {
            double[] h = home(s, f);
            if (!level.isLoaded(BlockPos.containing(h[0], h[1], h[2]))) {
                missing.remove(s.type());
                continue;
            }
            List<Villager> found = find(level, s);
            for (int i = 1; i < found.size(); i++) found.get(i).discard();
            Villager npc = found.isEmpty() ? null : found.get(0);
            if (npc == null) {
                int n = missing.merge(s.type(), 1, Integer::sum);
                if (!force && n < 2) continue;
                missing.remove(s.type());
                npc = create(level, s, h);
                if (npc == null) continue;
            } else {
                missing.remove(s.type());
            }
            keep(npc, s, h);
        }
    }

    private static Villager create(ServerLevel level, Config.ShopSpot s, double[] h) {
        Villager v = EntityTypes.VILLAGER.create(level, EntitySpawnReason.COMMAND);
        if (v == null) return null;
        v.snapTo(h[0], h[1], h[2], 180f, 0f);
        v.addTag(Config.NPC_TAG);
        v.addTag(s.tag());
        var reg = level.registryAccess();
        v.setVillagerData(v.getVillagerData()
            .withType(reg, VillagerType.PLAINS)
            .withProfession(reg, switch (s.type()) {
                case SPECIAL -> VillagerProfession.NONE;
                case BUY -> VillagerProfession.FARMER;
                case SELL -> VillagerProfession.LIBRARIAN;
            })
            .withLevel(5));
        if (s.baby()) v.setAge(-1_000_000_000);
        level.addFreshEntity(v);
        return v;
    }

    private static void keep(Villager npc, Config.ShopSpot s, double[] h) {
        if (!npc.isNoAi()) npc.setNoAi(true);
        npc.setPermanentlyInvulnerable(true);
        npc.setPersistenceRequired();
        npc.setSilent(true);
        if (npc.getCustomName() == null || !npc.getCustomName().getString().equals(s.name())) {
            npc.setCustomName(econ.ui.Ui.text(s.name()));
        }
        npc.setCustomNameVisible(true);
        if (s.baby() && npc.getAge() > -100_000_000) npc.setAge(-1_000_000_000);
        if (!s.baby() && npc.getAge() < 0) npc.setAge(0);
        if (Math.abs(npc.getX() - h[0]) > 0.15 || Math.abs(npc.getZ() - h[2]) > 0.15 || Math.abs(npc.getY() - h[1]) > 0.6) {
            npc.teleportTo(h[0], h[1], h[2]);
        }
        if (Math.abs(npc.getYRot() - 180f) > 1 || Math.abs(npc.getYHeadRot() - 180f) > 1) {
            npc.setYRot(180f);
            npc.setYHeadRot(180f);
            npc.setYBodyRot(180f);
        }
    }
}
