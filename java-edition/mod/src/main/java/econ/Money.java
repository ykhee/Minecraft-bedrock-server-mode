package econ;

import econ.util.Format;
import java.util.HashMap;
import java.util.Map;
import net.minecraft.network.chat.Component;
import net.minecraft.server.level.ServerPlayer;

/** 돈: 정수만. 거래로는 음수가 되지 않아요 (관리자가 뺄 때만 음수가 될 수 있어요). 플레이어 UUID별로 저장해요 */
public final class Money {
    private Money() {}

    public static String id(ServerPlayer p) { return p.getUUID().toString(); }

    public static String name(ServerPlayer p) { return p.getPlainTextName(); }

    public static long get(String playerId) {
        Long v = State.get().money.get(playerId);
        return v == null ? 0 : v;
    }

    /** 잔액을 정해요. 음수는 관리자가 돈을 뺄 때만 생겨요 (거래로는 음수가 되지 않아요) */
    public static void set(String playerId, long amount) {
        State.get().money.put(playerId, amount);
        State.markDirty();
    }

    /** 돈을 더해요 (0 이상). 더한 뒤 잔액 */
    public static long add(String playerId, long amount) {
        long next = get(playerId) + Math.max(0, amount);
        set(playerId, next);
        return next;
    }

    /** 잔액이 충분할 때만 빼요 */
    public static boolean trySpend(String playerId, long amount) {
        if (amount < 0) return false;
        long cur = get(playerId);
        if (cur < amount) return false;
        set(playerId, cur - amount);
        return true;
    }

    public static String line(ServerPlayer p) {
        return "§e보유 금액: " + Format.won(get(id(p))) + "§r";
    }

    // ── 플레이어 이름 기록 ──────────────────────────────────────

    public static void rememberName(ServerPlayer p) {
        String old = State.get().names.put(id(p), name(p));
        if (!name(p).equals(old)) State.markDirty();
    }

    public static String nameOf(String playerId) {
        return State.get().names.get(playerId);
    }

    // ── 화면 아래 글자 (액션바) ─────────────────────────────────

    private record Override(String text, long until) {}

    private static final Map<String, Override> overrides = new HashMap<>();

    /** 잠깐 동안 돈 대신 다른 글자를 보여줘요 (귀환권 진행 표시 등) */
    public static void flash(ServerPlayer p, String text, int ticks) {
        overrides.put(id(p), new Override(text, Tasks.now() + ticks));
        p.sendSystemMessage(Component.literal(text), true);
    }

    public static void clearFlash(ServerPlayer p) { overrides.remove(id(p)); }

    static void startHud() {
        Tasks.every(10, () -> {
            for (ServerPlayer p : EconMod.players()) {
                Override o = overrides.get(id(p));
                String text;
                if (o != null && o.until() > Tasks.now()) text = o.text();
                else {
                    if (o != null) overrides.remove(id(p));
                    text = "§e보유 금액 §f" + Format.won(get(id(p)));
                }
                p.sendSystemMessage(Component.literal(text), true);
            }
        });
    }
}
