package econ.util;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/** 순위 매기기 (마인크래프트 코드를 쓰지 않아요) */
public final class Rank {
    private Rank() {}

    public record Entry(String id, String name, long money) {}

    public record Ranked(Entry entry, int rank) {}

    /** 돈이 많은 순서, 같으면 이름 순서. 돈이 같으면 같은 등수 (1, 2, 2, 4) */
    public static List<Ranked> rank(List<Entry> entries) {
        List<Entry> sorted = new ArrayList<>(entries);
        sorted.sort(Comparator.comparingLong(Entry::money).reversed().thenComparing(Entry::name));
        List<Ranked> out = new ArrayList<>();
        for (int i = 0; i < sorted.size(); i++) {
            int rank = i > 0 && sorted.get(i).money() == sorted.get(i - 1).money() ? out.get(i - 1).rank() : i + 1;
            out.add(new Ranked(sorted.get(i), rank));
        }
        return out;
    }
}
