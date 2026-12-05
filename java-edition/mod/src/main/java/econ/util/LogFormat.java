package econ.util;

import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.List;

/** 거래 기록 (마인크래프트 코드를 쓰지 않아요) */
public final class LogFormat {
    private LogFormat() {}

    /** 기록 하나. t: 기록한 때(밀리초), k: 종류(송금·판매·구매·땅 구매·땅 포기·관리자), who: 관련된 사람, m: 내용 */
    public record Entry(long t, String k, List<String> who, String m) {}

    private static final DateTimeFormatter KST = DateTimeFormatter.ofPattern("MM/dd HH:mm").withZone(ZoneOffset.ofHours(9));

    /** 한국 시간(UTC+9)으로 "12/05 14:03" */
    public static String kstTime(long ms) {
        return KST.format(Instant.ofEpochMilli(ms));
    }

    public static String line(Entry e) {
        return "§7" + kstTime(e.t()) + "§r [" + e.k() + "] " + e.m();
    }

    /** 오래된 것을 버리고 최근 max개만 남겨요 */
    public static <T> List<T> trim(List<T> entries, int max) {
        return entries.size() > max ? entries.subList(entries.size() - max, entries.size()) : entries;
    }
}
