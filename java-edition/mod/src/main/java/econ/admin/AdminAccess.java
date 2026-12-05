package econ.admin;

import econ.Config;
import econ.EconMod;
import econ.Log;
import econ.Money;
import econ.State;
import econ.Tasks;
import econ.ui.Ui;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import net.minecraft.server.level.ServerPlayer;

/**
 * 관리자 목록: Config의 ADMIN_NAMES(관리자가 될 수 있는 사람), ADMIN_REMOVERS(관리자 권한을 없앨 수 있는 사람).
 * 운영자 친구가 /tag로 자기에게 태그를 붙여도 목록에 없으면 지워지고,
 * 관리자의 태그를 /tag로 빼도 다시 붙어요. 권한은 /관리 → 관리자 권한에서만 뺄 수 있어요.
 */
public final class AdminAccess {
    private AdminAccess() {}

    /** 태그가 있고 관리자 목록에 있는 사람 */
    public static boolean isAdmin(ServerPlayer p) {
        return p.entityTags().contains(Config.ADMIN_TAG) && AdminRules.nameIn(Config.ADMIN_NAMES, Money.name(p));
    }

    /** 관리자 권한을 없앨 수 있는 사람 (관리자이기도 해야 해요) */
    public static boolean canRemoveAdmins(ServerPlayer p) {
        return isAdmin(p) && AdminRules.nameIn(Config.ADMIN_REMOVERS, Money.name(p));
    }

    public record Entry(String name, boolean isAdmin, boolean online) {}

    /** ADMIN_NAMES에 있는 사람들과 지금 상태 */
    public static List<Entry> entries() {
        Map<String, AdminRules.State> states = State.get().adminState;
        List<Entry> out = new ArrayList<>();
        for (String name : Config.ADMIN_NAMES) {
            ServerPlayer p = EconMod.playerByName(name);
            AdminRules.State st = states.get(name.toLowerCase());
            out.add(new Entry(p != null ? Money.name(p) : name, p != null ? isAdmin(p) : st == AdminRules.State.ON, p != null));
        }
        return out;
    }

    /** 관리자 권한 빼기. 접속 중이면 바로, 아니면 다음 접속 때 태그를 지워요 */
    public static void remove(ServerPlayer by, String name) {
        if (!canRemoveAdmins(by)) return;
        Map<String, AdminRules.State> states = State.get().adminState;
        String key = name.toLowerCase();
        ServerPlayer p = EconMod.playerByName(name);
        if (p != null) {
            p.removeTag(Config.ADMIN_TAG);
            states.put(key, AdminRules.State.OFF);
            if (p != by) p.sendSystemMessage(Ui.text("§e관리자가 내 관리자 권한을 뺐어요."));
        } else {
            states.put(key, AdminRules.State.PENDING);
        }
        State.markDirty();
        Log.add("관리자", List.of(Money.name(by), name), Money.name(by) + "이(가) " + name + "의 관리자 권한을 뺌" + (p != null ? "" : " (다음 접속 때 적용)"));
    }

    private static void sync() {
        Map<String, AdminRules.State> states = State.get().adminState;
        for (ServerPlayer p : EconMod.players()) {
            String name = Money.name(p);
            String key = name.toLowerCase();
            AdminRules.Decision d = AdminRules.decide(AdminRules.nameIn(Config.ADMIN_NAMES, name), p.entityTags().contains(Config.ADMIN_TAG), states.get(key));
            if (d.tag() == AdminRules.TagAction.ADD) p.addTag(Config.ADMIN_TAG);
            else if (d.tag() == AdminRules.TagAction.REMOVE) p.removeTag(Config.ADMIN_TAG);
            if (d.state() != states.get(key)) {
                if (d.state() != null) states.put(key, d.state());
                else states.remove(key);
                State.markDirty();
            }
            switch (d.event()) {
                case NOT_LISTED -> Log.add("관리자", List.of(name), "관리자 목록에 없는 " + name + "의 관리자 태그를 지움");
                case GRANTED -> Log.add("관리자", List.of(name), name + "이(가) 관리자가 됨");
                case RESTORED -> Log.add("관리자", List.of(name), name + "의 관리자 태그가 메뉴가 아닌 방법으로 빠져서 다시 붙임");
                default -> { }
            }
        }
    }

    public static void setup() {
        Tasks.every(20, AdminAccess::sync);
    }
}
