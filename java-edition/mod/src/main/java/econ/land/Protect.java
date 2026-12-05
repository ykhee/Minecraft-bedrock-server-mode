package econ.land;

import econ.EconMod;
import econ.Money;
import econ.State;
import econ.Tasks;
import econ.admin.AdminAccess;
import econ.item.EconItems;
import econ.util.Ids;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.component.DataComponents;
import net.minecraft.network.protocol.game.ClientboundBlockUpdatePacket;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.tags.DamageTypeTags;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityTypes;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.OwnableEntity;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.entity.item.PrimedTnt;
import net.minecraft.world.entity.monster.Enemy;
import net.minecraft.world.entity.vehicle.minecart.MinecartTNT;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.ClipContext;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.DispenserBlock;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.HitResult;
import net.minecraft.world.phys.Vec3;

/**
 * 땅·스폰지역 보호
 * - 남의 땅·스폰지역: 블록 부수기·놓기·상호작용, 양동이, 동물·주민·갑옷 거치대 등 공격·상호작용 막기
 * - PvP: 공격자와 피해자가 둘 다 '누구의 땅도 아닌 곳' 또는 '공격자 본인의 땅'에 있을 때만
 * - 폭발: 땅 밖에서 생긴 폭발·밖에서 불붙은 TNT는 땅 안을 부수지 않아요. 스폰지역 블록은 절대 안 부서져요.
 * - TNT 카트: 땅 밖에서 들어오면 없애고 아이템을 땅 밖에 떨어뜨려요.
 * - 물·용암·불: 밖에서 흘러들거나 번져 올 수 없어요 (믹스인에서 불러요).
 */
public final class Protect {
    private Protect() {}

    // ── 구역 ────────────────────────────────────────────────────

    public static Rules.Zone zoneAt(Level level, double x, double z) {
        return State.zoneAt(level.dimension() == Level.OVERWORLD, (int) Math.floor(x), (int) Math.floor(z));
    }

    public static Rules.Zone zoneAt(Level level, BlockPos pos) {
        return State.zoneAt(level.dimension() == Level.OVERWORLD, pos.getX(), pos.getZ());
    }

    public static Rules.Zone zoneOf(Entity e) {
        return zoneAt(e.level(), e.getX(), e.getZ());
    }

    public static boolean mayUse(ServerPlayer p, Rules.Zone zone) {
        return Rules.canUse(zone, Money.id(p), Money.name(p)) || AdminAccess.isAdmin(p);
    }

    public static boolean mayUseAt(ServerPlayer p, Level level, BlockPos pos) {
        return mayUse(p, zoneAt(level, pos));
    }

    /** 밖에서 안으로 넘어오는지: 들어가는 곳이 지키는 구역(땅·스폰지역)이고, 나오는 곳과 다른 구역이면 true */
    public static boolean crossesInto(Level level, BlockPos from, BlockPos to) {
        if (!(level instanceof ServerLevel) || level.dimension() != Level.OVERWORLD) return false;
        if (from.getX() == to.getX() && from.getZ() == to.getZ()) return false;
        Rules.Zone target = zoneAt(level, to);
        if (target.isWild()) return false;
        return !target.same(zoneAt(level, from));
    }

    // ── 안내 문구 (너무 자주 뜨지 않게) ─────────────────────────

    private static final Map<UUID, Long> lastWarn = new HashMap<>();

    public static void warn(ServerPlayer p, String text) {
        long now = Tasks.now();
        if (now - lastWarn.getOrDefault(p.getUUID(), -100L) < 20) return;
        lastWarn.put(p.getUUID(), now);
        Money.flash(p, text, 40);
    }

    public static void warnZone(ServerPlayer p, Rules.Zone zone) {
        if (zone.isSpawn()) {
            warn(p, "§c스폰지역에서는 블록과 물건을 건드릴 수 없어요.");
        } else if (zone.isLand()) {
            Land l = State.land(zone.land().id());
            warn(p, "§c" + (l != null ? l.ownerName : "다른 사람") + "님의 땅이에요. 허락받아야 쓸 수 있어요.");
        }
    }

