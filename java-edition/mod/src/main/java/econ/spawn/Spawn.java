package econ.spawn;

import econ.Config;
import econ.EconMod;
import econ.State;
import econ.Tasks;
import econ.land.Rect;
import econ.land.Rules;
import econ.shop.Npc;
import econ.ui.Ui;
import econ.util.Ids;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import net.minecraft.core.BlockPos;
import net.minecraft.network.chat.Component;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.Relative;
import net.minecraft.world.entity.monster.Enemy;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.StandingSignBlock;
import net.minecraft.world.level.block.entity.SignBlockEntity;
import net.minecraft.world.level.block.entity.SignText;
import net.minecraft.world.level.block.entity.SignTextSlot;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.gamerules.GameRules;
import net.minecraft.world.level.levelgen.Heightmap;
import net.minecraft.world.level.storage.LevelData;

/** 스폰지역: 처음 한 번 평평하게 만들고 상점 건물을 지어요 */
public final class Spawn {
    private Spawn() {}

    /** 블록을 놓을 때 이웃 블록을 깨우지 않아요 (물이 흐르거나 모래가 떨어지지 않게) */
    private static final int FLAGS = Block.UPDATE_CLIENTS | Block.UPDATE_KNOWN_SHAPE | Block.UPDATE_SUPPRESS_DROPS;
    /** 한 틱에 바꾸는 최대 블록 수 */
    private static final int PER_TICK = 32768;

    public static boolean isBuilt() { return State.get().spawnBuilt; }

    public static Integer floorY() { return State.get().floorY; }

    public static boolean inSpawnArea(Level level, double x, double z) {
        if (level.dimension() != Level.OVERWORLD) return false;
        return Rules.SPAWN_RECT.contains((int) Math.floor(x), (int) Math.floor(z));
    }

    // ── 바닥 높이 찾기 ──────────────────────────────────────────

    private static final Pattern VEGETATION = Pattern.compile(
        "(leaves|_log$|_wood$|stem|hyphae|vine|sapling|flower|tulip|rose|fern|bush|mushroom|^snow$|kelp|seagrass|bamboo|sugar_cane|cactus|lily|"
            + "petals|dripleaf|azalea|propagule|roots|carpet|pumpkin|melon|cocoa|berr|coral|dandelion|poppy|orchid|allium|bluet|daisy|lilac|"
            + "peony|eyeblossom|web|short_grass|tall_grass|dry_grass|dead_bush|leaf_litter|firefly|torch|sign|banner|bee_nest|wildflowers|moss_carpet)");

    private static boolean isGround(BlockState s) {
        if (s.isAir()) return false;
        if (!s.getFluidState().isEmpty()) return true;
        String id = Ids.of(s).replace("minecraft:", "");
        if (id.equals("grass_block") || id.equals("mycelium") || id.equals("podzol")) return true;
        return !VEGETATION.matcher(id).find();
    }

    private static int findFloor(ServerLevel level) {
        int min = level.getMinY();
        int y = level.getHeight(Heightmap.Types.WORLD_SURFACE, 0, 0) - 1;
        while (y > min) {
            if (isGround(level.getBlockState(new BlockPos(0, y, 0)))) return y;
            y--;
        }
        return 64;
    }

    // ── 건설 ────────────────────────────────────────────────────

    private static void fill(ServerLevel level, int x1, int y1, int z1, int x2, int y2, int z2, BlockState state, Set<String> onlyOver) {
        BlockPos.MutableBlockPos pos = new BlockPos.MutableBlockPos();
        for (int y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) {
            for (int x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) {
                for (int z = Math.min(z1, z2); z <= Math.max(z1, z2); z++) {
                    pos.set(x, y, z);
                    BlockState old = level.getBlockState(pos);
                    if (old == state) continue;
                    if (onlyOver != null && !onlyOver.contains(Ids.of(old))) continue;
                    level.setBlock(pos, state, FLAGS);
                }
            }
        }
    }

    private static void fill(ServerLevel level, int x1, int y1, int z1, int x2, int y2, int z2, String block) {
        fill(level, x1, y1, z1, x2, y2, z2, Ids.state(block), null);
    }

    private static void placeSign(ServerLevel level, Config.ShopSpot s, int floor) {
        BlockPos pos = new BlockPos(s.x(), floor + 1, 20);
        // 8 = 북쪽을 바라봐요. 앞뒤 모두 같은 글을 써서 방향이 달라도 읽을 수 있어요
        level.setBlock(pos, Ids.state("minecraft:oak_sign").setValue(StandingSignBlock.ROTATION, 8), Block.UPDATE_ALL);
        if (level.getBlockEntity(pos) instanceof SignBlockEntity sign) {
            List<Component> lines = List.of(Component.literal("§l" + s.name()), Component.literal(s.signLine()),
                Component.literal("§8주민을 누르세요"), Component.empty());
            SignText text = new SignText(lines, lines, net.minecraft.world.item.DyeColor.BLACK, false);
            sign.setText(text, SignTextSlot.FRONT);
            sign.setText(text, SignTextSlot.BACK);
            sign.setWaxed(true);
        }
    }

