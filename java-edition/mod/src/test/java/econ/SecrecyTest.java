package econ;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import econ.admin.AdminGuide;
import econ.item.Guidebooks;
import java.util.List;
import java.util.stream.Collectors;
import net.minecraft.network.chat.Component;
import net.minecraft.server.network.Filterable;
import net.minecraft.world.item.component.WrittenBookContent;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** 관리자 기능은 관리자만 알 수 있어야 해요 (베드락 check_addon.mjs 의 같은 검사) */
class SecrecyTest {
    static String text(WrittenBookContent book) {
        return book.title().raw() + "\n" + book.pages().stream().map(Filterable::raw).map(Component::getString).collect(Collectors.joining("\n"));
    }

    @Test @DisplayName("모두가 보는 가이드북 3권에 관리자 기능이 나오지 않아요")
    void publicBooks() {
        for (String id : List.of("econ:guide_commands", "econ:guide_shop", "econ:guide_items")) {
            String t = text(Guidebooks.content(id));
            assertTrue(t.length() > 100, id);
            for (String bad : List.of("econ_admin", "관리자", "/관리", "/admin")) assertFalse(t.contains(bad), id + " 에 '" + bad + "'");
        }
    }

    @Test @DisplayName("관리자 가이드북에도 태그 붙이는 법(/tag)은 없어요")
    void adminBookHasNoTagHowTo() {
        String t = text(AdminGuide.content());
        assertTrue(t.contains("/관리"));
        assertFalse(t.contains("/tag"));
    }
}
