package econ.ui;

import econ.EconMod;
import econ.Tasks;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Consumer;
import net.minecraft.core.component.DataComponents;
import net.minecraft.network.chat.Component;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.SimpleContainer;
import net.minecraft.world.SimpleMenuProvider;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.component.ItemLore;

/**
 * 화면(창) 도우미. 베드락의 폼 대신 Java에서는 상자 모양 창을 써요.
 * 친구들은 모드를 깔지 않아도 돼요 (서버가 보통 상자 창을 열어요).
 * - menu: 버튼 목록 (아이템을 누르면 골라져요)
 * - confirm: 예/아니요
 * - amount: 개수 고르기
 * - text: 채팅창에 글자 입력
 * - notice: 안내 + [확인]
 * 창을 그냥 닫으면(ESC) 그 흐름은 끝나요.
 */
public final class Ui {
    private Ui() {}

    /** 버튼: 그림(아이템), 이름, 설명 줄 */
    public record Button(ItemStack icon, String label, List<String> lore) {
        public static Button of(Item item, String label, String... lore) {
            return new Button(new ItemStack(item), label, List.of(lore));
        }

        public static Button of(ItemStack icon, String label, String... lore) {
            return new Button(icon.copyWithCount(1), label, List.of(lore));
        }
    }

    // ── 공통 ────────────────────────────────────────────────────

    /** 아이템 이름·설명을 정해서 창에 보여줄 그림으로 */
    public static ItemStack icon(ItemStack base, String label, List<String> lore) {
        ItemStack s = base.copyWithCount(Math.max(1, Math.min(base.getCount(), 99)));
        s.set(DataComponents.CUSTOM_NAME, text(label));
        List<Component> lines = new ArrayList<>();
        for (String l : lore) for (String w : wrap(l, 36)) lines.add(text("§7" + w));
        s.set(DataComponents.LORE, new ItemLore(lines));
        return s;
    }

    /** 기울어지지 않은 글자 (§ 색 코드 사용 가능) */
    public static Component text(String s) {
        return Component.literal(s).withStyle(st -> st.withItalic(false));
    }

    /** 긴 줄을 n자 정도로 나눠요 (색 코드는 다음 줄로 이어요) */
    public static List<String> wrap(String line, int n) {
        List<String> out = new ArrayList<>();
        if (line.isEmpty()) {
            out.add("");
            return out;
        }
        String color = "";
        String rest = line;
        while (visibleLength(rest) > n) {
            int cut = cutIndex(rest, n);
            int space = rest.lastIndexOf(' ', cut);
            if (space > cut / 2) cut = space;
            String part = rest.substring(0, cut);
            out.add(color + part);
            color = lastColor(color + part);
            rest = rest.substring(cut).stripLeading();
        }
        out.add(color + rest);
        return out;
    }

    private static int visibleLength(String s) {
        int n = 0;
        for (int i = 0; i < s.length(); i++) {
            if (s.charAt(i) == '§') i++;
            else n++;
        }
        return n;
    }

    private static int cutIndex(String s, int n) {
        int seen = 0;
        for (int i = 0; i < s.length(); i++) {
            if (s.charAt(i) == '§') {
                i++;
                continue;
            }
            if (++seen > n) return i;
        }
        return s.length();
    }

    private static String lastColor(String s) {
        String c = "";
        for (int i = 0; i + 1 < s.length(); i++) if (s.charAt(i) == '§') c = c + "§" + s.charAt(i + 1);
        return c;
    }

    private static List<String> lines(String body) {
        List<String> out = new ArrayList<>();
        if (body == null || body.isEmpty()) return out;
        for (String l : body.split("\n", -1)) out.add(l);
        return out;
    }

    private static void open(ServerPlayer p, String title, int rows, EconMenu.Builder build) {
        cancelText(p);
        SimpleContainer box = new SimpleContainer(rows * 9);
        p.openMenu(new SimpleMenuProvider((id, inv, pl) -> build.make(id, inv, box, rows), text(title)));
    }

    // ── menu ────────────────────────────────────────────────────

