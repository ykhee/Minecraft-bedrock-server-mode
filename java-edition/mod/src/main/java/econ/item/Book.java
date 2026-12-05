package econ.item;

import java.util.ArrayList;
import java.util.List;
import net.minecraft.ChatFormatting;
import net.minecraft.network.chat.ClickEvent;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.MutableComponent;
import net.minecraft.network.chat.Style;
import net.minecraft.server.network.Filterable;
import net.minecraft.world.item.component.WrittenBookContent;

/**
 * 가이드북 내용을 '글이 쓰인 책'으로 만들어요.
 * 1쪽은 목차이고, 항목을 누르면 그 쪽으로 넘어가요. 각 항목 끝에 [목차로]가 있어요.
 */
public final class Book {
    private Book() {}

    /** 항목: 제목과 본문, 또는 하위 항목 */
    public record Section(String title, String body, List<Section> children) {
        public static Section of(String title, String body) { return new Section(title, body, List.of()); }

        public static Section group(String title, List<Section> children) { return new Section(title, "", children); }
    }

    private static final int PAGE_WIDTH = 112;
    private static final int PAGE_LINES = 13;

    private record Entry(String title, int depth, List<List<String>> pages) {}

    /** 책 내용 만들기 */
    public static WrittenBookContent make(String title, List<Section> sections) {
        List<Entry> entries = new ArrayList<>();
        flatten(sections, 0, entries);
        // 목차가 몇 쪽인지 먼저 계산해요
        int tocLines = 2 + entries.size();
        int tocPages = Math.max(1, (tocLines + PAGE_LINES - 1) / PAGE_LINES);
        int page = tocPages + 1;
        int[] startPage = new int[entries.size()];
        for (int i = 0; i < entries.size(); i++) {
            startPage[i] = page;
            page += entries.get(i).pages().size();
        }
        List<Filterable<Component>> pages = new ArrayList<>();
        // 목차
        MutableComponent toc = Component.literal("§l" + title + "§r\n§8목차 (누르면 이동해요)§r\n");
        int lines = 2;
        for (int i = 0; i < entries.size(); i++) {
            if (lines >= PAGE_LINES) {
                pages.add(Filterable.passThrough(toc));
                toc = Component.literal("");
                lines = 0;
            }
            Entry e = entries.get(i);
            String indent = "  ".repeat(e.depth());
            boolean group = e.pages().isEmpty();
            MutableComponent line = Component.literal(indent + (group ? "■ " : "▶ ") + e.title() + "\n");
            if (!group) line = line.withStyle(Style.EMPTY.withColor(ChatFormatting.DARK_BLUE).withClickEvent(new ClickEvent.ChangePage(startPage[i])));
            toc.append(line);
            lines++;
        }
        pages.add(Filterable.passThrough(toc));
        // 본문
        for (Entry e : entries) {
            for (int j = 0; j < e.pages().size(); j++) {
                MutableComponent c = Component.literal(String.join("\n", e.pages().get(j)));
                if (j == e.pages().size() - 1) {
                    c.append(Component.literal("\n\n◀ 목차로").withStyle(Style.EMPTY.withColor(ChatFormatting.DARK_BLUE).withClickEvent(new ClickEvent.ChangePage(1))));
                }
                pages.add(Filterable.passThrough(c));
            }
        }
        String t = title.length() > 32 ? title.substring(0, 32) : title;
        return new WrittenBookContent(Filterable.passThrough(t), "경제 서버", 0, pages, true);
    }

    private static void flatten(List<Section> sections, int depth, List<Entry> out) {
        for (Section s : sections) {
            if (!s.children().isEmpty()) {
                out.add(new Entry(s.title(), depth, List.of()));
                flatten(s.children(), depth + 1, out);
            } else {
                out.add(new Entry(s.title(), depth, paginate("§l" + s.title() + "§r\n\n" + bookColors(s.body()))));
            }
        }
    }

    /** 책 바탕이 흰색이라 흰색·노란색 글자는 읽기 어려워서 바꿔요 */
    private static String bookColors(String s) {
        return s.replace("§f", "§0").replace("§e", "§6").replace("§7", "§8").replace("§a", "§2");
    }

    private static List<List<String>> paginate(String body) {
        List<List<String>> pages = new ArrayList<>();
        List<String> cur = new ArrayList<>();
        int used = 0;
        for (String line : body.split("\n", -1)) {
            int h = Math.max(1, (width(line) + PAGE_WIDTH - 1) / PAGE_WIDTH);
            // 마지막 쪽에는 [목차로] 2줄이 붙어요
            if (used + h > PAGE_LINES - 2 && !cur.isEmpty()) {
                pages.add(cur);
                cur = new ArrayList<>();
                used = 0;
            }
            cur.add(line);
            used += h;
        }
        if (!cur.isEmpty()) pages.add(cur);
        return pages;
    }

    /** 대략적인 글자 폭 (한글 9, 영문·숫자 6) */
    private static int width(String s) {
        int w = 0;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '§') {
                i++;
                continue;
            }
            w += c < 0x1100 ? 6 : 9;
        }
        return w;
    }
}