    // ── 블록·아이템 목록 ────────────────────────────────────────

    /** 손에 든 물건과 상관없이 누르면 무언가 일어나는 블록 (열기, 켜기, 눕기 등). ID에 이 글자가 들어 있으면 해당해요 */
    public static final Pattern INTERACTIVE_BLOCK = Pattern.compile(
        "(chest|barrel|shulker_box|furnace|smoker|hopper|dispenser|dropper|crafter|door|trapdoor|fence_gate|button|lever|bed$|crafting_table|"
            + "anvil|enchanting_table|brewing_stand|beacon|cauldron|composter|jukebox|note_block|repeater|comparator|daylight_detector|lectern|"
            + "loom|cartography_table|grindstone|stonecutter|smithing_table|fletching_table|bell|campfire|cake|candle|flower_pot|potted_|"
            + "respawn_anchor|lodestone|bookshelf|decorated_pot|vault|trial_spawner|sign|bee_nest|beehive|cave_vines|sweet_berry_bush|"
            + "dragon_egg|end_portal_frame|tnt|copper_bulb|redstone_ore|redstone_wire|pumpkin|command_block|structure_block|jigsaw|"
            + "sculk_sensor|shelf|golem_statue)");

    /** 손에 들고 블록을 눌러도 블록을 바꾸지 않는 물건 (먹기, 읽기, 던지기 등) */
    private static final Set<String> SAFE_ITEM_IDS = Set.of(
        "minecraft:potion", "minecraft:milk_bucket", "minecraft:honey_bottle", "minecraft:ender_pearl", "minecraft:snowball",
        "minecraft:egg", "minecraft:blue_egg", "minecraft:brown_egg", "minecraft:bow", "minecraft:crossbow", "minecraft:trident",
        "minecraft:shield", "minecraft:compass", "minecraft:recovery_compass", "minecraft:clock", "minecraft:map",
        "minecraft:filled_map", "minecraft:spyglass", "minecraft:goat_horn", "minecraft:writable_book", "minecraft:written_book",
        "minecraft:splash_potion", "minecraft:lingering_potion", "minecraft:experience_bottle", "minecraft:wind_charge");

    /** 먹을 수 있지만 땅에 심어지는 것 */
    private static final Set<String> PLANTABLE_FOOD = Set.of(
        "minecraft:carrot", "minecraft:potato", "minecraft:sweet_berries", "minecraft:glow_berries");

    private static final Pattern SAFE_ITEM_PATTERN = Pattern.compile("_(sword|helmet|chestplate|leggings|boots|spear)$");

    /** 물·용암을 뜨거나 붓는 양동이 */
    private static final Set<String> BUCKETS = Set.of(
        "minecraft:bucket", "minecraft:water_bucket", "minecraft:lava_bucket", "minecraft:powder_snow_bucket", "minecraft:cod_bucket",
        "minecraft:salmon_bucket", "minecraft:pufferfish_bucket", "minecraft:tropical_fish_bucket", "minecraft:axolotl_bucket",
        "minecraft:tadpole_bucket");

    public static boolean isSafeItem(ItemStack s) {
        if (s.isEmpty()) return false;
        if (EconItems.idOf(s).startsWith("econ:")) return true;
        String id = Ids.of(s);
        if (SAFE_ITEM_IDS.contains(id)) return true;
        if (PLANTABLE_FOOD.contains(id)) return false;
        if (SAFE_ITEM_PATTERN.matcher(id).find()) return true;
        return s.has(DataComponents.FOOD);
    }

    private static boolean isInteractive(Level level, BlockPos pos) {
        return INTERACTIVE_BLOCK.matcher(Ids.of(level.getBlockState(pos)).replace("minecraft:", "")).find();
    }