    /** 버튼 목록. pick(번호), 창을 닫으면 pick(null) */
    public static void menu(ServerPlayer p, String title, String body, List<Button> buttons, Consumer<Integer> pick) {
        menuPage(p, title, body, buttons, pick, 0);
    }

    private static void menuPage(ServerPlayer p, String title, String body, List<Button> buttons, Consumer<Integer> pick, int page) {
        int perPage = buttons.size() <= 45 ? 45 : 36;
        int pages = Math.max(1, (buttons.size() + perPage - 1) / perPage);
        int from = page * perPage;
        int to = Math.min(buttons.size(), from + perPage);
        int itemRows = Math.max(1, (to - from + 8) / 9);
        int rows = 1 + itemRows + (pages > 1 ? 1 : 0);
        String t = pages > 1 ? title + " (" + (page + 1) + "/" + pages + ")" : title;
        open(p, t, rows, (id, inv, box, r) -> {
            EconMenu m = new EconMenu(id, inv, box, r, () -> pick.accept(null));
            m.set(4, icon(new ItemStack(Items.BOOK), "§f§l" + title, lines(body)), null);
            for (int i = from; i < to; i++) {
                Button b = buttons.get(i);
                final int idx = i;
                m.set(9 + (i - from), icon(b.icon(), b.label(), b.lore()), () -> pick.accept(idx));
            }
            if (pages > 1) {
                int base = (rows - 1) * 9;
                if (page > 0) m.set(base + 3, icon(new ItemStack(Items.ARROW), "§e◀ 이전 쪽", List.of()), () -> menuPage(p, title, body, buttons, pick, page - 1));
                if (page < pages - 1) m.set(base + 5, icon(new ItemStack(Items.ARROW), "§e다음 쪽 ▶", List.of()), () -> menuPage(p, title, body, buttons, pick, page + 1));
            }
            return m;
        });
    }

    // ── confirm ─────────────────────────────────────────────────

    public static void confirm(ServerPlayer p, String title, String body, String yes, String no, Consumer<Boolean> answer) {
        open(p, title, 3, (id, inv, box, r) -> {
            EconMenu m = new EconMenu(id, inv, box, r, () -> answer.accept(false));
            m.set(4, icon(new ItemStack(Items.BOOK), "§f§l" + title, lines(body)), null);
            m.set(11, icon(econ.util.Ids.stack("minecraft:lime_concrete", 1), yes, List.of()), () -> answer.accept(true));
            m.set(15, icon(econ.util.Ids.stack("minecraft:red_concrete", 1), no, List.of()), () -> answer.accept(false));
            return m;
        });
    }

    public static void confirm(ServerPlayer p, String title, String body, String yes, Consumer<Boolean> answer) {
        confirm(p, title, body, yes, "§7아니요", answer);
    }

    // ── notice ──────────────────────────────────────────────────

    /** 안내. [확인]을 누르면 after를 불러요. 긴 글은 채팅창에도 보내요 */
    public static void notice(ServerPlayer p, String title, String body, String ok, Runnable after) {
        List<String> ls = lines(body);
        if (ls.size() > 18) {
            p.sendSystemMessage(text("§e§l[" + title + "]"));
            for (String l : ls) p.sendSystemMessage(Component.literal(l));
            ls = new ArrayList<>(ls.subList(0, 16));
            ls.add("§8…");
            ls.add("§e전체 내용은 채팅창(T)에 있어요.");
        }
        final List<String> shown = ls;
        open(p, title, 3, (id, inv, box, r) -> {
            EconMenu m = new EconMenu(id, inv, box, r, () -> {});
            m.set(4, icon(new ItemStack(Items.BOOK), "§f§l" + title, shown), null);
            m.set(22, icon(econ.util.Ids.stack("minecraft:lime_concrete", 1), ok, List.of()), after == null ? () -> {} : after);
            return m;
        });
    }

    public static void notice(ServerPlayer p, String title, String body, Runnable after) {
        notice(p, title, body, "§a확인", after);
    }

    // ── amount ──────────────────────────────────────────────────

