package econ.land;

import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerLevel;

/** 불·용암이 번질 때 어디서 번지는지 기억해 둬요 (믹스인에서 써요, 서버 스레드에서만) */
public final class FireGuard {
    private FireGuard() {}

    private static ServerLevel level;
    private static BlockPos source;

    public static void begin(ServerLevel l, BlockPos pos) {
        level = l;
        source = pos.immutable();
    }

    public static void end() {
        level = null;
        source = null;
    }

    /** 지금 번지는 불이 to로 가면 구역 밖에서 안으로 넘어가는지 */
    public static boolean blocked(BlockPos to) {
        return level != null && source != null && Protect.crossesInto(level, source, to);
    }
}