    /** 막은 뒤 플레이어 화면의 블록·인벤토리를 서버 것으로 되돌려요 */
    public static void resync(ServerPlayer p, Level level, BlockPos pos) {
        for (BlockPos q : List.of(pos, pos.above(), pos.below(), pos.north(), pos.south(), pos.east(), pos.west())) {
            p.connection.send(new ClientboundBlockUpdatePacket(level, q));
        }
        p.inventoryMenu.sendAllDataToRemote();
    }

    // ── 블록 ────────────────────────────────────────────────────

    /** 블록 부수기. 막으면 false */
    public static boolean allowBreak(ServerPlayer p, Level level, BlockPos pos) {
        Rules.Zone zone = zoneAt(level, pos);
        if (mayUse(p, zone)) return true;
        warnZone(p, zone);
        return false;
    }

    /** 블록 누르기 (놓기 포함). 막으면 true */
    public static boolean blockUse(ServerPlayer p, Level level, BlockHitResult hit, ItemStack item) {
        if (AdminAccess.isAdmin(p)) return false;
        BlockPos pos = hit.getBlockPos();
        Rules.Zone zone = zoneAt(level, pos);
        if (!Rules.canUse(zone, Money.id(p), Money.name(p))) {
            // 먹기·읽기처럼 블록을 바꾸지 않는 물건은 막지 않아요 (상자·문 같은 블록은 빼고)
            if (isSafeItem(item) && !isInteractive(level, pos)) return false;
            warnZone(p, zone);
            resync(p, level, pos);
            return true;
        }
        // 내가 쓸 수 있는 블록이어도, 바로 옆 칸이 남의 땅이면 그쪽에 놓을 수 없어요
        if (!item.isEmpty() && !isSafeItem(item)) {
            Direction face = hit.getDirection();
            if (face.getAxis() == Direction.Axis.Y) return false;
            Rules.Zone next = zoneAt(level, pos.relative(face));
            if (!Rules.canUse(next, Money.id(p), Money.name(p))) {
                warnZone(p, next);
                resync(p, level, pos);
                return true;
            }
        }
        return false;
    }

    /** 양동이로 물·용암을 뜨거나 붓기 (블록을 누르지 않고 쓰는 경우). 막으면 true */
    public static boolean bucketUse(ServerPlayer p, Level level, ItemStack item) {
        if (!BUCKETS.contains(Ids.of(item)) || AdminAccess.isAdmin(p)) return false;
        boolean empty = item.is(Items.BUCKET);
        Vec3 eye = p.getEyePosition();
        Vec3 end = eye.add(p.getViewVector(1f).scale(p.blockInteractionRange()));
        BlockHitResult hit = level.clip(new ClipContext(eye, end, ClipContext.Block.OUTLINE,
            empty ? ClipContext.Fluid.SOURCE_ONLY : ClipContext.Fluid.NONE, p));
        if (hit.getType() != HitResult.Type.BLOCK) return false;
        BlockPos pos = hit.getBlockPos();
        Rules.Zone z1 = zoneAt(level, pos);
        Rules.Zone z2 = zoneAt(level, pos.relative(hit.getDirection()));
        Rules.Zone bad = !Rules.canUse(z1, Money.id(p), Money.name(p)) ? z1 : !Rules.canUse(z2, Money.id(p), Money.name(p)) ? z2 : null;
        if (bad == null) return false;
        warnZone(p, bad);
        resync(p, level, pos);
        return true;
    }

    // ── 엔티티 ──────────────────────────────────────────────────

    public static boolean isAlwaysAttackable(Entity e) {
        return e instanceof Enemy || Rules.ALWAYS_ATTACKABLE.contains(Ids.of(e));
    }

    /** 엔티티 누르기 (상점 NPC·플레이어는 빼고). 막으면 true */
    public static boolean entityUse(ServerPlayer p, Entity target) {
        if (target instanceof ServerPlayer) return false;
        Rules.Zone zone = zoneOf(target);
        if (mayUse(p, zone)) return false;
        warnZone(p, zone);
        return true;
    }