    /** 개수 고르기 (1 ~ max). 취소하면 null */
    public static void amount(ServerPlayer p, String title, String body, int max, Consumer<Integer> answer) {
        List<Integer> opts = new ArrayList<>();
        for (int n : new int[] {1, 2, 4, 8, 16, 32, 64, 128, 256, 640}) if (n < max) opts.add(n);
        opts.add(max);
        List<Button> bs = new ArrayList<>();
        for (int n : opts) {
            ItemStack icon = new ItemStack(Items.GOLD_NUGGET, Math.min(64, n));
            bs.add(new Button(icon, (n == max ? "§a전부 " : "§f") + n + "개", List.of()));
        }
        bs.add(Button.of(Items.NAME_TAG, "§e직접 입력", "채팅창에 숫자를 써요"));
        bs.add(Button.of(Items.BARRIER, "§7취소"));
        menu(p, title, body + "\n§8(최대 " + max + "개)", bs, sel -> {
            if (sel == null || sel == bs.size() - 1) {
                answer.accept(null);
            } else if (sel < opts.size()) {
                answer.accept(opts.get(sel));
            } else {
                text(p, title, "몇 개? (1 ~ " + max + ")", null, typed -> {
                    if (typed == null) {
                        answer.accept(null);
                        return;
                    }
                    try {
                        int n = Integer.parseInt(typed.replaceAll("[,\\s개]", ""));
                        if (n >= 1 && n <= max) {
                            answer.accept(n);
                            return;
                        }
                    } catch (NumberFormatException ignored) {
                        // 아래에서 안내
                    }
                    p.sendSystemMessage(text("§c1 ~ " + max + " 사이의 숫자만 쓸 수 있어요."));
                    answer.accept(null);
                });
            }
        });
    }

    // ── text (채팅창 입력) ──────────────────────────────────────

    private record Pending(Consumer<String> answer, long until) {}

    private static final Map<UUID, Pending> pending = new HashMap<>();

    /**
     * 채팅창에 글자를 입력받아요. 입력한 글자는 다른 사람에게 보이지 않아요.
     * def가 있으면 '.'만 입력했을 때 def를 써요. '취소'를 입력하거나 2분이 지나면 null
     */
    public static void text(ServerPlayer p, String title, String prompt, String def, Consumer<String> answer) {
        p.closeContainer();
        cancelText(p);
        pending.put(p.getUUID(), new Pending(answer, Tasks.now() + 20 * 120));
        p.sendSystemMessage(text("§e§l[" + title + "]§r §f" + prompt));
        p.sendSystemMessage(text("§7채팅창(T)에 써서 보내세요. 다른 사람에게는 보이지 않아요. "
            + (def != null ? "§f.§7 만 보내면 '" + def + "' · " : "") + "그만두려면 §f취소"));
        if (def != null) pending.put(p.getUUID(), new Pending(s -> answer.accept(".".equals(s) ? def : s), Tasks.now() + 20 * 120));
    }

    private static void cancelText(ServerPlayer p) {
        Pending old = pending.remove(p.getUUID());
        if (old != null) old.answer().accept(null);
    }

    /** 채팅 메시지를 받았을 때. 입력을 기다리던 중이면 true (다른 사람에게 보내지 않아요) */
    public static boolean onChat(ServerPlayer p, String message) {
        Pending w = pending.remove(p.getUUID());
        if (w == null) return false;
        String m = message.trim();
        Tasks.later(1, () -> w.answer().accept(m.equals("취소") ? null : m));
        return true;
    }

    public static void onLeave(ServerPlayer p) {
        pending.remove(p.getUUID());
    }

    public static void setup() {
        Tasks.every(20, () -> {
            long now = Tasks.now();
            pending.entrySet().removeIf(e -> {
                if (e.getValue().until() > now) return false;
                ServerPlayer p = EconMod.player(e.getKey());
                if (p != null) p.sendSystemMessage(text("§7입력 시간이 지나서 취소했어요."));
                Tasks.later(1, () -> e.getValue().answer().accept(null));
                return true;
            });
        });
    }
}
