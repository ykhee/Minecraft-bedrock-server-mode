package econ.shop;

import econ.data.Prices;
import econ.util.Format;
import java.util.ArrayList;
import java.util.List;

/** 가격표 글자 */
public final class PriceText {
    private PriceText() {}

    public static String sellList(Prices.Category<Prices.SellEntry> cat) {
        List<String> lines = new ArrayList<>();
        String group = "";
        for (Prices.SellEntry e : cat.items) {
            if (!e.group.equals(group)) {
                group = e.group;
                lines.add("");
                lines.add("§l[" + group + "]§r");
            }
            lines.add(e.name + ": " + Format.won(e.sell));
        }
        if (cat.id.equals("weapon") || cat.id.equals("monster")) {
            lines.add("");
            lines.add("§7닳은 장비는 남은 내구도만큼, 마법부여는 레벨 1당 +20% (구매품 제외)");
        }
        return String.join("\n", lines).strip();
    }

    public static String buyList(Prices.Category<Prices.BuyEntry> cat) {
        List<String> lines = new ArrayList<>();
        String group = "";
        for (Prices.BuyEntry e : cat.items) {
            if (!e.group.equals(group)) {
                group = e.group;
                lines.add("");
                lines.add("§l[" + group + "]§r");
            }
            lines.add(e.name + ": " + Format.won(e.buy));
        }
        return String.join("\n", lines).strip();
    }
}