    /** 엔티티 치기 (직접). 막으면 true */
    public static boolean entityAttack(ServerPlayer p, Entity target) {
        if (target instanceof ServerPlayer || isAlwaysAttackable(target)) return false;
        Rules.Zone zone = zoneOf(target);
        if (mayUse(p, zone)) return false;
        warnZone(p, zone);
        return true;
    }

    /** 피해를 준 플레이어 (직접, 화살 등 발사체, 길들인 동물) */
    public static ServerPlayer playerBehind(DamageSource src) {
        Entity e = src.getEntity();
        if (e == null) return null;
        if (e instanceof ServerPlayer p) return p;
        if (e instanceof OwnableEntity o && o.getOwner() instanceof ServerPlayer owner) return owner;
        return null;
    }

    /** 생명체가 피해를 받을 때. 막으면 false */
    public static boolean allowDamage(LivingEntity victim, DamageSource src) {
        if (src.is(DamageTypeTags.IS_EXPLOSION)) return explosionMayHurt(victim);
        ServerPlayer attacker = playerBehind(src);
        if (attacker == null || attacker == victim) return true;
        Rules.Zone victimZone = zoneOf(victim);
        if (victim instanceof ServerPlayer) {
            if (!Rules.pvpAllowed(Money.id(attacker), zoneOf(attacker), victimZone)) {
                if (src.getDirectEntity() == attacker) warn(attacker, "§c여기서는 PvP를 할 수 없어요.");
                return false;
            }
            return true;
        }
        if (isAlwaysAttackable(victim)) return true;
        if (mayUse(attacker, victimZone)) return true;
        if (src.getDirectEntity() == attacker) warnZone(attacker, victimZone);
        return false;
    }

    /** 수레·보트처럼 생명체가 아닌 것이 피해를 받을 때. 막으면 false */
    public static boolean allowVehicleDamage(Entity victim, DamageSource src) {
        if (src.is(DamageTypeTags.IS_EXPLOSION)) return explosionMayHurt(victim);
        ServerPlayer attacker = playerBehind(src);
        if (attacker == null) return true;
        return mayUse(attacker, zoneOf(victim));
    }

    // ── 폭발 ────────────────────────────────────────────────────

    private static final String ORIGIN_TAG = "econ_origin_";

    /** 지금 터지는 중인 폭발 (폭발 계산은 한 번에 하나씩 서버 스레드에서 해요) */
    private static Rules.Zone blastCenter;
    private static Rules.Zone blastIgnited;
    private static boolean blastActive;

    /** TNT·TNT 카트가 불붙은(생긴) 구역 */
    public static Rules.Zone recordedOrigin(Entity e) {
        if (e == null || !(e instanceof PrimedTnt || e instanceof MinecartTNT)) return null;
        for (String t : e.entityTags()) {
            if (t.startsWith(ORIGIN_TAG)) return Rules.decode(t.substring(ORIGIN_TAG.length()), State.get().lands);
        }
        return null;
    }

    private static void setOrigin(Entity e, Rules.Zone zone) {
        for (String t : List.copyOf(e.entityTags())) if (t.startsWith(ORIGIN_TAG)) e.removeTag(t);
        e.addTag(ORIGIN_TAG + zone.encode());
    }

    /** 폭발이 시작될 때 (ServerExplosion.explode 처음) */
    public static void beginExplosion(ServerLevel level, Vec3 center, Entity source) {
        blastActive = level.dimension() == Level.OVERWORLD;
        blastCenter = zoneAt(level, center.x, center.z);
        blastIgnited = recordedOrigin(source);
    }

    public static void endExplosion() {
        blastActive = false;
        blastCenter = null;
        blastIgnited = null;
    }

    /** 폭발로 부서질 블록 중 지켜야 하는 것을 빼요 */
    public static List<BlockPos> filterExplodedBlocks(ServerLevel level, List<BlockPos> blocks) {
        if (!blastActive || blocks.isEmpty()) return blocks;
        List<BlockPos> kept = new ArrayList<>(blocks.size());
        for (BlockPos b : blocks) {
            if (Rules.explosionMayAffect(zoneAt(level, b), blastCenter, blastIgnited, true)) kept.add(b);
        }
        return kept.size() == blocks.size() ? blocks : kept;
    }