    private static void buildBooth(ServerLevel level, Config.ShopSpot s, int f) {
        int x1 = s.x() - 2;
        int x2 = s.x() + 2;
        fill(level, x1, f, 21, x2, f, 23, "minecraft:oak_planks");
        fill(level, x1, f + 1, 23, x2, f + 3, 23, "minecraft:oak_planks");
        fill(level, x1, f + 1, 21, x1, f + 3, 22, "minecraft:oak_planks");
        fill(level, x2, f + 1, 21, x2, f + 3, 22, "minecraft:oak_planks");
        fill(level, x1, f + 4, 20, x2, f + 4, 23, s.roof());
        level.setBlock(new BlockPos(s.x() - 1, f + 1, 22), Ids.state("minecraft:lantern"), Block.UPDATE_ALL);
        level.setBlock(new BlockPos(s.x() + 1, f + 1, 22), Ids.state("minecraft:lantern"), Block.UPDATE_ALL);
        placeSign(level, s, f);
    }

    private static List<Runnable> buildSteps(ServerLevel level, int f) {
        Rect r = Rules.SPAWN_RECT;
        List<Runnable> steps = new ArrayList<>();
        int area = (int) r.area();
        int layers = Math.max(1, PER_TICK / area);
        int top = level.getMaxY();
        // 1) 바닥 위를 모두 비워요
        for (int y = f + 1; y <= top; y += layers) {
            final int y1 = y;
            steps.add(() -> fill(level, r.x1(), y1, r.z1(), r.x2(), Math.min(top, y1 + layers - 1), r.z2(), "minecraft:air"));
        }
        // 2) 바닥 아래를 메워요 (바다·구멍 위에도 광장이 서도록)
        steps.add(() -> fill(level, r.x1(), f - 3, r.z1(), r.x2(), f - 1, r.z2(), "minecraft:dirt"));
        steps.add(() -> fill(level, r.x1(), f - 8, r.z1(), r.x2(), f - 4, r.z2(), Ids.state("minecraft:stone"),
            Set.of("minecraft:air", "minecraft:cave_air", "minecraft:water", "minecraft:lava")));
        // 3) 바닥과 테두리, 길
        steps.add(() -> fill(level, r.x1(), f, r.z1(), r.x2(), f, r.z2(), "minecraft:grass_block"));
        steps.add(() -> {
            String b = "minecraft:stone_bricks";
            fill(level, r.x1(), f, r.z1(), r.x2(), f, r.z1(), b);
            fill(level, r.x1(), f, r.z2(), r.x2(), f, r.z2(), b);
            fill(level, r.x1(), f, r.z1(), r.x1(), f, r.z2(), b);
            fill(level, r.x2(), f, r.z1(), r.x2(), f, r.z2(), b);
            fill(level, -1, f, -1, 1, f, 19, b);
            fill(level, -1, f, 18, 18, f, 19, b);
            fill(level, 0, f, 0, 0, f, 0, "minecraft:chiseled_stone_bricks");
        });
        // 4) 상점 건물
        for (Config.ShopSpot s : Config.SHOPS) steps.add(() -> buildBooth(level, s, f));
        return steps;
    }

    private static boolean building = false;

    private static void forceChunks(ServerLevel level, boolean on) {
        Rect r = Rules.SPAWN_RECT;
        for (int cx = r.x1() >> 4; cx <= r.x2() >> 4; cx++) {
            for (int cz = r.z1() >> 4; cz <= r.z2() >> 4; cz++) level.setChunkForced(cx, cz, on);
        }
    }

    /** 스폰지역이 아직 지어지지 않았으면 지어요 (새 월드에서 처음 한 번) */
    public static void ensureBuilt() {
        if (building || isBuilt()) return;
        build(null);
    }

    /** 관리자용: 저장된 바닥 높이로 스폰지역을 처음처럼 다시 지어요. 이미 짓는 중이면 false */
    public static boolean rebuild() {
        if (building) return false;
        build(floorY());
        return true;
    }

    private static void broadcast(String msg) {
        for (ServerPlayer p : EconMod.players()) p.sendSystemMessage(Ui.text(msg));
    }

    /** floor를 주면 그 높이로 다시 지어요 (관리자의 다시 짓기) */
    private static void build(Integer floor) {
        building = true;
        boolean rebuild = floor != null;
        ServerLevel level = EconMod.overworld();
        forceChunks(level, true);
        broadcast("§e[경제 서버] 스폰지역과 상점을 짓고 있어요. 잠시만 기다려 주세요...");
        int f = floor != null ? floor : findFloor(level);
        Tasks.steps(buildSteps(level, f), () -> {
            try {
                State st = State.get();
                st.floorY = f;
                level.setRespawnData(LevelData.RespawnData.of(Level.OVERWORLD, new BlockPos(0, f + 1, 0), 0f, 0f));
                level.getGameRules().set(GameRules.RESPAWN_RADIUS, 0, EconMod.server());
                st.spawnBuilt = true;
                State.markDirty();
                Npc.ensure(true);
                for (ServerPlayer p : EconMod.players()) {
                    if (p.level() != level) continue;
                    // 다시 지을 때는 스폰지역 안에 있던 사람만 광장 가운데로 옮겨요
                    if (!rebuild || inSpawnArea(level, p.getX(), p.getZ())) {
                        p.teleportTo(level, 0.5, f + 1, 0.5, Set.<Relative>of(), p.getYRot(), p.getXRot(), true);
                    }
                }
                broadcast("§a[경제 서버] 스폰지역이 완성됐어요! 상점은 남쪽(z=21)에 있어요.");
            } finally {
                forceChunks(level, false);
                building = false;
            }
        });
    }

    // ── 스폰지역에 몬스터가 생기지 않게 ─────────────────────────

    /** 엔티티가 월드에 들어올 때 (생겨나거나 청크가 불러와질 때) */
    public static void onEntityLoad(Entity e, ServerLevel level) {
        if (e instanceof Enemy && inSpawnArea(level, e.getX(), e.getZ())) e.discard();
    }
}