    private static boolean explosionMayHurt(Entity victim) {
        if (!blastActive || victim.level().dimension() != Level.OVERWORLD) return true;
        Rules.Zone zone = zoneOf(victim);
        if (zone.isWild()) return true;
        return Rules.explosionMayAffect(zone, blastCenter, blastIgnited, false);
    }

    // ── TNT가 어디서 불붙었는지 ─────────────────────────────────

    /** 땅 안에 생긴 TNT를 밖의 디스펜서가 쏘았으면 그 디스펜서 쪽 구역 */
    private static Rules.Zone dispenserOutside(Entity e, Rules.Zone zone) {
        Level level = e.level();
        BlockPos base = e.blockPosition();
        for (Direction d : Direction.values()) {
            BlockPos pos = base.relative(d);
            if (!(level.getBlockState(pos).getBlock() instanceof DispenserBlock)) continue;
            Rules.Zone z = zoneAt(level, pos);
            if (!z.same(zone)) return z;
        }
        return null;
    }

    /** 엔티티가 월드에 들어올 때 (생겨나거나 청크가 불러와질 때) */
    public static void onEntityLoad(Entity e) {
        if (!(e instanceof PrimedTnt || e instanceof MinecartTNT)) return;
        if (recordedOrigin(e) != null) return;
        Rules.Zone zone = zoneOf(e);
        if (e instanceof PrimedTnt && !zone.isWild()) {
            Rules.Zone out = dispenserOutside(e, zone);
            if (out != null) zone = out;
        }
        setOrigin(e, zone);
    }

    // ── TNT 카트 ────────────────────────────────────────────────

    private static final Map<UUID, Vec3> cartSafe = new HashMap<>();

    private static void guardTntCarts() {
        ServerLevel level = EconMod.overworld();
        List<? extends MinecartTNT> carts = level.getEntities(EntityTypes.TNT_MINECART, c -> c.isAlive());
        Set<UUID> seen = new java.util.HashSet<>();
        for (MinecartTNT cart : carts) {
            seen.add(cart.getUUID());
            Rules.Zone zone = zoneOf(cart);
            Rules.Zone origin = recordedOrigin(cart);
            if (origin == null) origin = Rules.Zone.WILD;
            boolean ok = !zone.isLand() || (origin.isLand() && origin.land().id() == zone.land().id());
            if (ok) {
                cartSafe.put(cart.getUUID(), cart.position());
                continue;
            }
            Vec3 back = cartSafe.remove(cart.getUUID());
            if (back == null && zone.isLand()) {
                Geometry.Point out = Geometry.nearestOutside(zone.land().rects(), (int) Math.floor(cart.getX()), (int) Math.floor(cart.getZ()));
                back = new Vec3(out.x() + 0.5, cart.getY(), out.z() + 0.5);
            }
            cart.discard();
            if (back != null) {
                ItemEntity drop = new ItemEntity(level, back.x, back.y, back.z, new ItemStack(Items.TNT_MINECART));
                level.addFreshEntity(drop);
            }
        }
        cartSafe.keySet().removeIf(id -> !seen.contains(id));
    }

    // ── 떨어진 아이템 ───────────────────────────────────────────

    /** 남의 땅에 떨어진 아이템은 주인과 허락받은 사람만 주울 수 있어요 (스폰지역은 누구나). 막으면 true */
    public static boolean blockPickup(ServerPlayer p, ItemEntity item) {
        Rules.Zone zone = zoneOf(item);
        if (!zone.isLand() || mayUse(p, zone)) return false;
        Land l = State.land(zone.land().id());
        warn(p, "§c" + (l != null ? l.ownerName : "다른 사람") + "님의 땅에 떨어진 물건은 주울 수 없어요.");
        return true;
    }

    public static void onLeave(ServerPlayer p) {
        lastWarn.remove(p.getUUID());
    }

    public static void setup() {
        Tasks.every(4, Protect::guardTntCarts);
    }
}
